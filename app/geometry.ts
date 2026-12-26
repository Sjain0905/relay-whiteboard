import { type Item, type Point, type Board, mid, bounds } from "./board";

export type Box = Point & { w: number; h: number; rot?: number };
export type Order = "front" | "forward" | "backward" | "back";
export function rotate(p: Point, center: Point, deg: number) {
  const r = (deg * Math.PI) / 180,
    c = Math.cos(r),
    s = Math.sin(r);
  return {
    x: center.x + (p.x - center.x) * c - (p.y - center.y) * s,
    y: center.y + (p.x - center.x) * s + (p.y - center.y) * c,
  };
}
export function frame(items: Item[]): Box {
  return items.length === 1 ? items[0] : bounds(items);
}
export function turn(items: Item[], degrees: number) {
  const center = mid(frame(items));
  return items.map((i) => {
    const p = rotate(mid(i), center, degrees);
    return {
      ...i,
      x: p.x - i.w / 2,
      y: p.y - i.h / 2,
      rot: ((i.rot || 0) + degrees + 360) % 360,
    };
  });
}
export function resize(
  items: Item[],
  start: Point,
  now: Point,
  handle: string,
  constrain: boolean,
) {
  const f = frame(items),
    center = mid(f),
    ang = f.rot || 0;
  const a = rotate(start, center, -ang),
    p = rotate(now, center, -ang);
  const sx = handle.includes("e") ? 1 : -1,
    sy = handle.includes("s") ? 1 : -1;
  const fixed = {
    x: sx === 1 ? f.x : f.x + f.w,
    y: sy === 1 ? f.y : f.y + f.h,
  };
  const min =
    items.length > 1 ? 8 : ["pen", "arrow"].includes(items[0].kind) ? 1 : 24;
  let kx = f.w ? Math.max(min, f.w + sx * (p.x - a.x)) / f.w : 1;
  let ky = f.h ? Math.max(min, f.h + sy * (p.y - a.y)) / f.h : 1;
  if (constrain || items.length > 1) {
    kx = ky = Math.max(
      0.02,
      (kx * f.w ** 2 + ky * f.h ** 2) / Math.max(1, f.w ** 2 + f.h ** 2),
    );
  }
  return items.map((i) => {
    const w = i.w * kx,
      h = i.h * ky;
    const pt = rotate(
      {
        x: fixed.x + (mid(i).x - fixed.x) * kx,
        y: fixed.y + (mid(i).y - fixed.y) * ky,
      },
      center,
      ang,
    );
    const item = { ...i, x: pt.x - w / 2, y: pt.y - h / 2, w, h };
    if (i.path) item.path = i.path.map((v) => ({ x: v.x * kx, y: v.y * ky }));
    if (i.text || i.kind === "text") {
      const size =
        i.fontSize ?? (i.kind === "note" ? 25 : i.kind === "focus" ? 46 : 22);
      item.fontSize = Math.max(5, Math.min(512, size * Math.min(kx, ky)));
    }
    return item;
  });
}
export function endpoints(i: Item) {
  return (i.path || []).map((p) =>
    rotate({ x: i.x + p.x, y: i.y + p.y }, mid(i), i.rot || 0),
  );
}
export function updateEnd(i: Item, index: number, pt: Point) {
  const pts = endpoints(i);
  pts[index] = pt;
  const x = Math.min(pts[0].x, pts[1].x),
    y = Math.min(pts[0].y, pts[1].y);
  return {
    ...i,
    x,
    y,
    w: Math.abs(pts[0].x - pts[1].x),
    h: Math.abs(pts[0].y - pts[1].y),
    rot: 0,
    path: pts.map((p) => ({ x: p.x - x, y: p.y - y })),
  };
}
export function reorder(list: Item[], ids: Set<string>, direction: Order) {
  const front = direction === "front" || direction === "forward";
  const original = front ? [...list] : [...list].reverse();
  const active = (i: Item) => ids.has(i.id);
  let next = [...original];
  if (direction === "front" || direction === "back") {
    next = [...original.filter((i) => !active(i)), ...original.filter(active)];
  } else {
    for (let n = next.length - 2; n >= 0; n--) {
      if (active(next[n]) && !active(next[n + 1]))
        [next[n], next[n + 1]] = [next[n + 1], next[n]];
    }
  }
  if (next.every((o, n) => o === original[n])) return [];
  if (!front) next.reverse();
  return next
    .map((o, n) => ({ ...o, z: n + 1 }))
    .filter((o) => list.find((i) => i.id === o.id)?.z !== o.z);
}
export function arrange(b: Board, selection: Item[], direction: Order) {
  const result = reorder(
    b.objects,
    new Set(selection.map((i) => i.id)),
    direction,
  );
  b.apply(result.map((o) => [o.id, o]));
}
