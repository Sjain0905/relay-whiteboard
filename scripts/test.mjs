import { fork } from "node:child_process";
import { once } from "node:events";
const env = {
  ...process.env,
  PORT: "18979",
  RELAY_TEST_PORT: "18979",
  DATABASE_URL: "",
  POSTGRES_URL: "",
  LOCAL_STORE: "memory://",
  VERCEL: "",
};
const server = fork("scripts/serve.mjs", [], { env });
try {
  const ready = await Promise.race([
    once(server, "message"),
    once(server, "exit"),
  ]);
  if (ready[0] !== "ready") throw Error("Failed to start test database");
  for (const suite of ["geometry", "rooms", "sync", "release", "client"]) {
    const child = fork("tests/" + suite + ".mjs", [], { env });
    if ((await once(child, "exit"))[0] !== 0) throw Error(suite + " failed");
  }
} finally {
  server.kill();
}
