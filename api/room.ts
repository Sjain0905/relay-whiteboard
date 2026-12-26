import { sql, transaction } from "../server/db.ts";
import { remove } from "../server/presence.ts";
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
let hashing = 0;
async function roomRequest(req: Request) {
  const data = await read(req, 4096);
  if (data instanceof Response) return data;
  const input = form.safeParse(data);
  if (!input.success)
    return reply({ error: "Check the board name and password." }, 400);
  const { mode, name, room, pass, password, template } = input.data;
  if (mode === "resume" || mode === "leave") {
    if (!room || !pass) return reply({}, 401);
    if (mode === "leave") {
      sql("DELETE FROM passes WHERE room=? AND digest=?").run(
        room,
        digest(pass),
      );
      remove(room, digest(pass));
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
  // The HTTP listener supplies the actual socket address. No proxy headers are used.
  const ip = req.headers.get("relay-address")!;
  if (mode === "create" && ip !== "127.0.0.1")
    return reply(
      { error: "Only the computer hosting Relay can create boards." },
      403,
    );
  const key = display.toLowerCase(),
    now = Date.now();
  const slow = () =>
    reply({ error: "Too many attempts. Please wait a few minutes." }, 429);
  if (limited(ip + ":" + mode, mode === "create" ? 24 : 80, 300000))
    return slow();
  if (hashing >= 48)
    return reply({ error: "The host is busy. Retry in a few seconds." }, 429);
  hashing++;
  try {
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
    } else {
      const row = (
        room
          ? sql("SELECT * FROM rooms WHERE id=?").get(room)
          : sql("SELECT * FROM rooms WHERE lookup=?").get(key)
      ) as Room | undefined;
      if (limited("join:" + ip + ":" + (row?.id || "missing"), 30, 300000))
        return slow();
      const ok = await verify(
        password,
        row?.salt || token(),
        row?.verifier || token(),
      );
      if (!row || !ok)
        return reply(
          { error: "The board or password didn’t match. Please try again." },
          403,
        );
      record = row;
    }
    const secret = token();
    const ok = transaction(() => {
      if (
        mode === "create" &&
        !sql(
          "INSERT INTO rooms(id,name,lookup,salt,verifier,template) VALUES(?,?,?,?,?,?) ON CONFLICT(lookup) DO NOTHING",
        ).run(
          record.id,
          display,
          key,
          record.salt,
          record.verifier,
          record.template,
        ).changes
      )
        return false;
      sql("INSERT INTO passes(digest,room,expires) VALUES(?,?,?)").run(
        digest(secret),
        record.id,
        now + 86400000,
      );
      sql("DELETE FROM passes WHERE expires<=?").run(now);
      return true;
    });
    if (!ok)
      return reply(
        { error: "That name is taken. Try another or choose Join board." },
        409,
      );
    return reply({
      room: record.id,
      name: record.name,
      template: record.template,
      pass: secret,
    });
  } finally {
    hashing--;
  }
}
export const POST = guard(roomRequest);
