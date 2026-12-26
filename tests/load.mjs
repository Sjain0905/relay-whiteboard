// Self-contained benchmark. No remote target or production data is accepted.
import { Agent, request as post } from "node:http";
import { fork } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
const dir = mkdtempSync(join(tmpdir(), "relay-load-"));
process.env.LOCAL_STORE = dir;
const { sql, database, transaction } = await import("../server/db.ts");
const digest = (x) => createHash("sha256").update(x).digest("hex");
const groups = [
  [10, 1],
  [25, 1],
  [50, 1],
  [100, 1],
  [25, 10],
  [25, 20],
  [25, 40],
];
const scenarios = groups.map(([size, rooms]) => {
  const clients = [];
  transaction(() => {
    for (let r = 0; r < rooms; r++) {
      const room = randomUUID();
      sql(
        "INSERT INTO rooms(id,name,lookup,salt,verifier,template) VALUES(?,?,?,?,?,0)",
      ).run(room, room, room, randomUUID(), digest(randomUUID()));
      for (let i = 0; i < size; i++) {
        const pass = randomBytes(32).toString("hex"),
          client = randomUUID();
        sql("INSERT INTO passes(digest,room,expires) VALUES(?,?,?)").run(
          digest(pass),
          room,
          Date.now() + 3600000,
        );
        clients.push({ client, room, pass });
      }
    }
  });
  return { size, rooms, clients };
});
database.close();
const port = 18983;
const host = fork("scripts/serve.mjs", [], {
  env: { ...process.env, PORT: String(port) },
});
const endpoint = "http://127.0.0.1:" + port + "/api/sync";
const percentile = (list, p) =>
  Math.round(list.sort((a, b) => a - b)[Math.ceil(p * list.length) - 1] || 0);
async function measure({ size, rooms, clients }) {
  const interval = size >= 50 ? 500 : 250,
    duration = 10000,
    ramp = process.env.BURST ? 0 : Math.ceil(clients.length / 100) * 350;
  let start;
  let writes = 0,
    errors = 0,
    bytes = 0,
    incomplete = 0;
  const latency = [],
    sent = new Map();
  const records = clients.map(({ room, client, pass }, i) => {
    const agent = new Agent({ keepAlive: true, maxSockets: 1 });
    const labels = new Map();
    let rev = 0;
    const person = {
      name: "Editor " + i,
      color: "#112233",
      view: { x: 0, y: 0, scale: 1 },
      laser: false,
      preview: null,
      cursor: { x: i, y: 0 },
    };
    async function request(changes, active) {
      const before = performance.now();
      const body = JSON.stringify({
        room,
        client,
        pass,
        changes,
        rev,
        person: active ? person : undefined,
      });
      const data = await new Promise((resolve, reject) => {
        const req = post(
          endpoint,
          {
            agent,
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Content-Length": Buffer.byteLength(body),
            },
          },
          (r) => {
            let data = "";
            r.setEncoding("utf8");
            r.on("data", (chunk) => (data += chunk))
              .on("error", reject)
              .on("end", () =>
                r.statusCode === 200
                  ? resolve(data)
                  : reject(Error("Sync status " + r.statusCode)),
              );
          },
        );
        req.setTimeout(10000, () => req.destroy(Error("Request timed out")));
        req.on("error", reject);
        req.end(body);
      });
      const out = JSON.parse(data);
      if (active) {
        latency.push(performance.now() - before);
        bytes += Buffer.byteLength(data);
        if (changes.length) {
          writes++;
          sent.set(room, (sent.get(room) || 0) + 1);
        }
      }
      for (const [id, o] of out.changes) labels.set(id, o.text);
      rev = out.rev;
      return out.more;
    }
    return {
      async warmup() {
        await delay((i * ramp) / clients.length);
        await request([], false);
      },
      close() {
        agent.destroy();
      },
      async run() {
        await delay(
          Math.max(
            0,
            start - performance.now() + (i * interval) / clients.length,
          ),
        );
        let tick = 0;
        while (performance.now() < start + duration) {
          const time = performance.now(),
            id = client + "-" + tick;
          person.cursor.y = tick;
          const writesNow = (tick + i) % (1000 / interval) === 0;
          const changes = writesNow
            ? [
                [
                  id,
                  {
                    id,
                    kind: "note",
                    x: i,
                    y: tick,
                    w: 120,
                    h: 95,
                    color: "#ffdd42",
                    z: tick,
                    text: id,
                  },
                ],
              ]
            : [];
          try {
            await request(changes, true);
          } catch (e) {
            if (!errors++) console.error(e.message, e.code);
            break;
          }
          tick++;
          await delay(Math.max(0, time + interval - performance.now()));
        }
      },
      async verify() {
        let tries = 0;
        while (await request([], false)) {
          if (++tries > 100) throw Error("Pagination did not settle");
        }
        if (
          rev !== sent.get(room) ||
          labels.size !== rev ||
          [...labels].some(([id, label]) => id !== label)
        )
          incomplete++;
      },
    };
  });
  if (ramp) await Promise.all(records.map((c) => c.warmup()));
  start = performance.now() + 100;
  await Promise.all(records.map((c) => c.run()));
  const seconds = (performance.now() - start) / 1000;
  for (let i = 0; i < records.length; i += 40)
    await Promise.all(records.slice(i, i + 40).map((c) => c.verify()));
  records.forEach((c) => c.close());
  const result = {
    users: clients.length,
    rooms,
    seconds: +seconds.toFixed(2),
    requests: latency.length,
    writes,
    perSecond: Math.round(latency.length / seconds),
    target: (clients.length * 1000) / interval,
    p50: percentile(latency, 0.5),
    p95: percentile(latency, 0.95),
    p99: percentile(latency, 0.99),
    MBps: +(bytes / 1e6 / seconds).toFixed(2),
    errors,
    incomplete,
  };
  console.log(JSON.stringify(result));
  assert.equal(errors + incomplete, 0);
}
try {
  const [ready] = await Promise.race([
    once(host, "message"),
    once(host, "exit"),
  ]);
  assert.equal(ready, "ready");
  for (const scenario of scenarios)
    if (scenario.clients.length >= Number(process.env.MIN_USERS || 0))
      await measure(scenario);
} finally {
  if (host.exitCode === null) {
    host.kill();
    await once(host, "exit");
  }
  rmSync(dir, { recursive: true, force: true });
}
