import { db as database } from "../server/db.ts";
import { z } from "zod";
import {
  digest,
  guard,
  read,
  reply,
  token,
  authorize,
  passwordKey,
  verify,
  limited,
} from "../server/access.ts";
const form = z.object({
  mode: z.enum(["create", "join", "resume", "leave"]),
  name: z.string().trim().max(60).optional(),
  password: z.string().max(160).optional(),
  room: z.string().uuid().optional(),
  pass: z.string().max(64).optional(),
  template: z.boolean().optional(),
});
type Room = {
  id: string;
  name: string;
  template: number;
  salt: string;
  verifier: string;
};
async function roomRequest(req: Request) {
  const data = await read(req, 4096);
  if (data instanceof Response) return data;
  const input = form.safeParse(data);
  if (!input.success)
    return reply({ error: "Check the board name and password." }, 400);
  const { mode, name, room, pass, password, template } = input.data,
    db = database();
  if (mode === "resume" || mode === "leave") {
    if (!room || !pass) return reply({}, 401);
    if (mode === "leave") {
      await db.query("DELETE FROM relay_passes WHERE room=$1 AND digest=$2", [
        room,
        digest(pass),
      ]);
      return reply({ ok: true });
    }
    const active = await authorize(room, pass);
    return active ? reply({ ...active, room }) : reply({}, 401);
  }
  const display = name?.normalize("NFKC").replace(/\s+/g, " ").trim() || "";
  if (
    ((!room || mode === "create") && !display) ||
    display.length > 60 ||
    !password ||
    password.length < 8 ||
    !password.trim() ||
    display.includes("\0")
  )
    return reply(
      { error: "Enter a board name and a password of at least 8 characters." },
      400,
    );
  const ip = process.env.VERCEL
    ? req.headers.get("x-vercel-forwarded-for") ||
      req.headers.get("x-real-ip") ||
      "shared"
    : "local";
  const key = display.toLowerCase();
  const now = Date.now();
  const slow = () =>
    reply({ error: "Too many attempts. Please wait a few minutes." }, 429);
  if (await limited(ip + ":" + mode, mode === "create" ? 12 : 80, 300000))
    return slow();
  let record: Room;
  if (mode === "create") {
    const salt = token();
    record = {
      id: crypto.randomUUID(),
      name: display,
      template: template ? 1 : 0,
      salt,
      verifier: (await passwordKey(password, salt)).toString("hex"),
    };
    const write = await db.query(
      "INSERT INTO relay_rooms(id,name,lookup,salt,verifier,created,template) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(lookup) DO NOTHING RETURNING id",
      [record.id, display, key, salt, record.verifier, now, record.template],
    );
    if (!write.rows.length)
      return reply(
        { error: "That name is taken. Try another or choose Join board." },
        409,
      );
  } else {
    const found: Room = (
      await db.query(
        room
          ? "SELECT * FROM relay_rooms WHERE id=$1"
          : "SELECT * FROM relay_rooms WHERE lookup=$1",
        [room || key],
      )
    ).rows[0];
    if (found && (await limited("join:" + ip + ":" + found.id, 30, 300000)))
      return slow();
    const ok = await verify(
      password,
      found?.salt || token(),
      found?.verifier || token(),
    );
    if (!found || !ok)
      return reply(
        { error: "The board or password didn’t match. Please try again." },
        403,
      );
    record = found;
  }
  const secret = token();
  await db.transaction(async (query) => {
    await query(
      "INSERT INTO relay_passes(digest,room,expires) VALUES($1,$2,$3)",
      [digest(secret), record.id, now + 86400000],
    );
    await query("DELETE FROM relay_passes WHERE expires<=$1", [now]);
    await query("DELETE FROM relay_attempts WHERE expires<=$1", [now]);
    await query("DELETE FROM relay_people WHERE seen<$1", [now - 30000]);
  });
  return reply({
    room: record.id,
    name: record.name,
    template: record.template,
    pass: secret,
  });
}

export const POST = guard(roomRequest);
