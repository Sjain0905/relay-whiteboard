import {
  authorize,
  digest,
  guard,
  reply,
  read,
  limited,
} from "../server/access.ts";
import {
  shapes,
  routes,
  heads,
  pens,
  fills,
  faces,
  alignments,
} from "../app/options.ts";
import { sql, commit } from "../server/db.ts";
import { roster, remove } from "../server/presence.ts";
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
const schema = z.object({
  room: z.string().uuid(),
  pass: z.string().max(64).optional(),
  client: id,
  rev: z.number().int().nonnegative(),
  changes: z.array(z.tuple([id, item.nullable()])).max(40),
  person: person.optional(),
  exit: z.boolean().optional(),
});
const sessionFields = schema.pick({ room: true, pass: true });
export const POST = guard(async (request: Request) => {
  const input = await read(request, 1600000);
  if (input instanceof Response) return input;
  const credentials = sessionFields.safeParse(input);
  if (!credentials.success) return reply({ error: "Invalid session." }, 400);
  if (!authorize(credentials.data.room, credentials.data.pass))
    return reply({}, 401);
  const owner = digest(credentials.data.pass!);
  if (limited("sync:" + owner, 300, 10000))
    return reply({ error: "Slow down" }, 429);
  const data = schema.safeParse(input);
  if (!data.success) return reply({ error: "Invalid board change." }, 400);
  const { room, client, changes, person, exit, rev } = data.data;
  if (new Set(changes.map(([key]) => key)).size !== changes.length)
    return reply({ error: "Repeated item in batch." }, 400);
  if (exit) {
    remove(room, owner, client);
    return new Response(null, { status: 204 });
  }
  const encoded = changes.map(([id, item]) => ({
    id,
    payload: item ? JSON.stringify({ ...item, id }) : null,
  }));
  if (encoded.some((v) => v.payload && Buffer.byteLength(v.payload) > 260000))
    return reply({ error: "Drawing too large." }, 413);
  if (encoded.length) {
    let active = false;
    await commit(() => {
      if (!authorize(room, credentials.data!.pass)) return;
      active = true;

      const row = sql(
        "UPDATE rooms SET revision=revision+? WHERE id=? RETURNING revision",
      ).get(encoded.length, room)!;
      let next = Number(row.revision) - encoded.length;
      const write = sql(
        "INSERT INTO items(room,id,payload,rev) VALUES(?,?,?,?) ON CONFLICT(room,id) DO UPDATE SET payload=excluded.payload,rev=excluded.rev",
      );
      for (const { id, payload } of encoded)
        write.run(room, id, payload, ++next);
    });
    if (!active) return reply({}, 401);
  }
  const updates = [];
  let bytes = 0,
    more = false,
    last = rev;
  for (const row of sql(
    "SELECT id,payload,rev FROM items WHERE room=? AND rev>? ORDER BY rev LIMIT 41",
  ).iterate(room, rev)) {
    const value = row.payload as string | null;
    bytes += Buffer.byteLength(value || "");
    if (updates.length === 40 || bytes > 1500000) {
      more = true;
      break;
    }
    updates.push([row.id, value && JSON.parse(value)]);
    last = Number(row.rev);
  }
  const preview =
    person && Buffer.byteLength(JSON.stringify(person)) > 16000
      ? { ...person, preview: null, extra: [] }
      : person;
  return reply({
    rev: last,
    more,
    changes: updates,
    ...roster(room, owner, client, preview),
  });
});
