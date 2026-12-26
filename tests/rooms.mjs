import assert from "node:assert/strict";
const call = async (path, object) =>
  fetch(`http://127.0.0.1:${process.env.RELAY_TEST_PORT || 8797}/api/` + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(object),
  });
const name = crypto.randomUUID(),
  password = crypto.randomUUID(),
  client = crypto.randomUUID();
const create = await call("room", { mode: "create", name, password });
if (create.status !== 200) {
  console.log(
    "Create failed",
    create.status,
    (await create.text()).slice(0, 300),
  );
  process.exit(1);
}
const { room, pass } = await create.json();
const sync = { client, room, changes: [], rev: 0 };
assert.equal((await call("sync", sync)).status, 401);
assert.equal(
  (await call("room", { mode: "join", room, password: crypto.randomUUID() }))
    .status,
  403,
);
assert.equal(
  (await call("room", { mode: "create", name, password })).status,
  409,
);
const guest = await (
  await call("room", { mode: "join", name: name.toUpperCase(), password })
).json();
assert.equal(guest.room, room);
assert.notEqual(guest.pass, pass);
const invite = await (
  await call("room", { mode: "join", room, password })
).json();
assert.equal(invite.room, room);
assert.equal((await call("sync", { ...sync, pass: guest.pass })).status, 200);
assert.equal(
  (await call("sync", { ...sync, room: crypto.randomUUID(), pass })).status,
  401,
);
assert.equal((await call("room", { mode: "resume", pass, room })).status, 200);
assert.equal((await call("room", { mode: "leave", pass, room })).status, 200);
assert.equal((await call("sync", { ...sync, pass })).status, 401);
assert.equal((await call("sync", { ...sync, pass: guest.pass })).status, 200);
console.log(
  "PASS protected create, wrong password, name conflicts, join by name, link entry, isolated sessions, logout and cross-room denial",
);
