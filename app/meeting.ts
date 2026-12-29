import { automatic, resolveNetwork } from "./metered";
import { networkConfig, routeFromStats } from "./network";
import { Peer, type DataConnection } from "peerjs";
import {
  RoomState,
  welcome,
  response,
  type Snapshot,
  type Reply,
  type RequestData,
} from "./state";
import {
  generateID,
  normalizeID,
  keyFor,
  seal,
  open,
  LocalSave,
} from "./storage";

export type Session = {
  role: "host" | "guest" | "solo";
  room: string;
  name: string;
  template: boolean;
  displayName: string;
  password?: string;
  save?: LocalSave;
  routes?: () => Promise<string[]>;
  available: boolean;
  update: () => void;
  exchange: (data: RequestData) => Promise<Reply>;
  close: () => void;
};
const serviceError =
  "Couldn’t reach the meeting service. Check your internet or work offline.";
const joinError =
  "Couldn’t join. Check the ID and password and ask the host to keep Relay open.";
const unreachable =
  "Meeting not found. Check the ID and ask the host to keep this meeting open.";
const blocked =
  "No connection to the host. Try Test relay under Connection options or switch networks.";
async function inspect(c: DataConnection) {
  try {
    return routeFromStats(await c.peerConnection.getStats());
  } catch {
    return "Route unavailable";
  }
}
const prefix = "relay3-";
async function register(
  id: string,
  config: RTCConfiguration = networkConfig(),
) {
  if (typeof RTCPeerConnection === "undefined")
    throw Error(
      "This browser does not support WebRTC. Try a current desktop browser.",
    );
  try {
    const test = new RTCPeerConnection(config);
    test.close();
  } catch {
    throw Error(
      "Could not start WebRTC. Check your browser and connection options.",
    );
  }
  const resolved = await resolveNetwork(config);
  const peer = new Peer(id, { secure: true, debug: 0, config: resolved });
  // PeerJS reads options.config each time it answers a new guest.
  if (id.startsWith(prefix) && automatic(config)) {
    const refresh = async () => {
      try {
        const next = await resolveNetwork(config);
        if (!peer.destroyed && !automatic(next)) peer.options.config = next;
      } catch {
        /* Keep the previous configuration during an outage. */
      }
    };
    const interval = window.setInterval(refresh, 15 * 60_000);
    peer.once("close", () => clearInterval(interval));
  }
  peer.on("call", (call) => call.close());
  return new Promise<Peer>((resolve, reject) => {
    const fail = () => {
      clearTimeout(timer);
      peer.destroy();
      reject(Error(serviceError));
    };
    const timer = setTimeout(fail, 15000);
    peer.once("error", fail);
    peer.once("open", () => {
      clearTimeout(timer);
      peer.off("error", fail);
      resolve(peer);
    });
  });
}

// A fresh challenge binds each encrypted exchange to this connection, direction and sequence.
function serve(
  c: DataConnection,
  key: CryptoKey,
  state: RoomState,
  release: () => void,
) {
  const id = crypto.randomUUID();
  let seq = 0,
    busy = false,
    closed = false;
  const timeout = setTimeout(stop, 20000);
  function stop() {
    if (closed) return;
    closed = true;
    clearTimeout(timeout);
    state.members.delete(id);
    release();
    c.close();
  }
  c.on("close", stop);
  c.on("error", stop);
  c.on("open", () => c.send(id));
  c.on("data", async (data) => {
    if (data instanceof Uint8Array) data = new Uint8Array(data).buffer;
    if (
      closed ||
      busy ||
      !(data instanceof ArrayBuffer) ||
      data.byteLength > 1400000
    )
      return stop();
    busy = true;
    try {
      const input = await open(key, id + "/guest/" + seq, data);
      if (closed) return;
      if (!seq && input !== "join") return stop();
      const result = seq
        ? state.exchange(id, input)
        : { name: state.name, template: state.template };
      const output = await seal(key, id + "/host/" + seq, result);
      clearTimeout(timeout);
      seq++;
      if (!closed) await c.send(output);
    } catch {
      stop();
    } finally {
      busy = false;
    }
  });
}
export async function host(
  displayName: string,
  password: string,
  board: Snapshot,
  offline = false,
  slot?: string,
  config?: RTCConfiguration,
) {
  const room = generateID();
  const state = new RoomState(board.name, board.template, board.items);
  const key = offline ? null : await keyFor(password, "meeting/" + room);
  const peer = offline ? null : await register(prefix + room, config);
  let retry = 0,
    connections = 0;
  const channels = new Set<DataConnection>();
  const session: Session = {
    routes: () => Promise.all([...channels].filter((c) => c.open).map(inspect)),
    role: offline ? "solo" : "host",
    room,
    name: board.name,
    template: board.template,
    displayName,
    password,
    available: true,
    update: () => {},
    exchange: async (data) => state.exchange("host", data),
    close() {
      clearTimeout(retry);
      peer?.destroy();
      if (save.pending) void save.flush();
    },
  };
  const save = (session.save = new LocalSave(
    password,
    () => state.export(),
    () => session.update(),
    slot,
  ));
  state.changed = () => save.schedule();
  save.schedule();
  if (peer && key) {
    peer.on("error", () => {
      if (peer.destroyed || peer.disconnected) {
        session.available = false;
        session.update();
      }
    });
    peer.on("disconnected", () => {
      session.available = false;
      session.update();
      clearTimeout(retry);
      retry = window.setTimeout(() => {
        if (!peer.destroyed && peer.disconnected) peer.reconnect();
      }, 3000);
    });
    peer.on("open", () => {
      session.available = true;
      session.update();
    });
    peer.on("connection", (c) => {
      if (connections >= 100) {
        c.close();
        return;
      }
      connections++;
      channels.add(c);
      serve(c, key, state, () => {
        connections--;
        channels.delete(c);
      });
    });
  }
  return session;
}

async function connect(
  room: string,
  key: CryptoKey,
  config?: RTCConfiguration,
) {
  const peer = await register("visitor-" + crypto.randomUUID(), config);
  peer.on("connection", (other) => other.close());
  const c = peer.connect(prefix + room, { reliable: true });
  let seq = 0,
    id = "",
    closed = false;
  let reason = blocked;
  let pending:
    { resolve: (v: unknown) => void; reject: (e: Error) => void } | undefined;
  function close() {
    if (closed) return;
    closed = true;
    pending?.reject(Error(reason));
    pending = undefined;
    peer.destroy();
  }
  peer.on("error", (err) => {
    if (err.type === "peer-unavailable") reason = unreachable;
    if (!c.open || err.type === "peer-unavailable") close();
  });
  c.on("close", close);
  c.on("error", close);
  async function send(request: unknown) {
    try {
      await c.send(await seal(key, id + "/guest/" + seq, request));
    } catch {
      close();
    }
  }
  c.on("data", async (data) => {
    if (data instanceof Uint8Array) data = new Uint8Array(data).buffer;
    if (!pending) return close();
    if (!id) {
      if (typeof data !== "string" || !/^[-\da-f]{36}$/.test(data))
        return close();
      reason = joinError;
      id = data;
      return send("join");
    }
    try {
      if (!(data instanceof ArrayBuffer) || data.byteLength > 6500000)
        return close();
      const result = await open(key, id + "/host/" + seq, data);
      seq++;
      pending?.resolve(result);
      pending = undefined;
    } catch {
      close();
    }
  });
  function request(data?: RequestData) {
    return new Promise<unknown>((resolve, reject) => {
      if (closed || pending) return reject(Error(joinError));
      const timer = setTimeout(close, 18000);
      pending = {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      };
      if (data) void send(data);
    });
  }
  try {
    const info = welcome.parse(await request());
    return {
      info,
      route: () => inspect(c),
      close,
      exchange: async (data: RequestData) =>
        response.parse(await request(data)),
    };
  } catch {
    close();
    throw Error(reason);
  }
}
export async function join(
  displayName: string,
  password: string,
  code: string,
  config?: RTCConfiguration,
): Promise<Session> {
  const room = normalizeID(code);
  const key = await keyFor(password, "meeting/" + room);
  let channel: Awaited<ReturnType<typeof connect>> | undefined = await connect(
    room,
    key,
    config,
  );
  let stopped = false;
  return {
    role: "guest",
    routes: async () => (channel ? [await channel.route()] : []),
    room,
    displayName,
    ...channel.info,
    available: true,
    update: () => {},
    async exchange(data) {
      if (stopped) throw Error(joinError);
      try {
        channel ??= await connect(room, key, config);
        if (stopped) throw Error(joinError);
        return await channel.exchange(data);
      } catch (e) {
        channel?.close();
        channel = undefined;
        throw e;
      }
    },
    close() {
      stopped = true;
      channel?.close();
    },
  };
}
