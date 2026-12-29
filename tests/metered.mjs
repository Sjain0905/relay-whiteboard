import assert from "node:assert/strict";
import { relay } from "./helpers.mjs";

// Exercise the installed Metered SDK and substitute only the network and browser.
const { networkConfig, resolveNetwork, meteredServers } = relay;
const direct = networkConfig(),
  forced = networkConfig("", "", "", true);
const apiKey = "pk_live_fixture_only";
let calls = 0,
  sockets = 0,
  closed = 0,
  sent = 0,
  stall = false,
  socketUrl;
let value = apiKey;
const turn = {
  urls: ["turn:example.org:3478", "turns:example.org:443?transport=tcp"],
  username: "fixture",
  credential: "temporary",
};
let iceServers = [{ urls: "stun:example.org" }, turn];
globalThis.fetch = async (url, options) => {
  calls++;
  assert.equal(options.credentials, "omit");
  assert.ok(url.endsWith("/main/metered.json"));
  return Response.json({ publishableKey: value });
};
globalThis.WebSocket = class extends EventTarget {
  readyState = 1;
  constructor(url) {
    super();
    sockets++;
    socketUrl = new URL(url);
    if (!stall)
      queueMicrotask(() => {
        this.dispatchEvent(new Event("open"));
        this.dispatchEvent(
          new MessageEvent("message", {
            data: JSON.stringify({
              type: "welcome",
              peerId: "fixture",
              expiresAt: null,
              serverTime: Date.now(),
              maxMessageSize: 65536,
              metadata: { iceServers },
            }),
          }),
        );
      });
  }
  send() {
    sent++;
  }
  close() {
    if (this.readyState === 3) return;
    closed++;
    this.readyState = 3;
    this.dispatchEvent(
      Object.assign(new Event("close"), { code: 1000, reason: "" }),
    );
  }
};
globalThis.RTCPeerConnection = class {
  close() {}
};
const custom = networkConfig("turn:override.example.org", "test", "temp");
assert.equal(await resolveNetwork(custom), custom);
assert.equal(calls, 0);
assert.deepEqual((await resolveNetwork(direct)).iceServers, [
  ...direct.iceServers,
  turn,
]);
assert.equal(socketUrl.origin, "wss://rms.metered.ca");
assert.equal(socketUrl.searchParams.get("key"), apiKey);
assert.deepEqual(await resolveNetwork(forced), {
  iceServers: [turn],
  iceTransportPolicy: "relay",
});
assert.equal(sent, 0);
assert.equal(closed, 2);
iceServers = [{ ...turn, urls: "https://invalid.example.org" }];
assert.equal(await resolveNetwork(direct), direct);
await assert.rejects(resolveNetwork(forced), /unavailable/);
value = "";
const before = sockets;
assert.equal(await resolveNetwork(direct), direct);
await assert.rejects(resolveNetwork(forced), /configured/);
assert.deepEqual(await meteredServers("sk_live_secret"), []);
assert.equal(sockets, before);
stall = true;
assert.deepEqual(await meteredServers(apiKey, 25), []);
assert.equal(sockets, closed);
console.log(
  "PASS Metered SDK with simulated welcome, automatic and forced TURN, manual override, invalid response, timeouts and socket cleanup",
);
