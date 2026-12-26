export const shapes = [
  "rect",
  "ellipse",
  "diamond",
  "triangle",
  "hexagon",
  "pentagon",
  "star",
  "parallelogram",
  "trapezoid",
  "cylinder",
  "callout",
  "blockArrow",
] as const;
export type Shape = (typeof shapes)[number];
export const names: Record<Shape, string> = {
  rect: "Rectangle",
  ellipse: "Ellipse",
  diamond: "Diamond",
  triangle: "Triangle",
  hexagon: "Hexagon",
  pentagon: "Pentagon",
  star: "Star",
  parallelogram: "Parallelogram",
  trapezoid: "Trapezoid",
  cylinder: "Database",
  callout: "Speech bubble",
  blockArrow: "Block arrow",
};
export const isShape = (kind: string): kind is Shape =>
  (shapes as readonly string[]).includes(kind);
export const routes = ["straight", "curve", "elbow"] as const;
export const heads = ["none", "end", "both"] as const;
export const pens = ["smooth", "raw", "marker"] as const;
export const fills = ["empty", "tint", "solid"] as const;
export const faces = ["UI", "Notes", "Heading"] as const;
export const alignments = ["left", "center", "right"] as const;
export type Style = {
  route?: (typeof routes)[number];
  head?: (typeof heads)[number];
  brush?: (typeof pens)[number];
  fill?: (typeof fills)[number];
  dashed?: boolean;
  stroke?: number;
  font?: (typeof faces)[number];
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  align?: (typeof alignments)[number];
};
export function shapePath(kind: Shape, w: number, h: number) {
  const points = (p: number[][]) =>
    "M" + p.map(([x, y]) => x * w + " " + y * h).join("L") + "Z";
  const r = Math.min(w / 2, h / 2, 10);
  switch (kind) {
    case "rect":
      return `M${r} 0H${w - r}Q${w} 0 ${w} ${r}V${h - r}Q${w} ${h} ${w - r} ${h}H${r}Q0 ${h} 0 ${h - r}V${r}Q0 0 ${r} 0Z`;
    case "ellipse":
      return `M0 ${h / 2}a${w / 2} ${h / 2} 0 1 0 ${w} 0a${w / 2} ${h / 2} 0 1 0 ${-w} 0Z`;
    case "diamond":
      return points([
        [0.5, 0],
        [1, 0.5],
        [0.5, 1],
        [0, 0.5],
      ]);
    case "triangle":
      return points([
        [0.5, 0],
        [1, 1],
        [0, 1],
      ]);
    case "pentagon":
      return points([
        [0.5, 0],
        [1, 0.37],
        [0.82, 1],
        [0.18, 1],
        [0, 0.37],
      ]);
    case "hexagon":
      return points([
        [0.24, 0],
        [0.76, 0],
        [1, 0.5],
        [0.76, 1],
        [0.24, 1],
        [0, 0.5],
      ]);
    case "parallelogram":
      return points([
        [0.22, 0],
        [1, 0],
        [0.78, 1],
        [0, 1],
      ]);
    case "trapezoid":
      return points([
        [0.17, 0],
        [0.83, 0],
        [1, 1],
        [0, 1],
      ]);
    case "star":
      return points([
        [0.5, 0],
        [0.64, 0.34],
        [1, 0.37],
        [0.72, 0.61],
        [0.81, 1],
        [0.5, 0.78],
        [0.19, 1],
        [0.28, 0.61],
        [0, 0.37],
        [0.36, 0.34],
      ]);
    case "blockArrow":
      return points([
        [0, 0.25],
        [0.58, 0.25],
        [0.58, 0],
        [1, 0.5],
        [0.58, 1],
        [0.58, 0.75],
        [0, 0.75],
      ]);
    case "cylinder":
      return `M0 ${h * 0.14}a${w / 2} ${h * 0.14} 0 0 1 ${w} 0V${h * 0.86}a${w / 2} ${h * 0.14} 0 0 1 ${-w} 0Z M0 ${h * 0.14}a${w / 2} ${h * 0.14} 0 0 0 ${w} 0`;
    case "callout":
      return points([
        [0, 0],
        [1, 0],
        [1, 0.78],
        [0.45, 0.78],
        [0.19, 1],
        [0.22, 0.78],
        [0, 0.78],
      ]);
  }
}
