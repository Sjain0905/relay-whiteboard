// Bundle the same TypeScript functions the UI imports, without starting a browser.
import { build } from "esbuild";
import assert from "node:assert/strict";
const result = await build({
  entryPoints: ["app/geometry.ts"],
  bundle: true,
  write: false,
  format: "esm",
});
const { resize, turn, rotate, reorder, endpoints, updateEnd } = await import(
  "data:text/javascript;base64," +
    Buffer.from(result.outputFiles[0].contents).toString("base64")
);
const a = { id: "a", kind: "rect", x: 0, y: 0, w: 100, h: 100, rot: 0, z: 1 };
const b = { ...a, id: "b", x: 200, z: 2 },
  c = { ...b, id: "c", z: 3 },
  d = { ...c, id: "d", z: 4 };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + " vs " + b);
const compare = (a, b) => {
  near(a.x, b.x);
  near(a.y, b.y);
};
const [u, v] = turn([a, b], 90);
compare(u, { x: 100, y: -100 });
compare(v, { x: 100, y: 100 });
const [A, B] = resize(
  [a, b],
  { x: 300, y: 100 },
  { x: 600, y: 200 },
  "se",
  false,
);
near(A.w, 200);
near(B.x, 400);
for (const ang of [-34, 0, 90, 177]) {
  const o = { ...a, rot: ang };
  const [newItem] = resize(
    [o],
    { x: 0, y: 0 },
    { x: 140, y: 120 },
    "se",
    false,
  );
  compare(
    rotate({ x: 0, y: 0 }, { x: 50, y: 50 }, ang),
    rotate(
      newItem,
      { x: newItem.x + newItem.w / 2, y: newItem.y + newItem.h / 2 },
      ang,
    ),
  );
}
const arrow = {
  ...a,
  kind: "arrow",
  rot: 90,
  path: [
    { x: 0, y: 0 },
    { x: 100, y: 100 },
  ],
};
const old = endpoints(arrow);
const changed = updateEnd(arrow, 1, { x: 120, y: 160 });
compare(old[0], endpoints(changed)[0]);
compare(endpoints(changed)[1], { x: 120, y: 160 });
const list = [a, b, c, d];
for (const [dir, ids, expected] of [
  ["front", "ab", "cdab"],
  ["forward", "ab", "cabd"],
  ["backward", "bc", "bcad"],
  ["back", "cd", "cdab"],
  ["forward", "ac", "badc"],
]) {
  const mods = reorder(list, new Set([...ids]), dir);
  assert.equal(
    list
      .map((o) => mods.find((i) => i.id === o.id) || o)
      .sort((a, b) => a.z - b.z)
      .map((o) => o.id)
      .join(""),
    expected,
  );
}
console.log(
  "PASS rotated anchors, group resize and rotation, arrow endpoint editing and four layer commands",
);
