import { createServer } from "node:http";
import { createServer as createTLS } from "node:https";
import { readFileSync, readdirSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { database, file } from "../server/db.ts";
import { POST as room } from "../api/room.ts";
import { POST as sync } from "../api/sync.ts";
const headers = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(),microphone=(),geolocation=()",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'; object-src 'none'",
  "Cache-Control": "no-store",
  "Cross-Origin-Resource-Policy": "same-origin",
};
const port = Number(process.env.PORT || 8797);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw Error("Invalid PORT");
const privateIPv4 = (ip) =>
  /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(
    ip,
  );
const candidates = Object.values(networkInterfaces())
  .flat()
  .filter((a) => a.family === "IPv4" && !a.internal && privateIPv4(a.address))
  .map((a) => a.address);
const lan = process.argv.includes("--lan")
  ? process.env.RELAY_HOST || candidates[0]
  : null;
if (lan && !candidates.includes(lan))
  throw Error("RELAY_HOST must match a private IPv4 address on this computer.");
const tls =
  lan && (process.env.RELAY_CERT || process.env.RELAY_KEY)
    ? {
        cert: readFileSync(process.env.RELAY_CERT),
        key: readFileSync(process.env.RELAY_KEY),
      }
    : null;
const base = "http://127.0.0.1:" + port;
const share = lan ? (tls ? "https" : "http") + "://" + lan + ":" + port : "";
const dist = fileURLToPath(new URL("./dist/", import.meta.url));
const root = import.meta.url.endsWith("/scripts/serve.mjs")
  ? join(dist, "..", "..", "dist")
  : dist;
const assets = new Map();
function include(folder = "") {
  for (const entry of readdirSync(join(root, folder), {
    withFileTypes: true,
  })) {
    const path = folder + "/" + entry.name;
    if (entry.isDirectory()) include(path);
    else if (entry.isFile()) {
      const type = {
        html: "text/html; charset=utf-8",
        js: "text/javascript",
        css: "text/css",
        svg: "image/svg+xml",
        woff2: "font/woff2",
        txt: "text/plain",
      }[entry.name.split(".").at(-1)];
      if (type) assets.set(path, [type, readFileSync(join(root, path))]);
    }
  }
}
include();
const listeners = [];
async function listen(address, remote) {
  const origin = remote ? share : base;
  const allowed = new Set([
    origin,
    ...(remote ? [] : ["http://localhost:" + port]),
  ]);
  async function handle(req, res) {
    function send(status, body = "", extra = {}) {
      res.writeHead(status, { ...headers, ...extra });
      res.end(body);
    }
    try {
      const expected =
        (remote && tls ? "https" : "http") + "://" + req.headers.host;
      if (
        !allowed.has(expected) ||
        (req.headers.origin && req.headers.origin !== expected)
      )
        return send(403);
      const ip = req.socket.remoteAddress;
      if (remote ? !privateIPv4(ip) : ip !== "127.0.0.1") return send(403);
      const path = req.url.split("?")[0];
      if (path === "/api/sync" || path === "/api/room") {
        if (req.method !== "POST") return send(405);
        const limit = path === "/api/room" ? 4096 : 1600000;
        if (Number(req.headers["content-length"]) > limit) return send(413);
        let length = 0;
        const chunks = [];
        for await (const chunk of req) {
          length += chunk.length;
          if (length > limit) return send(413);
          chunks.push(chunk);
        }
        const request = new Request(expected + path, {
          method: "POST",
          headers: {
            "content-type": req.headers["content-type"] || "",
            "sec-fetch-site": req.headers["sec-fetch-site"] || "",
            "relay-address": ip,
          },
          body: Buffer.concat(chunks),
        });
        const out = await (path === "/api/room" ? room : sync)(request);
        return send(
          out.status,
          Buffer.from(await out.arrayBuffer()),
          Object.fromEntries(out.headers),
        );
      }
      if (!["GET", "HEAD"].includes(req.method)) return send(405);
      const asset = assets.get(path === "/" ? "/index.html" : path);
      if (!asset) return send(404);
      const [type, content] = asset;
      const body = type.startsWith("text/html")
        ? content
            .toString()
            .replace(
              "<head>",
              '<head><meta name="relay-share" content="' +
                share +
                '"><meta name="relay-role" content="' +
                (remote ? "guest" : "host") +
                '">',
            )
        : content;
      send(200, body, { "Content-Type": type });
    } catch {
      if (!res.headersSent) send(400);
      else res.destroy();
    }
  }
  const server = remote && tls ? createTLS(tls, handle) : createServer(handle);
  server.headersTimeout = 10000;
  server.requestTimeout = 20000;
  server.maxConnections = 2048;
  await new Promise((ok, fail) =>
    server.once("error", fail).listen(port, address, 2048, ok),
  );
  listeners.push(server);
}
try {
  await listen("127.0.0.1", false);
  if (lan) await listen(lan, true);
} catch (err) {
  console.error(
    err.code === "EADDRINUSE"
      ? "Relay is already running or this port is in use. Close the other host or set PORT."
      : "Cannot start Relay. Check your network and port.",
    err.code,
  );
  process.exit(1);
}
console.log("\nRelay Whiteboard\nHost   " + base + "\nData   " + file);
if (share)
  console.log(
    "Guests " +
      share +
      (tls
        ? ""
        : "\nTrusted private network only. HTTP traffic is not encrypted."),
  );
else if (process.argv.includes("--lan"))
  console.log("No private IPv4 address found. Running on this computer only.");
else console.log("Only this computer can connect. Use --lan to invite guests.");
console.log("Keep this window open. Press Ctrl+C to stop.");
if (process.argv.includes("--open")) {
  const [cmd, ...args] =
    process.platform === "win32"
      ? ["rundll32.exe", "url.dll,FileProtocolHandler", base]
      : [process.platform === "darwin" ? "open" : "xdg-open", base];
  spawn(cmd, args, { stdio: "ignore" })
    .on("error", () => console.log("Open " + base + " in a browser."))
    .unref();
}
process.send?.("ready");
let closing = false;
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, async () => {
    if (closing) return;
    closing = true;
    await Promise.all(
      listeners.map((s) => new Promise((resolve) => s.close(resolve))),
    );
    database.close();
    process.exit(0);
  });
