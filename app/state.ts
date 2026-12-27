import type { Change, Person, Item } from "./board";
import {
  shapes,
  routes,
  heads,
  pens,
  fills,
  faces,
  alignments,
} from "./options";

import { z } from "zod";

const id = z.string().regex(/^[\w-]{1,70}$/);
const n = z.number().finite().min(-1e7).max(1e7);
const point = z.object({ x: n, y: n });
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const item = point.extend({
  id,
  kind: z.enum([
    "note",
    "text",
    "focus",
    "pen",
    "arrow",
    ...shapes,
    "title",
    "message",
    "timer",
    "reaction",
  ]),
  w: n.nonnegative(),
  h: n.nonnegative(),
  z: z.number().finite(),
  color,
  text: z.string().max(1500).optional(),
  size: n.nonnegative().optional(),
  rot: n.optional(),
  route: z.enum(routes).optional(),
  head: z.enum(heads).optional(),
  brush: z.enum(pens).optional(),
  dashed: z.boolean().optional(),
  fill: z.enum(fills).optional(),
  stroke: z.number().min(1).max(48).optional(),
  font: z.enum(faces).optional(),
  fontSize: z.number().min(4).max(512).optional(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  align: z.enum(alignments).optional(),
  icon: z.enum(["map", "stars", "phone", "browser"]).optional(),
  path: z.array(point).max(4000).optional(),
  from: id.optional(),
  to: id.optional(),
  author: z.string().max(32).optional(),
  until: z.number().finite().optional(),
});
const person = z.object({
  name: z.string().min(1).max(32),
  color,
  cursor: point.nullable(),
  laser: z.boolean(),
  view: point.extend({ scale: n.min(0.001).max(100) }),
  preview: item.nullable(),
  extra: z.array(item).max(19).optional(),
});
const change = z.tuple([id, item.nullable()]);
const request = z.object({
  rev: z.number().int().nonnegative(),
  changes: z.array(change).max(40),
  person: person.optional(),
});
export const snapshot = z.object({
  name: z.string().min(1).max(60),
  template: z.boolean(),
  items: z.array(change),
});
export type Snapshot = z.infer<typeof snapshot>;
export type RequestData = { rev: number; changes: Change[]; person?: Person };
export const response = z.object({
  rev: z.number().int().nonnegative(),
  more: z.boolean(),
  peers: z.array(person.extend({ id })).max(100),
  changes: z.array(change).max(40),
});
export type Reply = z.infer<typeof response>;
export const welcome = z.object({
  name: z.string().min(1).max(60),
  template: z.boolean(),
});
export class RoomState {
  rev = 0;
  rows = new Map<string, { rev: number; value: Item | null; bytes: number }>();
  members = new Map<string, { person: Person; seen: number }>();
  constructor(
    public name: string,
    public template: boolean,
    items: Change[] = [],
    public changed = () => {},
  ) {
    for (const entry of items) this.put(entry);
  }
  put([id, object]: Change) {
    const value = object ? { ...object, id } : null;
    this.rows.delete(id);
    this.rows.set(id, {
      rev: ++this.rev,
      value,
      bytes: JSON.stringify(value).length * 3,
    });
  }
  export(): Snapshot {
    return {
      name: this.name,
      template: this.template,
      items: [...this.rows].map(([id, r]) => [id, r.value]),
    };
  }
  exchange(client: string, input: unknown): Reply {
    const { changes, person: me, rev } = request.parse(input);
    if (rev > this.rev) throw Error("Rejoin the meeting");
    for (const entry of changes) this.put(entry);
    if (changes.length) this.changed();
    const now = Date.now();
    if (me) {
      const light =
        JSON.stringify(me).length > 14000
          ? { ...me, preview: null, extra: [] }
          : me;
      this.members.set(client, { person: { ...light, id: client }, seen: now });
    }
    const peers: Person[] = [];
    for (const [id, entry] of this.members) {
      if (now - entry.seen > 30000) this.members.delete(id);
      else if (id !== client) peers.push(entry.person);
    }
    const page: Change[] = [];
    let cursor = rev,
      more = false,
      bytes = 0;
    if (rev < this.rev)
      for (const [id, r] of this.rows) {
        if (r.rev <= rev) continue;
        if (page.length === 40 || (page.length && bytes + r.bytes > 1200000)) {
          more = true;
          break;
        }
        bytes += r.bytes;
        page.push([id, r.value]);
        cursor = r.rev;
      }
    return { rev: cursor, changes: page, peers: peers.slice(0, 100), more };
  }
}
