import { displayID } from "./storage";
import { useState, useEffect, type ReactNode } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Bold,
  Italic,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Layers,
  RotateCw,
  SlidersHorizontal,
  ChevronUp,
  ChevronsUp,
  ChevronsDown,
  Copy,
  Download,
  Eraser,
  LogOut,
  Hand,
  Keyboard,
  MessageCircle,
  MousePointer2,
  Pencil,
  PencilLine,
  Plus,
  Presentation,
  Radio,
  Redo2,
  Send,
  Shapes,
  StickyNote,
  Timer,
  Trash2,
  Type,
  Undo2,
  UserRoundPlus,
  X,
  CloudCheck,
  CloudOff,
  LoaderCircle,
  Scan,
  Minus,
  Minimize,
  UsersRound,
  CircleHelp,
} from "lucide-react";
import { Board, Tool, Item, inks, papers, make } from "./board";

export const tools = [
  ["select", "Select", "V", MousePointer2],
  ["hand", "Pan", "H", Hand],
  ["pen", "Draw", "P", Pencil],
  ["eraser", "Eraser", "E", Eraser],
  ["note", "Sticky note", "N", StickyNote],
  ["text", "Text", "T", Type],
  ["rect", "Shapes", "R", Shapes],
  ["arrow", "Arrow", "A", ArrowUpRight],
  ["laser", "Laser pointer", "L", Radio],
] as const;
import {
  shapes,
  names,
  isShape,
  shapePath,
  faces,
  alignments,
  fills,
  routes,
  pens,
  heads,
  type Style,
} from "./options";
import { turn, arrange } from "./geometry";
import { fitText, freeArrow } from "./art";
export type UI = {
  b: Board;
  tool: Tool;
  menu: string;
  pick: (t: Tool, options?: boolean) => void;
  show: (s: string) => void;
  color: string;
  paper: string;
  style: Style;
  format: (st: Style) => void;
  select: (ids: string[]) => void;
  paint: (c: string) => void;

  zoom: (s: number) => void;
  selected: Item[];
  clear: () => void;
  duplicate: () => void;
  edit: (o: Item) => void;
  present: boolean;
  toggle: () => void;
};
export function Btn({
  title,
  children,
  click,
  on,
  cls = "",
  disabled = false,
}: {
  title: string;
  children: ReactNode;
  click?: () => void;
  on?: boolean;
  cls?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      className={cls + (on ? " on" : "")}
      onClick={() => click?.()}
    >
      {children}
    </button>
  );
}
function Avatar({ name, color }: { name: string; color: string }) {
  return (
    <span
      className="avatar"
      style={{ background: color + "23", color }}
      title={name}
    >
      {name.startsWith("Guest ")
        ? name.slice(-2)
        : name
            .trim()
            .split(/\s+/)
            .map((n) => n[0])
            .slice(0, 2)
            .join("")
            .toUpperCase()}
    </span>
  );
}
function Swatches({
  note,
  value,
  change,
}: {
  note: boolean;
  value: string;
  change: (c: string) => void;
}) {
  return (
    <div className="row swatches">
      {(note ? papers : inks).map((c, i) => (
        <button
          title={
            (note
              ? ["Yellow", "Lilac", "Pink", "Mint", "Peach", "Blue"]
              : ["Black", "Orange", "Blue", "Purple", "Green", "Pink"])[i]
          }
          className={value === c ? "chosen" : ""}
          style={{ background: c }}
          key={c}
          onClick={() => change(c)}
        >
          {value === c && (
            <Check
              size={14}
              strokeWidth={3}
              color={note ? "#383037" : "#fff"}
            />
          )}
        </button>
      ))}
    </div>
  );
}
function Properties({ props, object }: { props: UI; object?: Item }) {
  const kind = object?.kind || props.tool,
    st = object || props.style;
  const set = (value: Style) =>
    object
      ? props.b.save(fitText({ ...object, ...value }))
      : props.format(value);
  const pen = kind === "pen",
    arrow = kind === "arrow",
    note = kind === "note",
    shape = isShape(kind);
  const title = pen
    ? "Freehand"
    : arrow
      ? "Lines & arrows"
      : shape
        ? "Shapes"
        : note
          ? "Sticky note"
          : "Text";
  const size = st.fontSize ?? (note ? 25 : kind === "focus" ? 46 : 22);
  const weight = st.stroke ?? object?.size ?? (pen ? 4 : 3);
  const heading = object
    ? "Format " +
      (shape
        ? names[kind].toLowerCase()
        : arrow
          ? "arrow"
          : pen
            ? "stroke"
            : note
              ? "note"
              : "text")
    : title;
  return (
    <div
      className="floating palette options"
      role="dialog"
      aria-label={heading}
    >
      <div className="heading">
        <strong>{heading}</strong>
        <Btn title="Close options" click={() => props.show("")}>
          <X />
        </Btn>
      </div>
      {shape && (
        <div className="shapeGrid">
          {shapes.map((id) => (
            <Btn
              key={id}
              on={id === kind}
              title={names[id]}
              click={() =>
                object
                  ? props.b.save({ ...object, kind: id })
                  : props.pick(id, true)
              }
            >
              <svg viewBox="-2 -2 28 28">
                <path
                  d={shapePath(id, 24, 24)}
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </Btn>
          ))}
        </div>
      )}
      {pen && (
        <div className="choices">
          {pens.map((v, i) => (
            <Btn
              key={v}
              on={(st.brush ?? "smooth") === v}
              title={["Smooth pen", "Raw pen", "Highlighter"][i]}
              click={() =>
                set({
                  brush: v,
                  stroke:
                    v === "marker" ? 16 : st.brush === "marker" ? 4 : weight,
                })
              }
            >
              {["Smooth", "Raw", "Marker"][i]}
            </Btn>
          ))}
        </div>
      )}
      {arrow && (
        <>
          {object?.from && (
            <button
              className="full"
              onClick={() => {
                props.b.save(freeArrow(object, props.b.items));
                props.show("");
              }}
            >
              Detach from notes
            </button>
          )}
          {!object?.from && (
            <div className="choices">
              {routes.map((v, i) => (
                <Btn
                  key={v}
                  on={(st.route ?? "straight") === v}
                  title={["Straight", "Curved", "Elbow"][i]}
                  click={() => set({ route: v })}
                >
                  {["Straight", "Curved", "Elbow"][i]}
                </Btn>
              ))}
            </div>
          )}
          <div className="choices">
            {heads.map((v, i) => (
              <Btn
                key={v}
                on={(st.head ?? "end") === v}
                title={["Line", "Single arrow", "Double arrow"][i]}
                click={() => set({ head: v })}
              >
                <svg viewBox="0 0 42 22" style={{ width: 41 }}>
                  <path
                    d={
                      "M3 11H39" +
                      (i ? "M31 4L39 11L31 18" : "") +
                      (i === 2 ? "M11 4L3 11L11 18" : "")
                    }
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Btn>
            ))}
          </div>
        </>
      )}
      {shape && (
        <div className="choices">
          {fills.map((v, i) => (
            <Btn
              key={v}
              title={["Outline", "Tint", "Solid"][i]}
              on={(st.fill ?? "tint") === v}
              click={() => set({ fill: v })}
            >
              {["Outline", "Tint", "Solid"][i]}
            </Btn>
          ))}
        </div>
      )}
      <div className="rule" />
      <Swatches
        note={note}
        value={object?.color ?? (note ? props.paper : props.color)}
        change={(color) =>
          object ? props.b.save({ ...object, color }) : props.paint(color)
        }
      />
      {(shape || arrow || pen) && (
        <div className="choices strokes">
          {(st.brush === "marker"
            ? [8, 12, 16, 24]
            : pen
              ? [2, 4, 7, 12]
              : [1, 3, 5, 8]
          ).map((n) => (
            <Btn
              key={n}
              title={n + " px"}
              on={weight === n}
              click={() => set({ stroke: n })}
            >
              <i style={{ width: n, height: n }} />
            </Btn>
          ))}
          <Btn
            title="Dashed stroke"
            on={!!st.dashed}
            click={() => set({ dashed: !st.dashed })}
          >
            <svg viewBox="0 0 22 22">
              <path
                stroke="currentColor"
                strokeWidth="2.5"
                d="M1 11H21"
                strokeDasharray="5 3"
              />
            </svg>
          </Btn>
        </div>
      )}
      {!pen && !arrow && (!shape || object) && (
        <>
          <div className="rule" />
          <div className="choices">
            {faces.map((v, i) => (
              <Btn
                key={v}
                on={
                  (st.font ??
                    (note ? "Notes" : kind === "focus" ? "Heading" : "UI")) ===
                  v
                }
                title={["Inter", "Kalam", "Caveat"][i]}
                click={() => set({ font: v })}
              >
                <span style={{ fontFamily: v, fontSize: [14, 16, 20][i] }}>
                  {["Inter", "Kalam", "Caveat"][i]}
                </span>
              </Btn>
            ))}
          </div>
          <div className="choices typeSize">
            <Btn
              title="Smaller text"
              click={() => set({ fontSize: Math.max(6, Math.round(size) - 2) })}
            >
              <Minus />
            </Btn>
            <span>{Math.round(size)} px</span>
            <Btn
              title="Larger text"
              click={() =>
                set({ fontSize: Math.min(512, Math.round(size) + 2) })
              }
            >
              <Plus />
            </Btn>
            <Btn
              title="Bold"
              on={st.bold}
              click={() => set({ bold: !st.bold })}
            >
              <Bold />
            </Btn>
            <Btn
              title="Italic"
              on={st.italic}
              click={() => set({ italic: !st.italic })}
            >
              <Italic />
            </Btn>
          </div>
          <div className="choices">
            {alignments.map((v, i) => {
              const Icon = [AlignLeft, AlignCenter, AlignRight][i];
              return (
                <Btn
                  title={"Align " + v}
                  key={v}
                  on={(st.align ?? "center") === v}
                  click={() => set({ align: v })}
                >
                  <Icon />
                </Btn>
              );
            })}
          </div>
          {object && (
            <button
              className="full"
              onClick={() => {
                props.show("");
                props.edit(object);
              }}
            >
              <PencilLine />
              Edit text
            </button>
          )}
        </>
      )}
    </div>
  );
}
function LayerPanel({ props }: { props: UI }) {
  const { b, selected, show, select } = props;
  const selectedIds = new Set(selected.map((i) => i.id));
  return (
    <section
      className="panel floating layers"
      role="dialog"
      aria-label="Layers"
    >
      <div className="heading">
        <strong>Layers</strong>
        <Btn title="Close layers" click={() => show("")}>
          <X />
        </Btn>
      </div>
      <div className="orderGrid">
        {(
          [
            ["front", "Bring to front", ChevronsUp],
            ["forward", "Bring forward", ChevronUp],
            ["backward", "Send backward", ChevronDown],
            ["back", "Send to back", ChevronsDown],
          ] as const
        ).map(([direction, name, Icon]) => (
          <Btn
            key={direction}
            title={name}
            disabled={!selected.length}
            click={() => arrange(b, selected, direction)}
          >
            <Icon />
            {name}
          </Btn>
        ))}
      </div>
      <div className="layerList">
        {b.objects
          .slice()
          .reverse()
          .map((i) => {
            const label =
              i.text ||
              (isShape(i.kind)
                ? names[i.kind]
                : i.kind === "pen"
                  ? i.brush === "marker"
                    ? "Highlighter"
                    : "Freehand"
                  : i.kind === "arrow"
                    ? i.head === "none"
                      ? "Line"
                      : "Arrow"
                    : i.kind === "note"
                      ? "Sticky note"
                      : "Text");
            return (
              <button
                key={i.id}
                className={selectedIds.has(i.id) ? "on" : ""}
                title={label}
                onClick={(e) => {
                  const multi = e.shiftKey || e.ctrlKey || e.metaKey;
                  const ids = multi ? new Set(selectedIds) : new Set<string>();
                  if (ids.has(i.id)) ids.delete(i.id);
                  else ids.add(i.id);
                  select([...ids]);
                }}
              >
                <i style={{ background: i.color }} />
                <span>{label}</span>
                {selectedIds.has(i.id) && <Check />}
              </button>
            );
          })}
        {!b.objects.length && <p>Draw or add an object to see its layer.</p>}
      </div>
    </section>
  );
}

const fmt = (seconds: number) =>
  String(Math.floor(seconds / 60)).padStart(2, "0") +
  ":" +
  String(seconds % 60).padStart(2, "0");
export function Controls(props: UI) {
  const {
    b,
    tool,
    menu,
    pick,
    show,
    selected,

    zoom,
    present,
    toggle,
  } = props;
  const [routes, setRoutes] = useState<string[]>([]);
  useEffect(() => {
    if (menu !== "people" || !b.session.routes) return;
    let active = true;
    const refresh = () =>
      b.session.routes?.().then((next) => {
        if (active) setRoutes(next);
      });
    refresh();
    const timer = window.setInterval(refresh, 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [b, menu, b.totalPeers]);
  const [time, setTime] = useState(Date.now());
  const [minutes, setMinutes] = useState(5);
  const [lastRead, read] = useState(Date.now());
  const timer = b.items.get("timer");
  const left = timer?.until
    ? Math.max(0, Math.ceil((timer.until - time) / 1000))
    : timer?.size || 0;
  const messages = [...b.items.values()]
    .filter((o) => o.kind === "message")
    .sort((a, b) => a.z - b.z);
  const last = messages.at(-1);
  useEffect(() => {
    if (!timer?.until) return;
    const tick = window.setInterval(() => setTime(Date.now()), 300);
    return () => clearInterval(tick);
  }, [timer?.until]);
  useEffect(() => {
    if (menu === "chat") {
      read(last?.z ?? Date.now());
      const log = document.querySelector(".log");
      if (log) log.scrollTop = log.scrollHeight;
    }
  }, [last?.z, menu]);
  useEffect(() => {
    if (!b.ready) return;
    document.title = b.title + " • Relay";
  }, [b, b.title, b.ready]);
  function clock(seconds?: number, pause = false) {
    setTime(Date.now());
    if (seconds)
      b.save(
        {
          ...make("timer", 0, 0, "timer"),
          until: pause ? 0 : Date.now() + seconds * 1000,
          size: seconds,
        },
        false,
      );
    else b.apply([["timer", null]], false);
  }
  const panel = (id: string, label: string, contents: ReactNode) =>
    menu === id ? (
      <section
        className={"panel floating " + id}
        role="dialog"
        aria-label={label}
      >
        <div className="heading">
          <strong>{label}</strong>
          <Btn title="Close" click={() => show("")}>
            <X size={18} />
          </Btn>
        </div>
        {contents}
      </section>
    ) : null;
  const one = selected.length === 1 ? selected[0] : null;
  const transformItems = one?.from
    ? [freeArrow(one, b.items)]
    : selected.filter((i) => !i.from);
  const s = b.view.scale;
  const menuOpen = (s: string) => () => show(menu === s ? "" : s);
  const save = b.session.save;
  const status = !b.online
    ? "Reconnecting to host…"
    : !b.session.available
      ? "Meeting service unavailable"
      : save?.failed
        ? "Autosave failed. Download a backup."
        : b.pending.size || save?.pending
          ? "Saving changes…"
          : save
            ? "Saved on this device"
            : "Synced with host";
  const warning = !b.online || !b.session.available || save?.failed;
  async function leave() {
    if (b.pending.size && b.online) {
      b.toast("Wait for edits to sync first");
      return;
    }
    if (b.session.role === "host" && !confirm("End this meeting for everyone?"))
      return;
    if (
      b.pending.size &&
      !confirm("Leave without sending your unsynced edits?")
    )
      return;
    if (save?.pending) await save.flush();
    if (
      save?.failed &&
      !confirm("Autosave failed. Leave without downloading a backup?")
    )
      return;
    b.close();
    location.reload();
  }
  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      b.toast(label + " copied");
    } catch {
      window.prompt("Copy " + label.toLowerCase(), value);
    }
  }
  async function backup() {
    if (b.pending.size) {
      b.toast("Wait for your edits to sync first");
      return;
    }
    try {
      await save?.download();
      show("");
    } catch {
      b.toast("Couldn’t create the backup. Try again.");
    }
  }
  const exportBoard = async () => {
    if (!b.objects.some((o) => !o.from)) {
      b.toast("Add something to export first");
      return;
    }
    show("");
    const { download } = await import("./art");
    try {
      await download(document.querySelector("#board")!, b.objects, b.title);
    } catch {
      b.toast("Couldn’t export the board. Try again.");
    }
  };
  return (
    <>
      {!present && (
        <>
          <div className="topLeft row">
            <div className="floating row brandbar">
              <button
                className="brand"
                onClick={menuOpen("boardMenu")}
                title="Boards"
              >
                <img src="/favicon.svg" alt="" />
                Relay
              </button>
              <span className="divider" />
              <button className="boardName" onClick={menuOpen("boardMenu")}>
                <span>{b.title}</span>
                <ChevronDown size={16} />
              </button>
              <Btn
                title={status}
                cls={"status " + (warning ? "warn" : "")}
                click={() => b.toast(status)}
              >
                {warning ? (
                  <CloudOff />
                ) : !b.ready || b.pending.size || save?.pending ? (
                  <LoaderCircle className="spin" />
                ) : (
                  <CloudCheck />
                )}
              </Btn>
            </div>
          </div>
          <div className="topRight row floating">
            <Btn title="Presentation mode (F)" click={toggle}>
              <Presentation />
            </Btn>
            <Btn
              title="Meeting timer"
              click={menuOpen("clock")}
              on={menu === "clock"}
              cls={timer ? "running" : ""}
            >
              <Timer />
              {timer && fmt(left)}
            </Btn>
            <Btn
              title="Board chat"
              click={menuOpen("chat")}
              on={menu === "chat"}
            >
              <MessageCircle />
              {last && last.z > lastRead && <i className="unread" />}
            </Btn>
            <span className="divider" />
            <button
              className="avatars"
              aria-label="Participants"
              title="Participants"
              onClick={menuOpen("people")}
            >
              {b.peers.slice(0, 2).map((p) => (
                <Avatar key={p.id} {...p} />
              ))}
              <Avatar {...b.me} />
              {b.peers.length > 2 && <span>+{b.totalPeers - 2}</span>}
              <i className={b.online ? "dot" : "dot off"} />
            </button>
            <button className="primary share" onClick={menuOpen("invite")}>
              <UserRoundPlus size={18} />
              Share
            </button>
          </div>
          <nav className="floating tools" aria-label="Drawing tools">
            {tools.map(([id, label, key, Icon]) => (
              <div key={id}>
                {(id === "pen" || id === "laser") && <div className="line" />}
                <Btn
                  title={label + " (" + key + ")"}
                  click={() =>
                    pick(id === "rect" && isShape(tool) ? tool : id, true)
                  }
                  on={tool === id || (id === "rect" && isShape(tool))}
                >
                  <Icon fill={id === "select" ? "currentColor" : "none"} />
                  {["pen", "rect", "note", "text", "arrow"].includes(id) && (
                    <i className="corner" />
                  )}
                </Btn>
              </div>
            ))}
          </nav>
          {menu === "style" && <Properties props={props} />}
          {menu === "format" && one && (
            <Properties props={props} object={one} />
          )}
          {menu === "layers" && <LayerPanel props={props} />}
          <div className="bottomLeft row floating">
            <Btn
              title="Layers"
              on={menu === "layers"}
              click={() => {
                if (tool !== "select") pick("select");
                menuOpen("layers")();
              }}
            >
              <Layers />
            </Btn>
            <span className="divider" />
            <Btn
              title="Undo (⌘Z)"
              disabled={!b.history.length}
              click={() => b.undo()}
            >
              <Undo2 />
            </Btn>
            <Btn
              title="Redo (⇧⌘Z)"
              disabled={!b.future.length}
              click={() => b.undo(true)}
            >
              <Redo2 />
            </Btn>
          </div>
          <div className="bottomRight row">
            <div className="floating zoom row">
              <Btn title="Zoom out" click={() => zoom(1 / 1.2)}>
                <Minus size={18} />
              </Btn>
              <Btn title="Reset zoom" click={() => zoom(1 / s)}>
                {Math.round(s * 100)}%
              </Btn>
              <Btn title="Zoom in" click={() => zoom(1.2)}>
                <Plus size={18} />
              </Btn>
              <span className="divider" />
              <Btn
                title="Fit to content (1)"
                click={() => {
                  b.follow = "";
                  b.fit();
                  b.update();
                  b.touch();
                }}
              >
                <Scan />
              </Btn>
            </div>
            <Btn
              title="Keyboard shortcuts (?)"
              cls="floating help"
              click={menuOpen("shortcuts")}
            >
              <CircleHelp />
            </Btn>
          </div>
          {menu === "boardMenu" && (
            <div className="floating boardMenu list">
              <button onClick={() => show("rename")}>
                <PencilLine /> Rename board title
              </button>
              <button onClick={leave}>
                <LogOut />
                Leave or switch board
              </button>
              {save && (
                <button onClick={backup}>
                  <Download /> Download backup
                </button>
              )}
              <button onClick={exportBoard}>
                <Download /> Export PNG
              </button>
              <button onClick={() => show("clear")}>
                <Trash2 /> Clear canvas
              </button>
              <button onClick={toggle}>
                <Presentation /> Presentation mode
              </button>
              <button onClick={menuOpen("shortcuts")}>
                <Keyboard /> Keyboard shortcuts
              </button>
              <div className="line" />
              <small>Room · {b.session.name}</small>
            </div>
          )}
          {panel(
            "rename",
            "Rename board title",
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const text = String(
                  new FormData(e.currentTarget).get("name"),
                ).trim();
                b.save({
                  ...make("title", 0, 0, "title"),
                  text: text || b.session.name,
                });
                show("");
              }}
            >
              <input
                autoFocus
                name="name"
                aria-label="Board title"
                maxLength={60}
                defaultValue={b.title}
                onFocus={(e) => e.target.select()}
              />
              <p>Renaming the board keeps the same meeting ID.</p>
              <button className="primary full">Save</button>
            </form>,
          )}
          {panel(
            "clear",
            "Clear canvas?",
            <>
              <p>
                This removes all drawings and notes for everyone on this board.
              </p>
              <button
                className="primary full"
                onClick={() => {
                  b.remove(b.objects.map((o) => o.id));
                  props.clear();
                  show("");
                }}
              >
                Clear canvas
              </button>
            </>,
          )}
          {panel(
            "invite",
            "Share board",
            b.session.role === "solo" ? (
              <>
                <p>
                  You’re offline. Reopen your saved board in Create room to
                  invite people.
                </p>
                <button className="primary full" onClick={backup}>
                  <Download />
                  Download backup
                </button>
              </>
            ) : (
              <>
                <p>
                  Ask guests to open Relay.html and choose{" "}
                  <strong>Join room</strong>.
                </p>
                <label>
                  Meeting ID
                  <input
                    className="code"
                    aria-label="Meeting ID"
                    readOnly
                    value={displayID(b.session.room)}
                    onFocus={(e) => e.target.select()}
                  />
                </label>
                <button
                  className="primary full"
                  onClick={() => copy(displayID(b.session.room), "Meeting ID")}
                >
                  <Copy />
                  Copy meeting ID
                </button>
                {b.session.password && (
                  <button
                    className="full"
                    onClick={() => copy(b.session.password!, "Password")}
                  >
                    <Copy />
                    Copy password
                  </button>
                )}
                <p>
                  Send the password separately. The host must keep this tab
                  open.
                </p>
                <button className="full" onClick={() => show("people")}>
                  <UsersRound />
                  Participants ({b.totalPeers + 1})
                </button>
              </>
            ),
          )}
          {panel(
            "people",
            "Participants (" + (b.totalPeers + 1) + ")",
            <>
              <form
                className="row profile"
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = String(
                    new FormData(e.currentTarget).get("name"),
                  ).trim();
                  if (name) {
                    b.me.name = name;
                    try {
                      localStorage.setItem("relay-name", name);
                    } catch {}
                    b.touch();
                    b.toast("Display name saved");
                  }
                }}
              >
                <Avatar {...b.me} />
                <input
                  name="name"
                  aria-label="Your display name"
                  maxLength={32}
                  defaultValue={b.me.name}
                  required
                />
                <button title="Save display name">
                  <Check />
                </button>
              </form>
              <small>Your display name</small>
              {routes.length > 0 && b.totalPeers > 0 && (
                <p>
                  Connection{routes.length > 1 ? "s" : ""} ·{" "}
                  {Array.from(new Set(routes))
                    .map((r) =>
                      routes.length > 1
                        ? routes.filter((x) => x === r).length + " " + r
                        : r,
                    )
                    .join(" · ")}
                </p>
              )}
              {b.totalPeers > b.peers.length && (
                <p>Showing the 100 most recently active participants.</p>
              )}
              {b.peers.map((p) => (
                <div className="profile row" key={p.id}>
                  <Avatar {...p} />
                  <span>{p.name}</span>
                  <button
                    onClick={() => {
                      b.follow = b.follow === p.id ? "" : p.id;
                      if (b.follow) b.me.view = { ...p.view };
                      show("");
                    }}
                  >
                    {b.follow === p.id ? "Unfollow" : "Follow"}
                  </button>
                </div>
              ))}
              <button className="primary full" onClick={() => show("invite")}>
                Share board
              </button>
            </>,
          )}
          {panel(
            "clock",
            "Meeting timer",
            <>
              {timer ? (
                <>
                  <h2>{left ? fmt(left) : "Time’s up!"}</h2>
                  <div className="row">
                    {!!left && (
                      <button
                        className="primary full"
                        onClick={() => clock(left, !!timer.until)}
                      >
                        {timer.until ? "Pause" : "Resume"}
                      </button>
                    )}
                    <button className="full" onClick={() => clock()}>
                      Reset
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="row presets">
                    {[1, 3, 5, 10, 15].map((n) => (
                      <button
                        key={n}
                        className={n === minutes ? "on" : ""}
                        onClick={() => setMinutes(n)}
                      >
                        {n}m
                      </button>
                    ))}
                  </div>
                  <button
                    className="primary full"
                    onClick={() => {
                      clock(minutes);
                      show("");
                    }}
                  >
                    Start for everyone
                  </button>
                </>
              )}
            </>,
          )}
          {panel(
            "chat",
            "Board chat",
            <>
              <div className="log">
                {!messages.length && (
                  <p>
                    Start the conversation. Messages are saved with this board.
                  </p>
                )}
                {messages.map((m) => (
                  <div key={m.id}>
                    <small style={{ color: m.color }}>{m.author}</small>
                    <div>{m.text}</div>
                  </div>
                ))}
              </div>
              <form
                className="row"
                onSubmit={(e) => {
                  e.preventDefault();
                  const text = String(
                    new FormData(e.currentTarget).get("msg"),
                  ).trim();
                  if (text)
                    b.save(
                      {
                        ...make("message"),
                        text,
                        author: b.me.name,
                        color: b.me.color,
                      },
                      false,
                    );
                  e.currentTarget.reset();
                }}
              >
                <input
                  autoFocus
                  name="msg"
                  placeholder="Write a message"
                  maxLength={600}
                  aria-label="Message"
                />
                <button className="primary" title="Send">
                  <Send />
                </button>
              </form>
            </>,
          )}
          {panel(
            "shortcuts",
            "Keyboard shortcuts",
            <div className="keys">
              {[
                ...tools.map((t) => [t[1], t[2]]),
                ["Pan temporarily", "Space"],
                ["Edit text", "Double-click"],
                ["Duplicate", "⌘ / Ctrl D"],
                ["Multi-select", "Shift + click"],
                ["Nudge", "Arrow keys"],
                ["Move a layer", "[ or ]"],
                ["Move to front / back", "Shift + ] or ["],
                ["Snap rotation", "Shift + drag"],
                ["New line", "Shift + Enter"],
                ["Select all", "⌘ / Ctrl A"],
                ["Fit to content", "1"],
                ["Present", "F"],
                ["Exit / deselect", "Esc"],
              ].map(([l, k]) => (
                <div key={k}>
                  {l}
                  <kbd>{k}</kbd>
                </div>
              ))}
            </div>,
          )}
          {selected.length > 0 && ["", "layers", "format"].includes(menu) && (
            <div className="row floating actions">
              {one ? (
                <>
                  <Btn
                    title="Format"
                    on={menu === "format"}
                    click={menuOpen("format")}
                  >
                    <i className="chip" style={{ background: one.color }} />
                    <SlidersHorizontal />
                  </Btn>
                  {!["pen", "arrow"].includes(one.kind) && (
                    <Btn
                      title="Edit text"
                      click={() => {
                        show("");
                        props.edit(one);
                      }}
                    >
                      <PencilLine />
                    </Btn>
                  )}
                </>
              ) : (
                <span className="count">{selected.length} selected</span>
              )}
              <Btn
                title="Rotate 90°"
                disabled={!transformItems.length}
                click={() =>
                  b.apply(turn(transformItems, 90).map((i) => [i.id, i]))
                }
              >
                <RotateCw />
              </Btn>
              <Btn
                title="Layer order"
                on={menu === "layers"}
                click={menuOpen("layers")}
              >
                <Layers />
              </Btn>
              <span className="divider" />
              <Btn title="Duplicate" click={props.duplicate}>
                <Copy />
              </Btn>
              <Btn
                title="Delete"
                click={() => {
                  b.remove(selected.map((o) => o.id));
                  props.clear();
                  show("");
                }}
              >
                <Trash2 />
              </Btn>
            </div>
          )}
        </>
      )}
      {present && (
        <button className="exit floating" onClick={toggle}>
          <Minimize /> Exit presentation
        </button>
      )}
      {b.follow && (
        <button
          className="following floating"
          onClick={() => {
            b.follow = "";
            b.update();
          }}
        >
          Following {b.peers.find((p) => p.id === b.follow)?.name} · Stop
        </button>
      )}
      {warning && !b.notice && (
        <div role="status" className="toast">
          {status}
        </div>
      )}
      {b.notice && (
        <div className="toast" role="status">
          {b.notice}
        </div>
      )}
    </>
  );
}
