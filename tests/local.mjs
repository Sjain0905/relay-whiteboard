import { fork } from "node:child_process";
import { once } from "node:events";
import { networkInterfaces } from "node:os";
import assert from "node:assert/strict";
const lan = process.argv.includes("--lan");
const server = fork(
  process.env.RELAY_ENTRY || "scripts/serve.mjs",
  lan ? ["--lan"] : [],
  {
    env: {
      ...process.env,
      LOCAL_STORE: "memory://",
      PORT: "18987",
      RELAY_CERT: "",
      RELAY_KEY: "",
    },
  },
);
const base = "http://127.0.0.1:18987";
const post = (base, path, body, headers = {}) =>
  fetch(base + "/api/" + path, {
    method: "POST",
    redirect: "error",
    headers: { "content-type": "application/json", origin: base, ...headers },
    body: JSON.stringify(body),
  });
try {
  assert.equal(
    (await Promise.race([once(server, "message"), once(server, "exit")]))[0],
    "ready",
  );
  const html = await (await fetch(base)).text();
  assert.match(html, /name="relay-role" content="host"/);
  const share = html.match(/name="relay-share" content="([^"]*)"/)[1];
  if (!lan) assert.equal(share, "");
  else {
    assert.ok(
      Object.values(networkInterfaces())
        .flat()
        .some((i) => share === "http://" + i.address + ":18987"),
    );
    const guestPage = await (await fetch(share)).text();
    assert.match(guestPage, /name="relay-role" content="guest"/);
    assert.equal(
      (
        await post(share, "room", {
          mode: "create",
          name: "Guest",
          password: crypto.randomUUID(),
        })
      ).status,
      403,
    );
  }
  const guest = share || base;
  const name = crypto.randomUUID(),
    password = crypto.randomUUID();
  const session = { name, password, mode: "create" };
  assert.equal(
    (await post(base, "room", session, { origin: "https://example.org" }))
      .status,
    403,
  );
  assert.equal((await fetch(base + "/api/room")).status, 405);
  const a = await (await post(base, "room", session)).json();
  assert.ok(a.pass);
  assert.equal(a.password, undefined);
  const b = await (
    await post(guest, "room", { room: a.room, password, mode: "join" })
  ).json();
  assert.ok(b.pass);
  assert.notEqual(a.pass, b.pass);
  const person = {
    name: "Host",
    color: "#123456",
    laser: false,
    cursor: null,
    view: { x: 0, y: 0, scale: 1 },
    preview: null,
  };
  const sync = (where, user, client, extra = {}) =>
    post(where, "sync", {
      client,
      room: user.room,
      pass: user.pass,
      changes: [],
      rev: 0,
      ...extra,
    });
  const note = [
    "n",
    {
      id: "n",
      kind: "note",
      text: "Local",
      x: 1,
      y: 1,
      w: 10,
      h: 20,
      color: "#333333",
      z: 0,
    },
  ];
  assert.equal(
    (await sync(base, a, "host", { person, changes: [note] })).status,
    200,
  );
  const reply = await (
    await sync(guest, b, "guest", { person: { ...person, name: "Guest" } })
  ).json();
  assert.deepEqual(reply.changes, [note]);
  assert.equal(reply.peers[0].name, "Host");
  assert.equal(reply.peers[0].owner, undefined);
  assert.equal(
    (await post(guest, "room", { mode: "leave", room: b.room, pass: b.pass }))
      .status,
    200,
  );
  assert.equal((await sync(guest, b, "guest")).status, 401);
  assert.deepEqual((await (await sync(base, a, "host")).json()).peers, []);
  console.log(
    "PASS",
    lan ? "private network" : "local-only",
    "host, origin, join, presence, save, logout and isolation",
  );
} finally {
  if (server.exitCode === null) {
    server.kill();
    await once(server, "exit");
  }
}
