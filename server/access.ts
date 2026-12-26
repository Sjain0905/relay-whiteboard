import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { db } from "./db.ts";
export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const token = () => randomBytes(32).toString("hex");
export const passwordKey = (password: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      salt,
      32,
      { N: 16384, r: 8, p: 5, maxmem: 32 * 1024 * 1024 },
      (err, key) => (err ? reject(err) : resolve(key)),
    ),
  );
export async function verify(password: string, salt: string, verifier: string) {
  return timingSafeEqual(
    await passwordKey(password, salt),
    Buffer.from(verifier, "hex"),
  );
}
export async function authorize(room: string, pass: unknown) {
  if (typeof pass !== "string" || !/^[a-f0-9]{64}$/.test(pass)) return null;
  return (
    await db().query(
      "SELECT r.name,r.template FROM relay_passes p JOIN relay_rooms r ON r.id=p.room WHERE p.digest=$1 AND p.room=$2 AND p.expires>$3",
      [digest(pass), room, Date.now()],
    )
  ).rows[0];
}
export const reply = (data: object, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export async function limited(bucket: string, limit: number, period: number) {
  const now = Date.now();
  const result = await db().query(
    "INSERT INTO relay_attempts(bucket,count,expires) VALUES ($1,1,$2) ON CONFLICT(bucket) DO UPDATE SET count=CASE WHEN relay_attempts.expires<=$3 THEN 1 ELSE relay_attempts.count+1 END,expires=CASE WHEN relay_attempts.expires<=$3 THEN excluded.expires ELSE relay_attempts.expires END RETURNING count",
    [digest(bucket), now + period, now],
  );
  return result.rows[0].count > limit;
}
export async function read(req: Request, bytes: number) {
  if (
    !req.headers
      .get("content-type")
      ?.toLowerCase()
      .startsWith("application/json")
  )
    return reply({ error: "Expected JSON." }, 415);
  const data = await req.text();
  if (Buffer.byteLength(data) > bytes)
    return reply({ error: "Request is too large." }, 413);
  try {
    return JSON.parse(data);
  } catch {
    return reply({ error: "Malformed JSON." }, 400);
  }
}
export function guard(fn: (req: Request) => Promise<Response>) {
  return async function (req: Request) {
    if (req.method !== "POST") return reply({}, 405);
    if (req.headers.get("sec-fetch-site") === "cross-site")
      return reply({}, 403);
    try {
      return await fn(req);
    } catch (e) {
      console.error(
        "Relay service error",
        e instanceof Error ? e.name : "Unknown",
      );
      return reply(
        { error: "Service temporarily unavailable. Please retry." },
        503,
      );
    }
  };
}
