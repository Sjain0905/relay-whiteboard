// Credentials are session-only. Never pass these options to the room or backup.
export function networkConfig(
  urls = "",
  username = "",
  credential = "",
  relayOnly = false,
): RTCConfiguration {
  const iceServers: RTCIceServer[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
  ];
  if (!urls.trim() && !username && !credential)
    return relayOnly
      ? { iceTransportPolicy: "relay", iceServers: [] }
      : { iceServers };
  const endpoints = urls.trim().split(/[\s,]+/);
  if (
    endpoints.length > 8 ||
    endpoints.some((url) => {
      const match =
        /^turns?:(?:[\w.-]+|\[[0-9a-f:]+\])(?::(\d{1,5}))?(?:\?transport=(?:tcp|udp))?$/i.exec(
          url,
        );
      return (
        !match ||
        (match[1] !== undefined &&
          (Number(match[1]) < 1 || Number(match[1]) > 65535))
      );
    })
  )
    throw Error(
      "Enter a TURN address such as turns:relay.example.org:443?transport=tcp.",
    );
  if (!username.trim() || !credential.trim())
    throw Error(
      "Enter the username and credential provided by your TURN service.",
    );
  const server = {
    urls: endpoints,
    username: username.trim(),
    credential: credential.trim(),
  };
  return {
    iceServers: relayOnly ? [server] : [...iceServers, server],
    iceTransportPolicy: relayOnly ? "relay" : "all",
  };
}
export async function checkRelay(config: RTCConfiguration) {
  if (!config.iceServers?.some((s) => s.username))
    throw Error("Enter your TURN server and credentials first.");
  const pc = new RTCPeerConnection({ ...config, iceTransportPolicy: "relay" });
  let timer = 0;
  try {
    await new Promise<void>((resolve, reject) => {
      const fail = () =>
        reject(
          Error(
            "No relay was reachable. Check the addresses, credential expiry and firewall settings.",
          ),
        );
      timer = window.setTimeout(fail, 12000);
      pc.onicecandidate = ({ candidate }) => {
        if (!candidate) fail();
        else if (
          candidate.type === "relay" ||
          candidate.candidate.includes(" typ relay ")
        )
          resolve();
      };
      pc.createDataChannel("check");
      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .catch(fail);
    });
  } finally {
    clearTimeout(timer);
    pc.close();
  }
}
export function routeFromStats(stats: RTCStatsReport) {
  let id = "";
  stats.forEach((row) => {
    if (row.type === "transport" && row.selectedCandidatePairId)
      id = row.selectedCandidatePairId;
  });
  let route = "Route unavailable";
  stats.forEach((row) => {
    if (
      row.type !== "candidate-pair" ||
      row.state !== "succeeded" ||
      (id ? row.id !== id : !row.nominated)
    )
      return;
    const local = stats.get(row.localCandidateId)?.candidateType,
      remote = stats.get(row.remoteCandidateId)?.candidateType;
    if (local === "relay" || remote === "relay") route = "TURN relay";
    else if (local && remote) route = "Direct";
  });
  return route;
}
