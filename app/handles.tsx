import { type Item, mid } from "./board";
import { frame } from "./geometry";

export function Handles({ items, scale }: { items: Item[]; scale: number }) {
  if (!items.length) return null;
  const f = frame(items),
    c = mid(f),
    d = 1 / scale,
    pad = 6 * d;
  const x = f.x - pad,
    y = f.y - pad,
    w = f.w + pad * 2,
    h = f.h + pad * 2;
  const line = items.length === 1 && items[0].kind === "arrow";
  const accent = "#f55724";
  function grip(
    cx: number,
    cy: number,
    action: string,
    cursor: string,
    round = false,
  ) {
    return (
      <g key={action} data-grip={action} style={{ cursor }}>
        <rect
          x={cx - 12 * d}
          y={cy - 12 * d}
          width={24 * d}
          height={24 * d}
          fill="transparent"
        />
        <rect
          x={cx - 5 * d}
          y={cy - 5 * d}
          width={10 * d}
          height={10 * d}
          rx={(round ? 5 : 2) * d}
          fill="white"
          stroke={accent}
          strokeWidth={1.7 * d}
        />
      </g>
    );
  }
  return (
    <g data-ui="" transform={`rotate(${f.rot || 0} ${c.x} ${c.y})`}>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={2 * d}
        stroke={accent}
        fill="none"
        strokeWidth={1.4 * d}
        strokeDasharray={line ? "4 4" : undefined}
        pointerEvents="none"
      />
      <path
        d={`M${c.x} ${y}v${-25 * d}`}
        stroke={accent}
        strokeWidth={1.4 * d}
        pointerEvents="none"
      />
      {grip(c.x, y - 26 * d, "rotate", "grab", true)}
      {!line && [
        grip(x, y, "nw", "nwse-resize"),
        grip(x + w, y, "ne", "nesw-resize"),
        grip(x + w, y + h, "se", "nwse-resize"),
        grip(x, y + h, "sw", "nesw-resize"),
      ]}
      {line &&
        items[0].path?.map((p, index) =>
          grip(f.x + p.x, f.y + p.y, "end" + index, "crosshair", true),
        )}
    </g>
  );
}
