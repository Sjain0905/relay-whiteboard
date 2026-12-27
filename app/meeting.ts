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
  available: boolean;
  update: () => void;
  exchange: (data: RequestData) => Promise<Reply>;
  close: () => void;
};
const serviceError =
  "Couldn’t reach the meeting service. Check your internet or work offline.";
const joinError =
  "Couldn’t join. Check the ID and password and ask the host to keep Relay open.";
const prefix = "relay3-";
async function register(id: string) {
  const peer = new Peer(id, { secure: true, debug: 0 });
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
) {
  const room = generateID();
  const state = new RoomState(board.name, board.template, board.items);
  const key = offline ? null : await keyFor(password, "meeting/" + room);
  const peer = offline ? null : await register(prefix + room);
  let retry = 0,
    connections = 0;
  const session: Session = {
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
      serve(c, key, state, () => {
        connections--;
      });
    });
  }
  return session;
}

async function connect(room: string, key: CryptoKey) {
  const peer = await register("visitor-" + crypto.randomUUID());
  peer.on("connection", (other) => other.close());
  const c = peer.connect(prefix + room, { reliable: true });
  let seq = 0,
    id = "",
    closed = false;
  let pending:
    { resolve: (v: unknown) => void; reject: (e: Error) => void } | undefined;
  function close() {
    if (closed) return;
    closed = true;
    pending?.reject(Error(joinError));
    pending = undefined;
    peer.destroy();
  }
  peer.on("error", (err) => {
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
      close,
      exchange: async (data: RequestData) =>
        response.parse(await request(data)),
    };
  } catch {
    close();
    throw Error(joinError);
  }
}
export async function join(
  displayName: string,
  password: string,
  code: string,
): Promise<Session> {
  const room = normalizeID(code);
  const key = await keyFor(password, "meeting/" + room);
  let channel: Awaited<ReturnType<typeof connect>> | undefined = await connect(
    room,
    key,
  );
  let stopped = false;
  return {
    role: "guest",
    room,
    displayName,
    ...channel.info,
    available: true,
    update: () => {},
    async exchange(data) {
      if (stopped) throw Error(joinError);
      try {
        channel ??= await connect(room, key);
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
