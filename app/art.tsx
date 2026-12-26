import { isShape, shapePath } from "./options";
import { memo } from "react";
import { Item, Point, mid, bounds } from "./board";
function Sketch({ icon }: { icon: Item["icon"] }) {
  return (
    <g
      fill="none"
      stroke="#26232a"
      strokeWidth="2.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {icon === "map" ? (
        <>
          <path
            d="M8 14 24 8 42 15 58 9 56 46 41 52 24 45 7 51Z"
            fill="#fff"
            fillOpacity=".36"
          />
          <path d="M24 9 23 44M42 16 41 51" strokeWidth="2" />
          <path
            d="M13 37q8-17 18-8t17-4"
            strokeDasharray="3 5"
            strokeWidth="2.4"
          />
          <circle cx="14" cy="37" r="3" fill="#ff874b" />
          <path d="m46 17 7 7m0-8-8 9" stroke="#ec5e28" strokeWidth="3.4" />
        </>
      ) : icon === "stars" ? (
        <>
          <path
            d="M24 7C27 22 31 27 44 30Q27 33 24 51C21 38 18 34 5 31Q22 28 24 7Z"
            fill="#fff"
            fillOpacity=".35"
          />
          <path
            d="M48 2Q49 13 59 15Q50 17 48 28Q46 18 37 15Q47 13 48 2Z"
            fill="#fff3a6"
          />
          <path d="M49 36Q50 43 57 44Q50 45 49 52Q48 46 42 44Q48 43 49 36Z" />
        </>
      ) : icon === "browser" ? (
        <g transform="rotate(-8 32 30)">
          <path
            d="M8 11Q8 9 12 9L55 10Q58 10 58 14L57 47Q57 50 54 50L10 49Q7 49 7 45Z"
            fill="#fff"
            fillOpacity=".4"
          />
          <path d="M8 20 57 21M14 14h.5m5 .3h.5m5 .2h.5M15 28l15 .3M15 35h11M15 42h8" />
          <path d="M36 30 54 39 46 41 51 51 46 54 41 44 35 50Z" fill="#fff" />
        </g>
      ) : (
        <g transform="rotate(12 32 28)">
          <path
            d="M18 6Q18 2 23 2H43Q48 2 48 7L47 51Q47 55 42 55L21 54Q17 54 17 49Z"
            fill="white"
            fillOpacity=".47"
          />
          <path d="M28 7h9M30 49h5M8 18l4 4M4 28h6M54 17l6-5M55 24l7-1" />
          <path d="m25 29 5 6 10-13" strokeWidth="3.4" />
        </g>
      )}
    </g>
  );
}
export const font = (o: Item) =>
  o.font ??
  (o.kind === "focus" ? "Heading" : o.kind === "note" ? "Notes" : "UI");
let measure: CanvasRenderingContext2D | null;
function textLayout(o: Item) {
  const f = font(o);
  const ratio =
    (
      {
        triangle: 0.48,
        star: 0.41,
        diamond: 0.57,
        hexagon: 0.73,
        blockArrow: 0.62,
        parallelogram: 0.69,
        trapezoid: 0.72,
        ellipse: 0.77,
        pentagon: 0.68,
        note: 0.89,
        focus: 0.89,
      } as Record<string, number>
    )[o.kind] ?? 0.91;
  const w = Math.max(1, o.w * ratio);
  const room =
    o.h *
    (o.icon
      ? 0.53
      : ((
          {
            focus: 0.5,
            star: 0.3,
            triangle: 0.35,
            diamond: 0.45,
            ellipse: 0.63,
            callout: 0.68,
            cylinder: 0.49,
            blockArrow: 0.39,
            pentagon: 0.52,
          } as Record<string, number>
        )[o.kind] ?? 0.91));
  const ctx = (measure ??= document.createElement("canvas").getContext("2d")!);
  let size =
    o.fontSize ?? (o.kind === "focus" ? 46 : o.kind === "note" ? 25 : 22);
  let lines: string[] = [];
  for (;;) {
    ctx.font =
      (o.italic ? "italic " : "") + (o.bold ? "bold " : "") + size + "px " + f;
    lines = [];
    for (const row of (o.text || "").split("\n")) {
      let line = "";
      for (const word of row.split(/(?<=\s)/u)) {
        if (line && ctx.measureText((line + word).trimEnd()).width > w) {
          lines.push(line.trimEnd());
          line = "";
        }
        if (ctx.measureText(word.trimEnd()).width <= w) line += word;
        else {
          for (const char of Array.from(word)) {
            if (line && ctx.measureText(line + char).width > w) {
              lines.push(line);
              line = "";
            }
            line += char;
          }
        }
      }
      lines.push(line.trimEnd());
    }
    if (o.kind === "text" || size <= 4 || lines.length * size * 1.18 <= room)
      break;
    size = Math.max(4, size - 1);
  }
  return { size, lines, w, f, room };
}
export function fitText(o: Item) {
  if (o.kind !== "text" || !o.text) return o;
  const item = { ...o, w: Math.max(o.w, (o.fontSize ?? 22) * 1.8) };
  const { size, lines } = textLayout(item);
  return {
    ...item,
    h: Math.max(item.h, Math.ceil(lines.length * size * 1.3 + 6)),
  };
}
function label(o: Item) {
  const { size, lines, w, f, room } = textLayout(o);
  const lineH = size * 1.18,
    y =
      (o.icon
        ? 0.68
        : o.kind === "focus"
          ? 0.473
          : o.kind === "triangle"
            ? 0.68
            : o.kind === "callout"
              ? 0.39
              : o.kind === "cylinder"
                ? 0.59
                : o.kind === "pentagon"
                  ? 0.58
                  : 0.5) *
        o.h -
      ((lines.length - 1) * lineH) / 2 +
      size * 0.35;
  return (
    <text
      textAnchor={
        o.align === "left" ? "start" : o.align === "right" ? "end" : "middle"
      }
      fontWeight={o.bold ? 700 : 400}
      fontStyle={o.italic ? "italic" : "normal"}
      xmlSpace="preserve"
      fontSize={size}
      fontFamily={f}
      fill={
        o.kind === "text"
          ? o.color
          : o.fill === "solid" && o.color !== "#19a784"
            ? "#ffffff"
            : "#222127"
      }
    >
      {lines.slice(0, Math.max(1, Math.floor(room / lineH))).map((line, i) => (
        <tspan
          x={
            o.align === "left"
              ? (o.w - w) / 2
              : o.align === "right"
                ? (o.w + w) / 2
                : o.w / 2
          }
          y={y + lineH * i}
          key={i}
        >
          {line}
        </tspan>
      ))}
    </text>
  );
}
function tip(a: Point, b: Point, size: number) {
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const wing = (m: number) =>
    [b.x - size * Math.cos(angle + m), b.y - size * Math.sin(angle + m)].join(
      " ",
    );
  return (
    "M" +
    wing(0.51) +
    " Q" +
    (b.x - (b.x - a.x) * 0.025) +
    " " +
    (b.y - (b.y - a.y) * 0.025) +
    " " +
    b.x +
    " " +
    b.y +
    " L" +
    wing(-0.52)
  );
}
function anchors(a: Item, b: Item) {
  const p = mid(a),
    q = mid(b),
    sx = Math.sign(q.x - p.x) || 1,
    sy = Math.sign(q.y - p.y) || 1;
  const sep = Math.abs(q.y - p.y);
  const start = { x: p.x + sx * a.w * 0.414, y: p.y + sy * a.h * 0.31 };
  const end = { x: q.x - sx * (b.w / 2 + 18), y: q.y + sy * 2 };
  return { start, end, sx, sy, sep };
}
export function freeArrow(o: Item, items: Map<string, Item>): Item {
  const a = items.get(o.from || ""),
    b = items.get(o.to || "");
  if (!a || !b) return o;
  const { start, end } = anchors(a, b);
  const x = Math.min(start.x, end.x),
    y = Math.min(start.y, end.y);
  return {
    ...o,
    x,
    y,
    w: Math.abs(end.x - start.x),
    h: Math.abs(end.y - start.y),
    from: undefined,
    to: undefined,
    route: "curve",
    path: [start, end].map((p) => ({ x: p.x - x, y: p.y - y })),
  };
}
function connector(a: Item, b: Item, o: Item) {
  const { start, end, sx, sy, sep } = anchors(a, b);
  const c = {
    x: start.x + sx * 27,
    y: start.y + sy * Math.min(77, sep * 0.39),
  };
  const d = { x: end.x - sx * 55, y: end.y - sy * 5 };
  return (
    "M" +
    start.x +
    " " +
    start.y +
    " C" +
    [c.x, c.y, d.x, d.y, end.x, end.y].join(" ") +
    (o.head === "none" ? "" : tip(d, end, 15)) +
    (o.head === "both" ? tip(c, start, 15) : "")
  );
}
const pair = (p: Point) => p.x + " " + p.y;
export function strokePath(o: Item) {
  const pts = o.path || [];
  if (pts.length < 2) return "";
  const a = pts[0],
    b = pts.at(-1)!;
  let d = "M" + pair(a);
  if (o.kind === "pen") {
    if (o.brush === "raw" || pts.length < 3)
      return (
        d +
        pts
          .slice(1)
          .map((p) => "L" + pair(p))
          .join("")
      );
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i],
        next = pts[i + 1];
      d +=
        "Q" +
        pair(p) +
        " " +
        pair({ x: (p.x + next.x) / 2, y: (p.y + next.y) / 2 });
    }
    return d + "L" + pair(b);
  }
  const dx = b.x - a.x,
    dy = b.y - a.y;
  let before = b,
    after = a;
  if (o.route === "curve") {
    const q = {
      x: (a.x + b.x) / 2 + dy * 0.38,
      y: (a.y + b.y) / 2 - dx * 0.38,
    };
    before = after = q;
    d += "Q" + pair(q) + " " + pair(b);
  } else if (o.route === "elbow" && Math.abs(dx) > 1 && Math.abs(dy) > 1) {
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    before = horizontal
      ? { x: a.x + dx / 2, y: a.y }
      : { x: a.x, y: a.y + dy / 2 };
    after = horizontal ? { x: before.x, y: b.y } : { x: b.x, y: before.y };
    d += "L" + pair(before) + "L" + pair(after) + "L" + pair(b);
  } else d += "L" + pair(b);
  const len = Math.min(Math.hypot(dx, dy) * 0.32, 10 + 2 * (o.stroke ?? 3));
  return (
    d +
    (o.head === "none" ? "" : tip(after, b, len)) +
    (o.head === "both" ? tip(before, a, len) : "")
  );
}
export const Artwork = memo(function Artwork({
  o,
  a,
  b,
  edit,
}: {
  o: Item;
  a?: Item;
  b?: Item;
  edit: boolean;
  fonts: boolean;
}) {
  const w = o.w,
    h = o.h;
  if (o.kind === "arrow" || o.kind === "pen") {
    if (o.from && (!a || !b)) return null;
    const path = a && b ? connector(a, b, o) : strokePath(o);
    const weight = o.stroke ?? o.size ?? 3;
    return (
      <g
        data-id={o.id}
        transform={
          o.from
            ? undefined
            : `translate(${o.x} ${o.y}) rotate(${o.rot || 0} ${o.w / 2} ${o.h / 2})`
        }
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path
          d={path}
          stroke="transparent"
          strokeWidth="16"
          pointerEvents="stroke"
        />
        <path
          d={o.dashed ? path.split("M").slice(0, 2).join("M") : path}
          stroke={o.color}
          strokeWidth={weight}
          strokeOpacity={o.brush === "marker" ? 0.35 : 1}
          strokeDasharray={o.dashed ? weight * 3 + " " + weight * 2 : undefined}
        />
        {o.dashed &&
          path
            .split("M")
            .slice(2)
            .map((tail, i) => (
              <path
                key={i}
                d={"M" + tail}
                stroke={o.color}
                strokeWidth={weight}
              />
            ))}
      </g>
    );
  }
  return (
    <g
      data-id={o.id}
      transform={
        "translate(" +
        o.x +
        " " +
        o.y +
        ") rotate(" +
        (o.rot || 0) +
        " " +
        w / 2 +
        " " +
        h / 2 +
        ")"
      }
    >
      <rect width={w} height={h} fill="transparent" />
      {o.kind === "note" && (
        <>
          <rect
            width={w}
            height={h}
            fill={o.color}
            rx={3}
            filter="url(#shadow)"
          />
          <rect width={w} height={h} fill="url(#paper)" rx={3} />
          {o.icon && (
            <g
              transform={`translate(${w / 2} ${h * 0.117}) scale(${Math.min(w / 192, h / 180)}) translate(-32 0)`}
            >
              <Sketch icon={o.icon} />
            </g>
          )}
        </>
      )}
      {o.kind === "focus" && (
        <svg
          width={w}
          height={h}
          viewBox="0 0 388 150"
          style={{ overflow: "visible" }}
        >
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M207 7C97 4 5 29 5 77C5 123 111 146 200 143C305 142 385 113 382 72C378 30 291 4 179 6C127 7 83 15 57 26"
              stroke={o.color}
              strokeWidth="3.2"
            />
            <path
              d="M61 103Q194 84 329 99Q205 94 111 108"
              stroke="#ff8249"
              strokeWidth="6"
            />
            <path
              d="M71 2 56 -17M88 -4 83 -25M54 13 36 4"
              stroke="#ff642d"
              strokeWidth="4.7"
            />
          </g>
        </svg>
      )}
      {isShape(o.kind) && (
        <path
          d={shapePath(o.kind, w, h)}
          fill={o.color}
          fillOpacity={o.fill === "solid" ? 1 : o.fill === "empty" ? 0 : 0.12}
          stroke={o.color}
          strokeWidth={o.stroke ?? 3}
          strokeLinejoin="round"
          strokeDasharray={o.dashed ? "10 7" : undefined}
        />
      )}
      {!edit && label(o)}
    </g>
  );
});
export function Defs() {
  return (
    <defs>
      <pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="1.17" fill="#d7d9de" />
      </pattern>
      <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow
          dx="0"
          dy="2"
          stdDeviation="1"
          floodColor="#372316"
          floodOpacity=".07"
        />
        <feDropShadow
          dx="0"
          dy="6"
          stdDeviation="6"
          floodColor="#372316"
          floodOpacity=".098"
        />
      </filter>
      <linearGradient id="paper" x1="0%" y1="0%" x2="10%" y2="100%">
        <stop stopColor="white" stopOpacity=".02" />
        <stop offset="1" stopColor="white" stopOpacity=".21" />
      </linearGradient>
    </defs>
  );
}
export async function download(svg: SVGSVGElement, list: Item[], name: string) {
  const b = bounds(list.filter((i) => !i.from)),
    w = b.w + 150,
    h = b.h + 150;
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute("viewBox", [b.x - 75, b.y - 75, w, h].join(" "));
  copy.setAttribute("width", String(w));
  copy.setAttribute("height", String(h));
  copy.querySelectorAll("[data-ui]").forEach((e) => e.remove());
  copy.querySelector("#scene")!.removeAttribute("transform");
  const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
  style.textContent = (
    await Promise.all(
      ["Heading", "UI", "Notes"].map(async (f) => {
        const bytes = new Uint8Array(
          await (
            await fetch("/fonts/" + f.toLowerCase() + ".woff2")
          ).arrayBuffer(),
        );
        const src = btoa(
          Array.from(bytes, (n) => String.fromCharCode(n)).join(""),
        );
        return (
          "@font-face{font-family:" +
          f +
          ";src:url(data:font/woff2;base64," +
          src +
          ")}"
        );
      }),
    )
  ).join("");
  copy.insertBefore(style, copy.firstChild);
  const image = new Image();
  image.src =
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(new XMLSerializer().serializeToString(copy));
  await image.decode();
  const canvas = document.createElement("canvas"),
    s = Math.min(2, 6000 / Math.max(w, h));
  canvas.width = w * s;
  canvas.height = h * s;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const link = document.createElement("a");
  link.download = name + ".png";
  link.href = canvas.toDataURL();
  link.click();
}
