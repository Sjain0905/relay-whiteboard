import "./build.mjs";
import { build } from "esbuild";
import { cp, readFile, mkdir, writeFile } from "node:fs/promises";
const out = "build/Relay";
await mkdir(out + "/dist", { recursive: true });
await build({
  entryPoints: ["scripts/serve.mjs"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  outfile: out + "/relay.mjs",
  legalComments: "inline",
});
const html = await readFile("dist/index.html", "utf8");
for (const f of [
  "index.html",
  "fonts",
  ...[...html.matchAll(/(?:src|href)="\/([^"]+)"/g)].map((m) => m[1]),
])
  await cp("dist/" + f, out + "/dist/" + f, { recursive: true });
let licenses = "";
for (const name of ["react", "react-dom", "scheduler", "lucide-react", "zod"]) {
  licenses +=
    name +
    "\n" +
    (await readFile("node_modules/" + name + "/LICENSE", "utf8")) +
    "\n\n";
}
const mit = await readFile("node_modules/react/LICENSE", "utf8");
licenses +=
  "QR Code Generator for JavaScript\nCopyright (c) 2009 Kazuhiko Arase\nThe word 'QR Code' is a registered trademark of DENSO WAVE INCORPORATED.\n" +
  mit.slice(mit.indexOf("Permission is hereby granted"));
await writeFile(out + "/THIRD-PARTY-NOTICES.txt", licenses);
await cp("scripts/START-HERE.txt", out + "/START-HERE.txt");
console.log("Built " + out);
