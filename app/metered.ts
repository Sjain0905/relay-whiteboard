import { SignallingClient, type IceServerConfig } from "@metered-ca/realtime";
import bundled from "../metered.json";
import { networkConfig } from "./network";

// Only fetch public data from the release owner's fixed path. This lets an
// extracted copy pick up key activation/rotation without installing an update.
const manifest =
  "https://raw.githubusercontent.com/Sjain0905/relay-whiteboard/main/metered.json";
function publicKey(value: unknown) {
  return typeof value === "string" &&
    /^pk_live_[a-zA-Z0-9_-]{8,256}$/.test(value)
    ? value
    : "";
}
async function currentKey() {
  if (publicKey(bundled.publishableKey)) return bundled.publishableKey;
  try {
    const response = await fetch(manifest, {
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(2200),
    });
    if (response.ok) {
      const data = await response.json();
      if (data.publishableKey === "") return "";
      const key = publicKey(data.publishableKey);
      if (key) return key;
    }
  } catch {
    /* A blocked GitHub host should not prevent meetings. */
  }
  return "";
}

function usableServers(servers: IceServerConfig[]) {
  const result: RTCIceServer[] = [];
  for (const { urls, username, credential } of servers) {
    if (!username || !credential) continue;
    const addresses = [urls].flat().filter((url) => /^turns?:/i.test(url));
    if (!addresses.length) continue;
    try {
      const checked = networkConfig(
        addresses.join(","),
        username,
        credential,
        true,
      );
      result.push(...checked.iceServers!);
    } catch {
      /* Ignore unsupported endpoint groups. */
    }
  }
  return result;
}

// The SDK's welcome event supplies ICE servers without a channel subscription.
// No room ID, password, name or board data is needed for this exchange.
export async function meteredServers(apiKey: string, timeout = 4500) {
  if (!publicKey(apiKey)) return [];
  const client = new SignallingClient({ apiKey, reconnect: false });
  let servers: IceServerConfig[] = [];
  client.once("connected", (event) => {
    servers = event.iceServers ?? [];
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      client.connect(),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, timeout);
      }),
    ]);
    return usableServers(servers);
  } finally {
    clearTimeout(timer);
    void client.close().catch(() => {});
  }
}

export function automatic(config: RTCConfiguration) {
  return !config.iceServers?.some((server) => server.username);
}

export async function resolveNetwork(
  base: RTCConfiguration,
): Promise<RTCConfiguration> {
  if (!automatic(base)) return base;
  const forced = base.iceTransportPolicy === "relay";
  const key = await currentKey();
  if (!key && forced)
    throw Error(
      "Automatic TURN isn’t configured or the provider settings couldn’t be loaded. You can still try a direct connection.",
    );
  try {
    const servers = await meteredServers(key);
    if (servers.length) {
      const config: RTCConfiguration = {
        iceServers: forced ? servers : [...(base.iceServers ?? []), ...servers],
        iceTransportPolicy: forced ? "relay" : "all",
      };
      // Some browser versions reject a whole configuration for one bad URL.
      const probe = new RTCPeerConnection(config);
      probe.close();
      return config;
    }
  } catch {
    /* Default mode always retains a direct path. */
  }
  if (forced)
    throw Error(
      "Metered Open Relay is unavailable. Try again later, enter custom TURN settings or uncheck Require a TURN relay.",
    );
  return base;
}
