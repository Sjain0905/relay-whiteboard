import assert from "node:assert/strict";
import { relay, person } from "./helpers.mjs";
const {
  RoomState,
  LocalSave,
  restore,
  keyFor,
  seal,
  open,
  generateID,
  displayID,
  normalizeID,
  make,
  sample,
  snapshot,
} = relay;
const id = generateID();
assert.equal(normalizeID(" " + displayID(id).toLowerCase()), id);
assert.throws(() => normalizeID("bogus"));
const room = new RoomState("Private project", false);
const a = { ...make("note", 0, 0, "a"), text: "Confidential" };
const ask = (rev, changes = [], p) => ({ rev, changes, person: p });
const created = room.exchange("alice", ask(0, [["a", a]], person(1)));
const next = room.exchange("bob", ask(0, [["b", make("rect")]], person(2)));
assert.equal(next.peers[0].id, "alice");
assert.equal(next.changes.length, 2);
assert.equal(next.changes[1][1].id, "b");
assert.equal(room.exchange("alice", ask(created.rev)).changes.length, 1);
assert.throws(() => room.exchange("alice", ask(100)));
assert.throws(() =>
  room.exchange("alice", ask(0, Array(41).fill(["test", null]))),
);
assert.throws(() =>
  room.exchange(
    "alice",
    ask(0, [["bad", { ...a, color: "url(https://example.invalid)" }]]),
  ),
);
assert.throws(() =>
  room.exchange("alice", ask(0, [["x", { ...a, text: "x".repeat(1501) }]])),
);
assert.equal(room.rev, 2);
room.exchange("alice", ask(2, [["b", null]]));
assert.deepEqual(room.exchange("bob", ask(2)).changes, [["b", null]]);
snapshot.parse({
  name: "Template",
  template: true,
  items: sample().map((i) => [i.id, i]),
});
const password = crypto.randomUUID();
const key = await keyFor(password, "meeting/" + id);
const sealed = await seal(key, "guest/1", a);
assert.deepEqual(await open(key, "guest/1", sealed), a);
await assert.rejects(open(key, "guest/2", sealed));
new Uint8Array(sealed)[33] ^= 1;
await assert.rejects(open(key, "guest/1", sealed));
const files = new Map();
Object.defineProperty(globalThis, "localStorage", {
  value: { setItem: (k, v) => files.set(k, v) },
});
globalThis.window = globalThis;
const save = new LocalSave(
  password,
  () => room.export(),
  () => {},
);
save.schedule();
await save.flush();
assert.ok(!save.failed && !save.pending);
const text = files.get(save.slot);
assert.ok(!text.includes(a.text) && !text.includes(password));
assert.deepEqual(await restore(text, password), room.export());
await assert.rejects(restore(text, "incorrect-password"));
await assert.rejects(restore("bad format", password));
localStorage.setItem = () => {
  throw Error("Quota");
};
await save.flush();
assert.ok(save.failed);
assert.deepEqual(await restore(await save.text(), password), room.export());
console.log(
  "PASS IDs, independent edits, deletes, input validation, message integrity, autosave, recovery, wrong password and quota failures",
);
