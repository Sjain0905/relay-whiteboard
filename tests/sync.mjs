import assert from "node:assert/strict";
const url = `http://127.0.0.1:${process.env.RELAY_TEST_PORT || 8797}/api/sync`,
  name = crypto.randomUUID(),
  password = crypto.randomUUID();
async function login(mode) {
  const r = await fetch(url.replace("/sync", "/room"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode, name, password }),
  });
  assert.equal(r.status, 200);
  return r.json();
}
const { room, pass } = await login("create"),
  guest = await login("join");
const pt = { x: 0, y: 0 },
  line = {
    ...pt,
    w: 90,
    h: 35,
    z: 1,
    kind: "pen",
    color: "#242428",
    size: 4,
    path: [pt, { x: 90, y: 35 }],
  };
async function sync(client, changes = [], rev = 0, board = room) {
  const person = {
    name: client,
    color: "#231acd",
    cursor: pt,
    laser: false,
    view: { ...pt, scale: 1 },
    preview: null,
  };
  const r = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      client,
      changes,
      rev,
      person,
      room: board,
      pass: client === "Anna" ? pass : guest.pass,
    }),
  });
  if (!r.ok) throw new Error(r.status + " " + (await r.text()).slice(0, 200));
  return r.json();
}
await Promise.all(
  ["Anna", "Jo"].map((name, i) =>
    sync(name, [[name, { ...line, id: name, y: 100 * i }]]),
  ),
);
const [a, b] = await Promise.all([sync("Anna"), sync("Jo")]);
assert.equal(a.peers[0].name, "Jo");
assert.equal(b.peers[0].name, "Anna");
assert.deepEqual(a.changes, b.changes);
assert.equal(a.changes.length, 2);
await sync("Anna", [["Anna", null]]);
const delta = await sync("Jo", [], a.rev);
assert.deepEqual(delta.changes, [["Anna", null]]);
await assert.rejects(sync("Jo", [], 0, crypto.randomUUID()), /401/);
assert.equal(
  (await sync("newUser")).changes.filter(([id, payload]) => payload).length,
  1,
);
console.log(
  "PASS concurrent pen strokes, peer discovery, incremental deletion, board separation, new participant restore",
);

const objects = [
  {
    ...line,
    id: "hex",
    kind: "hexagon",
    text: "Design\nreview",
    fontSize: 24,
    font: "Notes",
    align: "left",
    bold: true,
    italic: true,
    rot: 29,
    fill: "tint",
    z: 8,
  },
  {
    ...line,
    id: "connector",
    kind: "arrow",
    route: "elbow",
    head: "both",
    stroke: 5,
    dashed: true,
    rot: 175,
    z: 3,
  },
  { ...line, id: "ink", brush: "marker", stroke: 16, rot: 15, z: 2 },
];
await sync(
  "Anna",
  objects.map((i) => [i.id, i]),
);
const after = await sync("Jo", [], delta.rev);
assert.deepEqual(
  after.changes,
  objects.map((i) => [i.id, i]),
);
console.log(
  "PASS shape, label, rotation, layers, arrow and marker properties round trip",
);
