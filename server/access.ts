import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { sql } from "./db.ts";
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
export function authorize(room: string, pass: unknown) {
  if (typeof pass !== "string" || !/^[a-f0-9]{64}$/.test(pass)) return null;
  return sql(
    "SELECT r.name,r.template FROM passes p JOIN rooms r ON r.id=p.room WHERE p.digest=? AND p.room=? AND p.expires>?",
  ).get(digest(pass), room, Date.now());
}
export const reply = (data: object, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const buckets = new Map<string, { count: number; expires: number }>();
export function limited(key: string, max: number, period: number) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.expires <= now) {
    if (buckets.size >= 10000) {
      for (const [k, v] of buckets) if (v.expires <= now) buckets.delete(k);
      if (buckets.size >= 10000) return true;
    }
    b = { count: 0, expires: now + period };
    buckets.set(key, b);
  }
  return ++b.count > max;
}
export async function read(req: Request, bytes: number) {
  if (
    !req.headers
      .get("content-type")
      ?.toLowerCase()
      .split(";")[0]
      .trim()
      .match(/^application\/json$/)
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
