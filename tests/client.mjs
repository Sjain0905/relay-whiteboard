import assert from "node:assert/strict";
import { relay } from "./helpers.mjs";
const { Board, RoomState } = relay;
const room = new RoomState("Whiteboard", false);
let offline = false;
function session(id) {
  return {
    displayName: id,
    room: "abc",
    name: "Whiteboard",
    template: false,
    exchange: async (data) => {
      if (offline) throw Error("Offline");
      return room.exchange(id, data);
    },
    close: () => {},
  };
}
Object.assign(globalThis, {
  document: { hidden: false },
  innerWidth: 1200,
  innerHeight: 720,
  window: globalThis,
  localStorage: { getItem: () => null },
});
const wait = async (check) => {
  for (let i = 0; i < 350; i++) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 35));
  }
  throw Error("Client convergence timeout");
};
const a = new Board(() => {}, session("create"));
await wait(() => a.ready);
offline = true;
const records = Array.from({ length: 90 }, (_, i) => [
  "s" + i,
  {
    id: "s" + i,
    kind: "rect",
    x: i * 10,
    y: i,
    w: 30,
    h: 30,
    z: i,
    color: "#112233",
  },
]);
a.apply(records);
await wait(() => !a.online);
assert.equal(a.pending.size, 90);
offline = false;
a.queue(0);
await wait(() => a.pending.size === 0);
const b = new Board(() => {}, session("join"));
await wait(() => b.ready);
assert.equal(b.objects.length, 90);
assert.equal(b.rev, 90);
assert.ok(b.view.x > 400);
const paths = Array.from({ length: 14 }, (_, i) => [
  "pen" + i,
  {
    ...records[i][1],
    id: "pen" + i,
    kind: "pen",
    path: Array.from({ length: 3700 }, (_, j) => ({
      x: j * 0.15678921,
      y: j * 0.16232851,
    })),
  },
]);
b.apply(paths);
await wait(() => !b.pending.size);
await wait(() => a.objects.length === 104);
b.undo();
await wait(() => !b.pending.size && a.objects.length === 90);
for (const board of [a, b]) {
  board.stopped = true;
  clearTimeout(board.wake);
}
console.log(
  "PASS real board client retry, paginated reload, large stroke batches, remote undo",
);
