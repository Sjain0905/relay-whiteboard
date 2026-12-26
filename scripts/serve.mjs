import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { db, setup, useTestStore } from "../server/db.ts";
import { POST as room } from "../api/room.ts";
import { POST as sync } from "../api/sync.ts";
let closeDatabase;
if (!process.env.DATABASE_URL && !process.env.POSTGRES_URL) {
  const pg = new PGlite(process.env.LOCAL_STORE || "memory://");
  closeDatabase = () => pg.close();
  useTestStore({
    query: (s, v) => pg.query(s, v),
    transaction: (fn) => pg.transaction((t) => fn((s, v) => t.query(s, v))),
  });
  await setup();
}
const port = Number(process.env.PORT || 8797);
const headers = Object.fromEntries(
  JSON.parse(await readFile("vercel.json", "utf8")).headers[0].headers.map(
    (h) => [h.key, h.value],
  ),
);
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1:" + port),
    path = url.pathname;
  try {
    if (path === "/api/sync" || path === "/api/room") {
      const buf = [];
      for await (const chunk of req) buf.push(chunk);
      const r = await (path === "/api/sync" ? sync : room)(
        new Request(url, {
          method: req.method,
          headers: req.headers,
          body: ["GET", "HEAD"].includes(req.method)
            ? undefined
            : Buffer.concat(buf),
        }),
      );
      res.writeHead(r.status, { ...headers, ...Object.fromEntries(r.headers) });
      res.end(Buffer.from(await r.arrayBuffer()));
      return;
    }
    const file = path === "/" ? "/index.html" : path;
    const type = {
      html: "text/html",
      svg: "image/svg+xml",
      css: "text/css",
      js: "text/javascript",
      woff2: "font/woff2",
      txt: "text/plain",
    }[file.split(".").at(-1)];
    if (!type || !/^\/[a-zA-Z0-9.\/-]+$/.test(file) || file.includes(".."))
      throw Error();
    const body = await readFile("dist" + file);
    res.writeHead(200, { ...headers, "Content-Type": type });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
server.listen(port, "127.0.0.1", () => {
  console.log("Relay http://127.0.0.1:" + port);
  process.send?.("ready");
});

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.once(signal, () => {
    server.close(async () => {
      await closeDatabase?.();
      process.exit(0);
    });
  });
}
