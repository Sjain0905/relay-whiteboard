import { build } from "esbuild";
import { cp, writeFile, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
await cp("public", "dist", { recursive: true });
const {
  outputFiles: [js],
} = await build({
  entryPoints: ["app/main.tsx"],
  bundle: true,
  minify: true,
  write: false,
  jsx: "automatic",
  target: "es2022",
  define: { "process.env.NODE_ENV": '"production"' },
});
const css = await readFile("app/globals.css");
const id = createHash("sha256")
  .update(js.contents)
  .update(css)
  .digest("hex")
  .slice(0, 12);
await writeFile("dist/app-" + id + ".js", js.contents);
await writeFile("dist/app-" + id + ".css", css);
await writeFile(
  "dist/index.html",
  `<!doctype html><html lang="en"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="A shared whiteboard for meetings, workshops and project planning. Create a password-protected room and draw together.">
<link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/app-${id}.css">
<title>Relay • Collaborative whiteboard</title></head>
<body><div id="app"></div><noscript>Enable JavaScript to open Relay.</noscript><script defer src="/app-${id}.js"></script></body></html>`,
);
