import type { Session } from "./room";
import type { Shape, Style } from "./options";
export type Point = { x: number; y: number };
export type View = Point & { scale: number };
export type Kind =
  | "note"
  | "text"
  | "focus"
  | "pen"
  | "arrow"
  | Shape
  | "title"
  | "message"
  | "timer"
  | "reaction";
export type Tool = Kind | "select" | "hand" | "laser" | "eraser";
export type Item = Point &
  Style & {
    id: string;
    kind: Kind;
    w: number;
    h: number;
    color: string;
    z: number;
    text?: string;
    size?: number;
    rot?: number;
    icon?: "map" | "phone" | "browser" | "stars";
    path?: Point[];
    from?: string;
    to?: string;
    author?: string;
    until?: number;
  };
export type Person = {
  id: string;
  name: string;
  color: string;
  cursor: Point | null;
  laser: boolean;
  view: View;
  preview: Item | null;
  extra?: Item[];
};
export type Change = [string, Item | null];
export const ink = "#242428",
  papers = ["#ffeb92", "#d3bfff", "#ffbccc", "#a4ecd2", "#ffc69a", "#a9ddff"];
export const inks = [
  ink,
  "#fa5928",
  "#3a73ee",
  "#9054eb",
  "#19a784",
  "#e14365",
];
// LAN HTTP origins lack randomUUID and async clipboard in some browsers.
export const uid = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
export const networkAddress = () =>
  document.querySelector<HTMLMetaElement>('meta[name="relay-share"]')
    ?.content || "";
export const isHost = () =>
  document.querySelector<HTMLMetaElement>('meta[name="relay-role"]')
    ?.content !== "guest";
export const make = (kind: Kind, x = 0, y = 0, id = uid() as string): Item => ({
  id,
  kind,
  x,
  y,
  w: 0,
  h: 0,
  z: Date.now(),
  color: ink,
});
export const visible = (o: Item) =>
  !["timer", "title", "message", "reaction"].includes(o.kind);
export const mid = (o: Point & { w: number; h: number }) => ({
  x: o.x + o.w / 2,
  y: o.y + o.h / 2,
});
export function extent(i: Item) {
  const angle = ((i.rot || 0) * Math.PI) / 180,
    c = Math.abs(Math.cos(angle)),
    s = Math.abs(Math.sin(angle));
  const w = c * i.w + s * i.h,
    h = s * i.w + c * i.h;
  return { x: i.x + (i.w - w) / 2, y: i.y + (i.h - h) / 2, w, h };
}
export const stack = (a: Item, b: Item) =>
  a.z - b.z || a.id.localeCompare(b.id);
export function bounds(source: Item[]) {
  const items = source.map(extent);
  const x = Math.min(...items.map((i) => i.x)),
    y = Math.min(...items.map((i) => i.y));
  return {
    x,
    y,
    w: Math.max(...items.map((i) => i.x + i.w)) - x,
    h: Math.max(...items.map((i) => i.y + i.h)) - y,
  };
}
export function sample() {
  const seed: Item[] = [
    {
      ...make("focus", -194, -75, "main"),
      w: 388,
      h: 150,
      text: "Website Redesign",
      z: 1,
    },
  ];
  function note(
    id: string,
    x: number,
    y: number,
    rot: number,
    i: number,
    icon: Item["icon"],
    text: string,
  ) {
    seed.push(
      {
        ...make("note", x - 96, y - 90, id),
        w: 192,
        h: 180,
        icon,
        text,
        rot,
        color: papers[i],
        z: i + 2,
      },
      { ...make("arrow", 0, 0, "link-" + id), z: 0, from: "main", to: id },
    );
  }
  note("journey", -348, -158, -5, 0, "map", "Map the user\njourney");
  note("visual", 341, -169, 5, 1, "stars", "Refresh the\nvisual style");
  note("nav", -337, 158, 4, 2, "browser", "Simplify the\nnavigation");
  note("mobile", 353, 152, -4, 3, "phone", "Optimize for\nmobile");
  return seed;
}
const colors = ["#8260da", "#13876f", "#4778df", "#e14f78", "#e8792e"];
const stable = (o: Item | null) =>
  o
    ? JSON.stringify(
        Object.entries(o)
          .filter(([, value]) => value !== undefined)
          .sort(([a], [b]) => a.localeCompare(b)),
      )
    : "";
const same = (a: Item | null, b: Item | null) => stable(a) === stable(b);
type Step = { before: Change[]; after: Change[] };
export class Board {
  items = new Map<string, Item>();
  peers: Person[] = [];
  totalPeers = 0;
  lastPoll = 0;
  me: Person;
  room: string;
  rev = 0;
  ready = false;
  online = true;
  pending = new Map<string, Item | null>();
  history: Step[] = [];
  future: Step[] = [];
  stopped = false;
  busy = false;
  lastSent = 0;
  dirty = true;
  wake = 0;
  follow = "";
  notice = "";
  noticeTimer = 0;
  expired = false;
  constructor(
    public update: () => void,
    public session: Session,
  ) {
    this.room = session.room;
    if (session.template) for (const i of sample()) this.items.set(i.id, i);
    const id = uid();
    const name =
      localStorage.getItem("relay-name") ||
      "Guest " + id.slice(0, 3).toUpperCase();
    this.me = {
      id,
      name,
      color: colors[parseInt(id.slice(0, 4), 16) % colors.length],
      cursor: null,
      laser: false,
      preview: null,
      view: { x: 0, y: 0, scale: 1 },
    };
    this.fit(true);
    this.sync();
  }
  get title() {
    return this.items.get("title")?.text || this.session.name;
  }
  get view() {
    return this.me.view;
  }
  get objects() {
    return [...this.items.values()].filter(visible).sort(stack);
  }
  get link() {
    return (networkAddress() || location.origin) + "/?room=" + this.room;
  }
  screen(p: Point) {
    const { x, y, scale } = this.view;
    return {
      x: (p.x - x) * scale + innerWidth / 2,
      y: (p.y - y) * scale + innerHeight / 2,
    };
  }
  world(x: number, y: number) {
    const v = this.view;
    return {
      x: (x - innerWidth / 2) / v.scale + v.x,
      y: (y - innerHeight / 2) / v.scale + v.y,
    };
  }
  fit(start = false) {
    const objects = this.objects.filter((i) => !i.from);
    if (!objects.length) {
      this.me.view = { x: 0, y: 0, scale: 1 };
      return;
    }
    const b = bounds(objects);
    const margin = innerWidth <= 700 ? 44 : 190;
    const s = Math.max(
      0.04,
      Math.min(
        start ? 1 : 2,
        (innerWidth - margin) / (b.w + 50),
        (innerHeight - 165) / (b.h + 42),
      ),
    );
    this.me.view = {
      x: b.x + b.w / 2 - (innerWidth <= 700 ? 0 : 16) / s,
      y:
        b.y + b.h / 2 + (innerWidth <= 700 || innerHeight <= 610 ? 28 : -8) / s,
      scale: s,
    };
  }
  toast(message: string) {
    this.notice = message;
    clearTimeout(this.noticeTimer);
    this.noticeTimer = window.setTimeout(() => {
      this.notice = "";
      this.update();
    }, 2600);
    this.update();
  }
  apply(changes: Change[], record = true) {
    if (!changes.length) return;
    if (record) {
      this.history.push({
        before: changes.map(([k]) => [k, this.items.get(k) || null]),
        after: changes,
      });
      if (this.history.length > 100) this.history.shift();
      this.future = [];
    }
    for (const [key, v] of changes) {
      if (v) this.items.set(key, v);
      else this.items.delete(key);
      this.pending.set(key, v);
    }
    this.update();
    this.queue(0);
  }
  save(item: Item, record = true) {
    this.apply([[item.id, item]], record);
  }
  remove(ids: string[]) {
    const targets = new Set(ids);
    for (const o of this.items.values())
      if ((o.from && targets.has(o.from)) || (o.to && targets.has(o.to)))
        targets.add(o.id);
    this.apply([...targets].map((k) => [k, null]));
  }
  undo(redo = false) {
    const step = (redo ? this.future : this.history).pop();
    if (!step) return;
    const expected = redo ? step.before : step.after;
    if (expected.some(([id, it]) => !same(this.items.get(id) || null, it))) {
      this.toast("Skipped an object that changed since your edit");
      return;
    }
    this.apply(redo ? step.after : step.before, false);
    (redo ? this.history : this.future).push(step);
  }
  queue(ms: number) {
    if (this.stopped || this.busy) return;
    clearTimeout(this.wake);
    this.wake = window.setTimeout(() => this.sync(), ms);
  }
  touch() {
    if (!this.dirty && this.peers.length)
      this.queue(Math.max(15, this.lastPoll + this.interval() - Date.now()));
    this.dirty = true;
  }
  interval() {
    return this.totalPeers >= 49 ? 500 : this.totalPeers >= 20 ? 250 : 120;
  }
  async sync() {
    if (this.stopped || this.busy) return;
    this.busy = true;
    this.lastPoll = Date.now();
    const changes: Change[] = [];
    const encoder = new TextEncoder();
    let size = 0,
      more = false;
    for (const entry of this.pending) {
      const bytes = encoder.encode(JSON.stringify(entry)).length;
      if (changes.length && (changes.length >= 40 || size + bytes > 1200000))
        break;
      size += bytes;
      changes.push(entry);
    }
    const send =
      (this.dirty && this.peers.length > 0) ||
      Date.now() - this.lastSent > 4500 ||
      !this.ready;
    let person: Person | undefined = send ? this.me : undefined;
    if (person && encoder.encode(JSON.stringify(person)).length > 90000)
      person = { ...person, preview: null, extra: undefined };
    if (send) this.dirty = false;
    try {
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          room: this.room,
          pass: this.session.pass,
          client: this.me.id,
          rev: this.rev,
          changes,
          person,
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (res.status === 401) {
        this.expired = true;
        this.stopped = true;
        this.update();
        return;
      }
      if (!res.ok) throw Error("Sync failed");
      const reply: {
        rev: number;
        peers: Person[];
        totalPeers: number;
        changes: Change[];
        more?: boolean;
      } = await res.json();
      if (this.stopped) return;
      if (send) this.lastSent = Date.now();
      for (const [k, v] of changes)
        if (this.pending.get(k) === v) this.pending.delete(k);
      for (const [key, val] of reply.changes) {
        if (this.pending.has(key)) continue;
        if (val) this.items.set(key, val);
        else this.items.delete(key);
      }
      more = !!reply.more;
      if (!this.ready && !more) this.fit(true);
      const redraw =
        !this.ready ||
        !this.online ||
        this.totalPeers !== reply.totalPeers ||
        changes.length ||
        reply.changes.length ||
        JSON.stringify(reply.peers) !== JSON.stringify(this.peers);
      this.rev = reply.rev;
      this.peers = reply.peers;
      this.totalPeers = reply.totalPeers;
      this.ready = this.ready || !more;
      this.online = true;
      if (this.follow) {
        const peer = this.peers.find((p) => p.id === this.follow);
        if (peer) this.me.view = { ...peer.view };
        else this.follow = "";
      }
      if (redraw) this.update();
    } catch {
      this.online = false;
      this.dirty = true;
      this.update();
    } finally {
      this.busy = false;
      this.queue(
        !this.online
          ? 1400 + Math.random() * 2000
          : this.pending.size || more
            ? 0
            : document.hidden
              ? 3500
              : this.peers.length
                ? this.dirty
                  ? this.interval()
                  : Math.max(this.interval(), 270)
                : 1400,
      );
    }
  }
  close() {
    this.stopped = true;
    clearTimeout(this.wake);
    clearTimeout(this.noticeTimer);
    navigator.sendBeacon(
      "/api/sync",
      new Blob(
        [
          JSON.stringify({
            room: this.room,
            pass: this.session.pass,
            client: this.me.id,
            rev: this.rev,
            changes: [],
            exit: true,
          }),
        ],
        { type: "application/json" },
      ),
    );
  }
}
