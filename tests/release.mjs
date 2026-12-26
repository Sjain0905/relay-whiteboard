// This suite creates temporary test rooms. It only targets the local service.
import assert from "node:assert/strict";
import { test } from "node:test";
const base = `http://127.0.0.1:${process.env.RELAY_TEST_PORT || 8797}`;
const call = (path, data, headers = {}) =>
  fetch(base + "/api/" + path, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(data),
  });
const name = crypto.randomUUID(),
  password = crypto.randomUUID();
const open = async (mode) => {
  const r = await call("room", { mode, name, password });
  assert.equal(r.status, 200);
  return r.json();
};
const owner = await open("create");
const session = (auth, i) => ({
  room: auth.room,
  pass: auth.pass,
  client: "browser" + i,
  rev: 0,
  changes: [],
});
const first = session(owner, 0);
const mark = (id) => [
  id,
  {
    id,
    kind: "rect",
    x: 100,
    y: 100,
    w: 125,
    h: 55,
    z: 2,
    color: "#fc5000",
    text: "Sketch " + id,
  },
];
const sync = async (data) => {
  const r = await call("sync", data);
  assert.equal(r.status, 200);
  assert.match(r.headers.get("cache-control"), /no-store/);
  return r.json();
};
await test("Static page, fonts and security headers", async () => {
  const r = await fetch(base);
  assert.match(
    r.headers.get("content-security-policy"),
    /frame-ancestors 'none'/,
  );
  assert.equal(r.headers.get("referrer-policy"), "no-referrer");
  for (const file of [...(await r.text()).matchAll(/(?:src|href)="(.*?)"/g)]
    .map((x) => x[1])
    .concat([
      "/fonts/ui.woff2",
      "/fonts/notes.woff2",
      "/fonts/heading.woff2",
    ])) {
    const resp = await fetch(base + file);
    assert.equal(resp.status, 200);
    assert.ok((await resp.arrayBuffer()).byteLength > 100);
  }
});
await test("Invalid forms, invalid or missing credentials, invalid objects and batch limits", async () => {
  assert.equal(
    (await call("room", { mode: "create", name, password: "abc" })).status,
    400,
  );
  assert.equal(
    (
      await call(
        "room",
        { mode: "join", name, password },
        { "content-type": "text/plain" },
      )
    ).status,
    415,
  );
  assert.equal((await call("sync", { ...first, pass: undefined })).status, 401);
  assert.equal(
    (await call("sync", { ...first, pass: "a".repeat(64) })).status,
    401,
  );
  assert.equal(
    (await call("sync", { ...first, changes: [["z", { kind: "unknown" }]] }))
      .status,
    400,
  );
  assert.equal(
    (
      await call("sync", {
        ...first,
        changes: Array.from({ length: 41 }, (_, i) => mark("over" + i)),
      })
    ).status,
    400,
  );
  assert.equal(
    (await call("room", { mode: "join", password, name: "a".repeat(5000) }))
      .status,
    413,
  );
  assert.equal(
    (await call("sync", first, { "sec-fetch-site": "cross-site" })).status,
    403,
  );
  assert.equal((await call("sync", { ...first, changes: [mark("a"), mark("a")] })).status, 400);
  assert.deepEqual((await sync(first)).changes, []);
});
await test("Eight participants draw 96 distinct objects, paginate to the same state, then rejoin", async () => {
  const users = await Promise.all(
    Array.from({ length: 7 }, async (_, i) =>
      session(await open("join"), i + 1),
    ),
  );
  users.unshift(first);
  const latency = [];
  for (let k = 0; k < 12; k++)
    await Promise.all(
      users.map(async (u, i) => {
        const start = performance.now();
        const r = await sync({
          ...u,
          changes: [mark("object" + k + "_" + i)],
          person: {
            name: "Editor " + i,
            color: "#124afe",
            cursor: { x: 2 * k, y: i },
            laser: false,
            view: { x: 1, y: 0, scale: 1 },
            preview: null,
          },
        });
        latency.push(performance.now() - start);
        u.rev = r.rev;
      }),
    );
  console.log(
    "Local write response p95, ms:",
    latency.sort((a, b) => a - b)[Math.floor(latency.length * 0.95)].toFixed(1),
  );
  const reload = async (u) => {
    let rev = 0,
      items = new Map(),
      r;
    do {
      r = await sync({ ...u, rev });
      for (const [id, item] of r.changes) items.set(id, item);
      rev = r.rev;
    } while (r.more);
    assert.equal(items.size, 96);
    assert.equal(rev, 96);
    assert.equal(r.peers.length, 7);
    return [...items].sort();
  };
  const all = await Promise.all(users.map(reload));
  for (const items of all) assert.deepEqual(items, all[0]);
  const later = session(await open("join"), 9);
  const reply = await sync(later);
  assert.equal(reply.peers.length, 8);
  assert.equal(reply.more, true);
  await call("sync", { ...first, exit: true });
  assert.equal((await sync(later)).peers.length, 7);
  const del = await sync({ ...later, rev: 96, changes: [["object1_1", null]] });
  assert.deepEqual(del.changes, [["object1_1", null]]);
});
await test("Shared timer, saved chat, participant departure, and independent session revocation", async () => {
  const a = session(await open("join"), 20),
    b = session(await open("join"), 21);
  const changes = [
    [
      "timer",
      { ...mark("timer")[1], kind: "timer", until: Date.now() + 30000 },
    ],
    [
      "chat",
      {
        ...mark("chat")[1],
        kind: "message",
        text: "Hello 👋",
        author: "Test user",
      },
    ],
  ];
  await sync({ ...a, changes });
  assert.deepEqual((await sync({ ...b, rev: 97 })).changes, changes);
  await call("room", { mode: "leave", room: a.room, pass: a.pass });
  assert.equal((await call("sync", a)).status, 401);
  assert.deepEqual((await sync({ ...b, rev: 99 })).changes, []);
});
