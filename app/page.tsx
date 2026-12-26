"use client";
import {
  useEffect,
  useState,
  useReducer,
  useRef,
  type PointerEvent as PE,
} from "react";
import {
  Board,
  type Item,
  type Point,
  type Tool,
  make,
  inks,
  papers,
  uid,
  mid,
  extent,
  stack,
} from "./board";
import { Artwork, Defs, font, fitText, freeArrow } from "./art";
import { type Session, access, RoomGate, sessionKey } from "./room";
import { Controls, tools } from "./controls";
import { isShape, type Style } from "./options";

import { turn, resize, frame, updateEnd, arrange } from "./geometry";
import { Handles } from "./handles";

type Drag = {
  start: Point;
  type: Tool | "resize" | "move" | "box" | "rotate" | "endpoint";
  grip?: string;
  items: Item[];
  path: Point[];
  moved?: boolean;
  erased?: Set<string>;
};
const hit = (target: EventTarget | null) =>
  (target as Element)?.closest?.("[data-id]")?.getAttribute("data-id") || "";
const canEdit = (o: Item) => !["pen", "arrow"].includes(o.kind);
function clamp(s: number) {
  return Math.min(5, Math.max(0.04, s));
}
export default function Page() {
  const [, update] = useReducer((n) => n + 1, 0);
  const [fonts, loaded] = useState(false);
  const [board, setBoard] = useState<Board>();
  const [invite, invited] = useState<string | null>(null);
  const [session, start] = useState<Session>();
  function enter(s: Session) {
    sessionStorage.setItem(sessionKey(s.room), s.pass);
    history.replaceState(null, "", "?room=" + s.room);
    if (board?.expired && board.room === s.room) {
      board.session = s;
      board.expired = false;
      board.stopped = false;
      board.queue(0);
      update();
    } else start(s);
  }
  useEffect(() => {
    let mounted = true;
    const room = new URL(location.href).searchParams.get("room") || "";
    const pass = room ? sessionStorage.getItem(sessionKey(room)) : null;
    if (pass)
      access({ mode: "resume", room, pass })
        .then((s) => {
          if (mounted) start({ ...s, pass });
        })
        .catch(() => {
          if (mounted) invited(room);
        });
    else invited(room);
    return () => {
      mounted = false;
    };
  }, []);
  useEffect(() => {
    if (!session) return;
    const b = new Board(update, session);

    setBoard(b);
    const leave = (e: BeforeUnloadEvent) => {
      if (b.pending.size) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    const resize = () => {
      if (!b.history.length && !b.follow) b.fit(true);
      update();
    };
    const hide = () => b.close();
    const resume = () => {
      b.stopped = false;
      b.lastSent = 0;
      b.queue(0);
    };
    window.addEventListener("beforeunload", leave);
    window.addEventListener("resize", resize);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", resume);
    Promise.all([
      document.fonts.load("25px Notes"),
      document.fonts.load("46px Heading"),
      document.fonts.load("22px UI"),
    ]).then(() => loaded(true));
    return () => {
      b.close();
      window.removeEventListener("beforeunload", leave);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", resume);
    };
  }, [session]);
  if (board?.expired)
    return <RoomGate invite={board.room} expired enter={enter} />;
  if (board?.ready) return <Canvas b={board} fonts={fonts} />;
  if (session || invite === null)
    return (
      <main className="lobby">
        <div className="roomWrap">
          {board && !board.online ? "Reconnecting…" : "Opening board…"}
        </div>
      </main>
    );
  return <RoomGate invite={invite} enter={enter} />;
}

function Canvas({ b, fonts }: { b: Board; fonts: boolean }) {
  const [tool, setTool] = useState<Tool>("select"),
    [menu, show] = useState(""),
    [sel, select] = useState<string[]>([]);
  const [editing, edit] = useState<Item | null>(null),
    [present, setPresent] = useState(false),
    [space, hold] = useState(false);
  const [color, setColor] = useState(inks[0]),
    [paper, setPaper] = useState(papers[0]);
  const [styles, setStyles] = useState<Record<string, Style>>({});
  const family = isShape(tool) ? "shape" : tool;
  const style = styles[family] || {};
  function format(change: Style) {
    setStyles((prev) => ({
      ...prev,
      [family]: { ...prev[family], ...change },
    }));
  }
  const drag = useRef<Drag | null>(null),
    preview = useRef<Item[]>([]),
    box = useRef<Item | null>(null);
  const touches = useRef(new Map<number, Point>()),
    pinch = useRef<{ distance: number; anchor: Point; scale: number } | null>(
      null,
    );
  const svg = useRef<SVGSVGElement>(null),
    clip = useRef<Item[]>([]);
  const current = drag.current;
  const { x, y, scale } = b.view;
  const active = space ? "hand" : tool;
  const all = new Map(b.items);
  for (const peer of b.peers) {
    for (const o of [peer.preview, ...(peer.extra || [])]) {
      if (o && !b.pending.has(o.id)) all.set(o.id, o);
    }
  }
  for (const o of preview.current) all.set(o.id, o);
  for (const k of current?.erased || []) all.delete(k);
  const objects = [...all.values()]
    .filter((i) => !["message", "timer", "title", "reaction"].includes(i.kind))
    .sort(stack);
  const selected = objects.filter((o) => sel.includes(o.id));
  const movable =
    selected.length === 1 && selected[0].from
      ? [freeArrow(selected[0], all)]
      : selected.filter((o) => !o.from);
  const screen = editing ? b.screen(editing) : null;
  function clear() {
    select([]);
  }
  function pick(t: Tool, options = false) {
    clear();
    setTool(t);
    show(
      options && (isShape(t) || ["pen", "note", "text", "arrow"].includes(t))
        ? "style"
        : "",
    );
    b.me.laser = false;
    b.touch();
  }
  function toggle() {
    setPresent(!present);
    pick(present ? "select" : "laser");
  }
  function paint(c: string) {
    if (tool === "note") setPaper(c);
    else setColor(c);
  }
  function zoom(amount: number, cx = innerWidth / 2, cy = innerHeight / 2) {
    const p = b.world(cx, cy);
    const v = b.view;
    b.follow = "";
    v.scale = clamp(v.scale * amount);
    const q = b.world(cx, cy);
    v.x += p.x - q.x;
    v.y += p.y - q.y;
    b.touch();
    b.update();
  }
  function duplicate(source = selected) {
    const ids = new Map(source.map((o) => [o.id, uid()]));
    const top = Math.max(Date.now(), ...objects.map((i) => i.z + 1));
    const copies = source
      .map((o) =>
        o.from && (!ids.has(o.from) || !ids.has(o.to || ""))
          ? freeArrow(o, b.items)
          : o,
      )
      .map((o, index) => ({
        ...o,
        id: ids.get(o.id)!,
        x: o.x + 25,
        y: o.y + 25,
        z: top + index,
        from: o.from ? ids.get(o.from) || o.from : undefined,
        to: o.to ? ids.get(o.to) || o.to : undefined,
      }));
    b.apply(copies.map((o) => [o.id, o]));
    setTool("select");
    select(copies.map((o) => o.id));
  }
  function finishText(text: string) {
    if (!editing) return;
    const value = text.trim(),
      prev = b.items.get(editing.id);
    if (!prev || prev.text === editing.text) {
      if (value || editing.kind !== "text") {
        if (!prev || prev.text !== value)
          b.save(fitText({ ...(prev || editing), text: value }));
        select([editing.id]);
      } else if (prev) b.remove([prev.id]);
    } else b.toast("Text changed remotely. Your version is a new note.");
    if (prev && prev.text !== editing.text && value)
      b.save({
        ...editing,
        x: editing.x + 40,
        y: editing.y + 40,
        id: uid(),
        text: value,
      });
    edit(null);
    setTool("select");
  }
  useEffect(() => {
    function wheel(e: WheelEvent) {
      e.preventDefault();
      if (editing) return;
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.deltaMode ||
        (Math.abs(e.deltaY) >= 80 && !e.deltaX)
      ) {
        zoom(
          Math.exp(
            -Math.sign(e.deltaY) *
              Math.min(0.21, Math.abs(e.deltaY) * (e.ctrlKey ? 0.009 : 0.0025)),
          ),
          e.clientX,
          e.clientY,
        );
      } else {
        b.follow = "";
        b.view.x += e.deltaX / b.view.scale;
        b.view.y += e.deltaY / b.view.scale;
        b.touch();
        b.update();
      }
    }
    const node = svg.current!;
    node.addEventListener("wheel", wheel, { passive: false });
    function down(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLInputElement
      ) {
        if (e.key === "Escape") {
          edit(null);
          show("");
        }
        return;
      }
      const k = e.key.toLowerCase(),
        cmd = e.ctrlKey || e.metaKey;
      if (k === "escape") {
        reset();
        if (present) toggle();
        else pick("select");
        return;
      }
      if (k === " ") {
        e.preventDefault();
        hold(true);
        return;
      }
      if (
        selected.length &&
        (e.code === "BracketLeft" || e.code === "BracketRight")
      ) {
        e.preventDefault();
        arrange(
          b,
          selected,
          e.code === "BracketRight"
            ? e.shiftKey
              ? "front"
              : "forward"
            : e.shiftKey
              ? "back"
              : "backward",
        );
        return;
      }
      if (!cmd && k.startsWith("arrow") && movable.length) {
        e.preventDefault();
        const n = e.shiftKey ? 10 : 1;
        b.apply(
          movable.map((o) => [
            o.id,
            {
              ...o,
              x: o.x + (k === "arrowright" ? n : k === "arrowleft" ? -n : 0),
              y: o.y + (k === "arrowdown" ? n : k === "arrowup" ? -n : 0),
            },
          ]),
        );
        return;
      }
      if (cmd) {
        if (k === "z") {
          e.preventDefault();
          b.undo(e.shiftKey);
        }
        if (k === "y") {
          e.preventDefault();
          b.undo(true);
        }
        if (k === "a") {
          e.preventDefault();
          show("");
          setTool("select");
          select(objects.map((o) => o.id));
        }
        if (k === "d") {
          e.preventDefault();
          duplicate();
        }
        if (k === "c") {
          clip.current = selected;
        }
        if (k === "v" && clip.current.length) {
          e.preventDefault();
          duplicate(clip.current);
        }
        return;
      }
      if (k === "f") {
        toggle();
        return;
      }
      if (k === "1") {
        b.follow = "";
        b.fit();
        b.touch();
        b.update();
      }
      if (k === "0") zoom(1 / scale);
      if (k === "+" || k === "=") zoom(1.2);
      if (k === "-") zoom(1 / 1.2);
      if (present) return;
      if (k === "?") show("shortcuts");
      if (k === "delete" || k === "backspace") {
        e.preventDefault();
        b.remove(sel);
        clear();
      }
      if (k === "enter" && selected.length === 1 && canEdit(selected[0])) {
        e.preventDefault();
        edit(selected[0]);
      }
      const option = tools.find((t) => t[2].toLowerCase() === k);
      if (option) pick(option[0]);
    }
    const up = (e: KeyboardEvent) => {
      if (e.key === " ") hold(false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      node.removeEventListener("wheel", wheel);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  });
  function reset() {
    drag.current = null;
    preview.current = [];
    box.current = null;
    b.me.preview = null;
    b.me.extra = undefined;
    b.me.laser = false;
    b.touch();
    b.update();
  }
  function start(e: PE<SVGSVGElement>) {
    if (e.button === 2) return;
    if (document.activeElement instanceof HTMLButtonElement)
      document.activeElement.blur();
    if (editing) {
      return;
    }
    const was = menu;
    show("");
    if (was && !["style", "layers", "format"].includes(was)) return;
    const p = b.world(e.clientX, e.clientY);
    b.me.cursor = p;
    b.follow = "";
    e.currentTarget.setPointerCapture(e.pointerId);
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.current.size === 2) {
      reset();
      const [a, c] = [...touches.current.values()];
      pinch.current = {
        distance: Math.max(1, Math.hypot(a.x - c.x, a.y - c.y)),
        scale,
        anchor: b.world((a.x + c.x) / 2, (a.y + c.y) / 2),
      };
      return;
    }
    const id = hit(e.target),
      obj = all.get(id);
    const d: Drag = {
      start: p,
      type: e.button === 1 ? "hand" : active,
      items: [],
      path: [p],
    };
    drag.current = d;
    if (d.type === "select") {
      const grip = (e.target as Element)
        .closest("[data-grip]")
        ?.getAttribute("data-grip");
      if (grip && movable.length) {
        d.grip = grip;
        d.type =
          grip === "rotate"
            ? "rotate"
            : grip.startsWith("end")
              ? "endpoint"
              : "resize";
        d.items = movable;
      } else if (obj) {
        const ids = e.shiftKey
          ? sel.includes(id)
            ? sel.filter((i) => i !== id)
            : [...sel, id]
          : sel.includes(id)
            ? sel
            : [id];
        select(ids);
        d.type = "move";
        d.items =
          ids.length === 1 && obj.from
            ? [freeArrow(obj, all)]
            : objects.filter((i) => ids.includes(i.id) && !i.from);
      } else {
        clear();
        d.type = "box";
      }
    } else if (d.type === "eraser") {
      d.erased = new Set(obj ? [id] : []);
    } else if (d.type === "note" || d.type === "text") {
      const w = d.type === "note" ? 192 : 240,
        h = d.type === "note" ? 180 : 72;
      const o = {
        ...make(d.type, p.x - w / 2, p.y - h / 2),
        color: d.type === "note" ? paper : color,
        ...style,
        w,
        h,
      };
      e.preventDefault();
      d.items = [o];
    } else if (d.type === "laser") {
      b.me.laser = true;
    } else if (d.type !== "hand") {
      const o = {
        ...make(d.type as Item["kind"], p.x, p.y),
        color,
        ...style,
        stroke: style.stroke ?? (d.type === "pen" ? 4 : 3),
      };
      d.items = [o];
      if (d.type === "pen")
        o.path = [
          { x: 0, y: 0 },
          { x: 0.01, y: 0.01 },
        ];
      preview.current = [o];
    }
    b.touch();
    b.update();
  }
  function move(e: PE<SVGSVGElement>) {
    if (touches.current.has(e.pointerId))
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && touches.current.size === 2) {
      const [a, c] = [...touches.current.values()],
        pin = pinch.current;
      b.view.scale = clamp(
        (pin.scale * Math.hypot(a.x - c.x, a.y - c.y)) / pin.distance,
      );
      const q = b.world((a.x + c.x) / 2, (a.y + c.y) / 2);
      b.view.x += pin.anchor.x - q.x;
      b.view.y += pin.anchor.y - q.y;
      b.touch();
      b.update();
      return;
    }
    let p = b.world(e.clientX, e.clientY);
    b.me.cursor = p;
    b.touch();
    const d = drag.current;
    if (!d) return;
    const dx = p.x - d.start.x,
      dy = p.y - d.start.y;
    const o = d.items[0];
    if (!d.moved && Math.hypot(dx, dy) * scale < 2) return;
    d.moved = true;
    if (e.shiftKey && d.type === "arrow") {
      const ang =
          (Math.round((Math.atan2(dy, dx) * 4) / Math.PI) * Math.PI) / 4,
        len = Math.hypot(dx, dy);
      p = {
        x: d.start.x + Math.cos(ang) * len,
        y: d.start.y + Math.sin(ang) * len,
      };
    }
    if (d.type === "hand") {
      b.view.x -= dx;
      b.view.y -= dy;
    }
    if (d.type === "eraser") {
      const id = hit(document.elementFromPoint(e.clientX, e.clientY));
      if (id) d.erased?.add(id);
    }
    if (d.type === "move")
      preview.current = d.items.map((i) => ({
        ...i,
        x: i.x + dx,
        y: i.y + dy,
      }));
    if (d.type === "resize")
      preview.current = resize(d.items, d.start, p, d.grip!, e.shiftKey);
    if (d.type === "rotate") {
      const center = mid(frame(d.items));
      const angle =
        ((Math.atan2(p.y - center.y, p.x - center.x) -
          Math.atan2(d.start.y - center.y, d.start.x - center.x)) *
          180) /
        Math.PI;
      preview.current = turn(
        d.items,
        e.shiftKey ? Math.round(angle / 15) * 15 : angle,
      );
    }
    if (d.type === "endpoint")
      preview.current = [updateEnd(o, Number(d.grip!.slice(-1)), p)];
    if (d.type === "pen" || d.type === "arrow") {
      if (d.type === "pen") {
        const last = d.path.at(-1)!;
        if (Math.hypot(last.x - p.x, last.y - p.y) < 1 / scale) return;
        d.path.push(p);
        if (d.path.length > 3900) d.path = d.path.filter((_, i) => i % 2 === 0);
      } else d.path = [d.start, p];
      const x = Math.min(...d.path.map((v) => v.x)),
        y = Math.min(...d.path.map((v) => v.y));
      preview.current = [
        {
          ...o,
          x,
          y,
          w: Math.max(...d.path.map((v) => v.x)) - x,
          h: Math.max(...d.path.map((v) => v.y)) - y,
          path: d.path.map((v) => ({ x: v.x - x, y: v.y - y })),
        },
      ];
    }
    if (isShape(d.type) || d.type === "box") {
      const obj = {
        ...(o || make("rect", 0, 0, "box")),
        x: Math.min(p.x, d.start.x),
        y: Math.min(p.y, d.start.y),
        w: Math.abs(dx),
        h: Math.abs(dy),
      };
      if (isShape(d.type) && e.shiftKey) {
        const side = Math.max(obj.w, obj.h);
        obj.w = obj.h = side;
        obj.x = d.start.x + (dx < 0 ? -side : 0);
        obj.y = d.start.y + (dy < 0 ? -side : 0);
      }
      if (d.type === "box") box.current = obj;
      else preview.current = [obj];
    }
    b.me.preview = preview.current[0] || null;
    b.me.extra =
      preview.current.length > 1
        ? preview.current
            .slice(1, 20)
            .filter((o) => !o.path || o.path.length < 500)
        : undefined;
    b.update();
  }
  function end(e: PE<SVGSVGElement>) {
    touches.current.delete(e.pointerId);
    pinch.current = null;
    const d = drag.current;
    if (!d) return;
    // Mount the editor after pointer release so the browser cannot shift focus back to the SVG.
    if (d.type === "note" || d.type === "text") {
      const item = d.items[0];
      if (d.moved && d.type === "text") {
        const stop = b.world(e.clientX, e.clientY);
        if (Math.abs(stop.x - d.start.x) > 55) {
          item.x = Math.min(stop.x, d.start.x);
          item.y = Math.min(stop.y, d.start.y);
          item.w = Math.abs(stop.x - d.start.x);
          item.h = Math.max(54, Math.abs(stop.y - d.start.y));
        }
      }
      reset();
      setTool("select");
      edit(item);
      return;
    }
    const r = box.current;
    if (r)
      select(
        objects
          .filter((o) => {
            const v = extent(o);
            return (
              !o.from &&
              v.x < r.x + r.w &&
              v.x + v.w > r.x &&
              v.y < r.y + r.h &&
              v.y + v.h > r.y
            );
          })
          .map((o) => o.id),
      );
    if (d.erased) b.remove([...d.erased]);
    if (!d.moved && (isShape(d.type) || d.type === "arrow")) {
      const arrow = d.type === "arrow";
      preview.current = [
        {
          ...d.items[0],
          x: d.start.x - 75,
          y: d.start.y - (arrow ? 0 : 50),
          w: 150,
          h: arrow ? 0 : 100,
          path: arrow
            ? [
                { x: 0, y: 0 },
                { x: 150, y: 0 },
              ]
            : undefined,
        },
      ];
    }
    if (preview.current.length) {
      const transform = ["move", "resize", "rotate", "endpoint"].includes(
        d.type,
      );
      const commit = preview.current
        .filter((i) => !transform || b.items.has(i.id))
        .map((i) => {
          if (!transform) return i;
          const saved = b.items.get(i.id)!;
          const latest =
            saved.from && !i.from ? freeArrow(saved, b.items) : saved;
          const position = { x: i.x, y: i.y };
          if (d.type === "move") return { ...latest, ...position };
          if (d.type === "rotate")
            return { ...latest, ...position, rot: i.rot };
          return fitText({
            ...latest,
            ...position,
            w: i.w,
            h: i.h,
            rot: i.rot,
            path: i.path,
            fontSize: i.fontSize,
          });
        });
      b.apply(commit.map((i) => [i.id, i]));
      if (d.type !== "pen" && !transform) {
        select(commit.map((i) => i.id));
        setTool("select");
      }
    }
    reset();
  }
  const editorW = Math.min(
      innerWidth - 24,
      Math.max(180, (editing?.w || 0) * scale),
    ),
    editorH = Math.min(
      innerHeight - 30,
      Math.max(95, (editing?.h || 0) * scale),
    );
  const c = box.current;
  return (
    <main>
      <svg
        id="board"
        ref={svg}
        className={active + (current ? " dragging" : "")}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={() => {
          touches.current.clear();
          pinch.current = null;
          reset();
        }}
        onPointerLeave={() => {
          b.me.cursor = null;
          b.touch();
        }}
        onDoubleClick={(e) => {
          if (tool !== "select") return;
          const o = all.get(
            hit(document.elementFromPoint(e.clientX, e.clientY)),
          );
          if (o && canEdit(o)) {
            clear();
            edit(o);
          }
        }}
      >
        <Defs />
        <g
          id="scene"
          transform={
            "translate(" +
            innerWidth / 2 +
            " " +
            innerHeight / 2 +
            ") scale(" +
            scale +
            ") translate(" +
            -x +
            " " +
            -y +
            ")"
          }
        >
          <rect
            data-ui=""
            x={x - innerWidth / scale}
            y={y - innerHeight / scale}
            width={(innerWidth * 2) / scale}
            height={(innerHeight * 2) / scale}
            fill="url(#dots)"
          />
          {objects.map((o) => (
            <Artwork
              key={o.id}
              o={o}
              a={all.get(o.from || "")}
              b={all.get(o.to || "")}
              edit={editing?.id === o.id}
              fonts={fonts}
            />
          ))}
          {!editing && <Handles items={movable} scale={scale} />}
          {c && (
            <rect
              data-ui=""
              x={c.x}
              y={c.y}
              width={c.w}
              height={c.h}
              fill="#ff61211a"
              stroke="#ff6227"
            />
          )}
        </g>
      </svg>
      {[...b.peers, ...(b.me.laser ? [b.me] : [])].map(
        (p) =>
          p.cursor && (
            <div
              key={p.id}
              className={p.laser ? "pointer beam" : "pointer"}
              style={{
                left: b.screen(p.cursor).x,
                top: b.screen(p.cursor).y,
                color: p.color,
              }}
            >
              {!p.laser && (
                <>
                  <svg width="23" height="25" viewBox="0 0 23 25">
                    <path
                      d="M2 2L21 15L12 16L7 23Z"
                      fill="currentColor"
                      stroke="white"
                      strokeWidth="1.5"
                    />
                  </svg>
                  <span style={{ background: p.color }}>{p.name}</span>
                </>
              )}
            </div>
          ),
      )}
      {editing && screen && (
        <textarea
          key={editing.id}
          className="editor"
          maxLength={1500}
          aria-label="Edit board text"
          autoFocus
          placeholder="Type here…"
          defaultValue={editing.text}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              e.currentTarget.blur();
            }
            if (e.key === "Escape") {
              e.stopPropagation();
              edit(null);
            }
          }}
          onBlur={(e) => finishText(e.target.value)}
          style={{
            left: Math.min(
              innerWidth - editorW / 2 - 8,
              Math.max(editorW / 2 + 8, screen.x + (editing.w * scale) / 2),
            ),
            top: Math.min(
              innerHeight - editorH / 2 - 8,
              Math.max(editorH / 2 + 8, screen.y + (editing.h * scale) / 2),
            ),
            width: editorW,
            height: editorH,
            background: editing.kind === "note" ? editing.color : "white",
            fontFamily: font(editing),
            fontWeight: editing.bold ? 700 : 400,
            fontStyle: editing.italic ? "italic" : "normal",
            textAlign: editing.align || "center",
            fontSize: Math.max(
              16,
              Math.min(42, (editing.fontSize ?? 22) * scale),
            ),
          }}
        />
      )}
      <Controls
        {...{
          b,
          tool,
          menu,
          pick,
          show,
          color,
          paper,
          style,
          format,
          select,
          paint,

          zoom,
          clear,
          duplicate,
          edit,
          present,
          toggle,
        }}
        selected={editing || current ? [] : selected}
      />
    </main>
  );
}
