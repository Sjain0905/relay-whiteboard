import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const manifest = JSON.parse(await readFile("metered.json", "utf8"));
if (Object.keys(manifest).join(",") !== "publishableKey")
  throw Error("Unexpected field in public Metered configuration");
const { publishableKey } = manifest;
if (
  publishableKey !== "" &&
  !/^pk_live_[a-zA-Z0-9_-]{8,256}$/.test(publishableKey)
)
  throw Error("Only a Metered browser publishable key may be bundled.");
const {
  outputFiles: [js],
  metafile,
} = await build({
  entryPoints: ["app/main.tsx"],
  bundle: true,
  minify: true,
  write: false,
  metafile: true,
  jsx: "automatic",
  target: "es2022",
  platform: "browser",
  define: { "process.env.NODE_ENV": '"production"' },
});
await mkdir("dist", { recursive: true });
const data = async (file, mime) =>
  "data:" +
  mime +
  ";base64," +
  (await readFile("public/" + file)).toString("base64");
const icon = await data("favicon.svg", "image/svg+xml");
let css = await readFile("app/globals.css", "utf8");
for (const name of ["heading", "ui", "notes"]) {
  const file = "fonts/" + name + ".woff2";
  css = css.replaceAll("/" + file, await data(file, "font/woff2"));
}
const cut = css.indexOf("* {");
const script = js.text.replaceAll("/favicon.svg", icon);
if (cut < 1 || /<\/script/i.test(script))
  throw Error("Invalid inline document");
const digest = createHash("sha256").update(script).digest("base64");
const csp =
  "default-src 'none'; base-uri 'none'; form-action 'none'; script-src 'sha256-" +
  digest +
  "'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src wss://0.peerjs.com https://0.peerjs.com wss://rms.metered.ca https://raw.githubusercontent.com/Sjain0905/relay-whiteboard/main/metered.json";
const packages = new Set(
  Object.keys(metafile.inputs)
    .filter((s) => s.startsWith("node_modules/"))
    .map((s) =>
      s
        .split("/")
        .slice(0, s.startsWith("node_modules/@") ? 3 : 2)
        .join("/"),
    ),
);
let notices = "";
for (const dir of packages) {
  const pkg = JSON.parse(await readFile(dir + "/package.json"));
  let license = "";
  for (const file of [
    "LICENSE",
    "LICENSE.md",
    "LICENSE.txt",
    "LICENSE-MIT",
    "LICENSE-MIT.txt",
    "license",
    "LICENSE.MIT",
  ]) {
    try {
      license = await readFile(dir + "/" + file, "utf8");
      break;
    } catch {}
  }
  if (!license) console.warn("Check license for", dir);
  notices +=
    pkg.name +
    " " +
    pkg.version +
    " (" +
    pkg.license +
    ")\n" +
    license +
    "\n\n";
}
for (const name of ["inter", "caveat", "kalam"])
  notices += (await readFile("public/fonts/" + name + ".txt", "utf8")) + "\n";
await writeFile(
  "dist/Relay.html",
  [
    '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">',
    '<meta http-equiv="Content-Security-Policy" content="' + csp + '">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    "<title>Relay • Collaborative whiteboard</title>",
    '<link rel="icon" href="' + icon + '">',
    '<style id="fonts">' +
      css.slice(0, cut) +
      "</style><style>" +
      css.slice(cut) +
      "</style></head>",
    '<body><div id="app"></div><noscript>Enable JavaScript to use Relay.</noscript>',
    "<script>" + script + "</script>",
    '<template id="licenses">' +
      notices.replaceAll("&", "&amp;").replaceAll("<", "&lt;") +
      "</template></body></html>",
  ].join("\n"),
);
console.log("Built dist/Relay.html");
