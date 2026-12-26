import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = await mkdtemp(join(tmpdir(), "relay-restart-"));
const env = {
  ...process.env, PORT: "18980", LOCAL_STORE: dir,
  DATABASE_URL: "", POSTGRES_URL: "", VERCEL: "",
};
let server;
async function start() {
  server = fork("scripts/serve.mjs", [], {env});
  const ready = await Promise.race([once(server, "message"), once(server,"exit")]);
  assert.equal(ready[0],"ready");
}
async function stop() {
  if (!server || server.exitCode !== null) return;
  const result = once(server,"exit");
  server.kill();
  assert.equal((await result)[0], 0);
}
async function post(path, body) {
  const r = await fetch("http://127.0.0.1:18980/api/"+path, {
    method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)
  });
  assert.equal(r.status, 200);
  return r.json();
}
try {
  const identity = {name:crypto.randomUUID(), password:crypto.randomUUID()};
  await start();
  const {room,pass} = await post("room",{mode:"create",...identity});
  const edit = ["memo",{id:"memo",kind:"note",color:"#fedb00",x:8,y:2,w:90,h:100,z:1,text:"See you tomorrow"}];
  await post("sync",{room,pass,client:"creator",changes:[edit],rev:0});
  await stop();
  await start();
  assert.equal((await post("room",{room,pass,mode:"resume"})).room,room);
  const guest = await post("room",{...identity,mode:"join"});
  const state = await post("sync",{room,pass:guest.pass,client:"guest",changes:[],rev:0});
  assert.deepEqual(state.changes,[edit]);
  console.log("PASS board content, access and rejoin after a full server restart");
} finally {
  await stop();
  await rm(dir,{recursive:true,force:true});
}
