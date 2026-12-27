// In-memory simulation only. No network traffic or third-party endpoints.
import { relay, person } from "./helpers.mjs";
import assert from "node:assert/strict";
const { RoomState, make, response } = relay;
for (const n of [10, 25, 50, 100]) {
  const room = new RoomState("Load test", false);
  const users = Array.from({ length: n }, (_, i) => ({
    person: person(i),
    rev: 0,
    items: new Map(),
  }));
  let count = 0;
  function send(user, changes = []) {
    const reply = response.parse(
      room.exchange(user.person.id, {
        rev: user.rev,
        changes,
        person: user.person,
      }),
    );
    user.rev = reply.rev;
    for (const [k, v] of reply.changes) user.items.set(k, v);
    count++;
    return reply.more;
  }
  const start = performance.now();
  for (let turn = 0; turn < 25; turn++) {
    for (const user of users) {
      const id = user.person.id + "-" + turn;
      send(user, [[id, make("rect", turn, turn, id)]]);
    }
  }
  for (const u of users) {
    while (send(u)) {}
    assert.equal(u.rev, 25 * n);
    assert.equal(u.items.size, 25 * n);
  }
  console.log(
    n +
      " simulated participants, " +
      count +
      " validated exchanges, " +
      room.rev +
      " edits, " +
      Math.round(performance.now() - start) +
      " ms, all converged",
  );
}
