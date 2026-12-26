import { authorize, guard, reply, read } from "../server/access.ts";
import {
  shapes,
  routes,
  heads,
  pens,
  fills,
  faces,
  alignments,
} from "../app/options.ts";
import { db } from "../server/db.ts";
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
  size: n.positive().optional(),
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
  view: point.extend({ scale: n.positive() }),
  preview: item.nullable(),
  extra: z.array(item).max(19).optional(),
});
const schema = z.object({
  room: z.string().uuid(),
  pass: z.string().max(64).optional(),
  client: id,
  rev: z.number().int().nonnegative(),
  changes: z.array(z.tuple([id, item.nullable()])).max(40),
  person: person.optional(),
  exit: z.boolean().optional(),
});
export const POST = guard(async (request: Request) => {
  const input = await read(request, 1600000);
  if (input instanceof Response) return input;
  const data = schema.safeParse(input);
  if (!data.success) return reply({ error: "Invalid board change." }, 400);
  const { room, pass, client, changes, person, exit, rev } = data.data;
  if (new Set(changes.map(([key]) => key)).size !== changes.length)
    return reply({ error: "Repeated item in batch." }, 400);
  if (!(await authorize(room, pass))) return reply({}, 401);
  const store = db();
  if (exit) {
    await store.query("DELETE FROM relay_people WHERE room=$1 AND id=$2", [
      room,
      client,
    ]);
    return new Response(null, { status: 204 });
  }
  const now = Date.now();
  const encoded = changes.map(([id, item]) => ({
    id,
    payload: item ? JSON.stringify({ ...item, id }) : null,
  }));
  if (encoded.some((v) => v.payload && Buffer.byteLength(v.payload) > 260000))
    return reply({ error: "Drawing too large." }, 413);
  const presence = person ? JSON.stringify(person) : "";
  if (changes.length || person)
    await store.transaction(async (query) => {
      if (changes.length) {
        // Allocate revisions under a per-room row lock so revisions become visible in commit order.
        const last = Number(
          (
            await query(
              "UPDATE relay_rooms SET revision=revision+$2 WHERE id=$1 RETURNING revision",
              [room, changes.length],
            )
          ).rows[0].revision,
        );
        const entries = encoded.map((o, i) => ({
          ...o,
          rev: last - encoded.length + i + 1,
        }));
        await query(
          `INSERT INTO relay_items(room,id,payload,rev)
       SELECT $1,e.id,e.payload,e.rev FROM jsonb_to_recordset($2::jsonb) AS e(id text,payload text,rev bigint)
       ON CONFLICT(room,id) DO UPDATE SET payload=excluded.payload,rev=excluded.rev`,
          [room, JSON.stringify(entries)],
        );
      }
      if (person)
        await query(
          "INSERT INTO relay_people(room,id,payload,seen) VALUES($1,$2,$3,$4) ON CONFLICT(room,id) DO UPDATE SET payload=excluded.payload,seen=excluded.seen",
          [
            room,
            client,
            Buffer.byteLength(presence) > 90000
              ? JSON.stringify({ ...person, preview: null, extra: [] })
              : presence,
            now,
          ],
        );
    });
  const [edits, others] = await Promise.all([
    store.query(
      "SELECT id,payload,rev FROM relay_items WHERE room=$1 AND rev>$2 ORDER BY rev LIMIT 41",
      [room, rev],
    ),
    store.query(
      "SELECT id,payload FROM relay_people WHERE room=$1 AND id<>$2 AND seen>$3 ORDER BY seen DESC LIMIT 24",
      [room, client, now - 14000],
    ),
  ]);
  let used = 0;
  const page = edits.rows
    .slice(0, 40)
    .filter((r) => (used += Buffer.byteLength(r.payload || "")) <= 1500000);
  return reply({
    rev: Number(page.at(-1)?.rev ?? rev),
    more: page.length < edits.rows.length,
    changes: page.map((e) => [e.id, e.payload && JSON.parse(e.payload)]),
    peers: others.rows.map((p) => ({ id: p.id, ...JSON.parse(p.payload) })),
  });
});
