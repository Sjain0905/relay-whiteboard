import { readFile, copyFile, mkdir, rm, mkdtemp } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
const html = await readFile("dist/Relay.html", "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(script);
assert.ok(script.includes("wss://rms.metered.ca"));
assert.match(
  html,
  /connect-src [^;"]*wss:\/\/rms\.metered\.ca [^;"]*metered\.json/,
);
assert.doesNotMatch(script, /sk_live_[a-zA-Z0-9_-]{8,}/);
assert.ok(
  html.includes(
    "sha256-" + createHash("sha256").update(script).digest("base64"),
  ),
);
assert.equal(html.match(/data:font\/woff2;base64,/g)?.length, 3);
assert.doesNotMatch(
  html,
  /\/api\/(room|sync)|node:sqlite|DATABASE_URL|<script src=|src="\/favicon/,
);
const folder = await mkdtemp(join(tmpdir(), "relay-build-"));
try {
  const dest = join(folder, "Relay");
  await mkdir(dest);
  await copyFile("dist/Relay.html", join(dest, "Relay.html"));
  await copyFile("scripts/START-HERE.txt", join(dest, "START-HERE.txt"));
  const out = join(folder, "Relay-Meetings.zip");
  execFileSync(
    "zip",
    ["-X", "-q", out, "Relay/Relay.html", "Relay/START-HERE.txt"],
    { cwd: folder },
  );
  const extracted = execFileSync("unzip", ["-p", out, "Relay/Relay.html"], {
    maxBuffer: 10 * 1024 * 1024,
  });
  assert.equal(extracted.toString(), html);
  await copyFile(out, resolve("dist/Relay-Meetings.zip"));
  console.log(
    "Verified standalone HTML and ZIP",
    createHash("sha256")
      .update(await readFile(out))
      .digest("hex"),
  );
} finally {
  await rm(folder, { recursive: true, force: true });
}
