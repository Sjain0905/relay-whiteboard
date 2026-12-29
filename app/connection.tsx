import { resolveNetwork } from "./metered";
import { useState } from "react";
import { networkConfig, checkRelay } from "./network";

export function getNetworkOptions(data: FormData) {
  return networkConfig(
    String(data.get("turnUrls") || ""),
    String(data.get("turnUser") || ""),
    String(data.get("turnCredential") || ""),
    data.has("relayOnly"),
  );
}
export function ConnectionOptions() {
  const [report, setReport] = useState("");
  const [checking, setChecking] = useState(false);
  return (
    <details onChange={() => setReport("")}>
      <summary>Connection options</summary>
      <p className="tip">
        Leave these fields blank for automatic connections. Relay tries a direct
        path and uses Metered Open Relay when available. You can override it
        with temporary TURN credentials for this tab. Never enter an API key or
        your meeting password here.
      </p>
      <label>
        TURN server URLs
        <input
          name="turnUrls"
          autoComplete="off"
          spellCheck={false}
          placeholder="turns:relay.example.org:443?transport=tcp"
          maxLength={1600}
        />
      </label>
      <label>
        TURN username
        <input name="turnUser" autoComplete="off" maxLength={512} />
      </label>
      <label>
        TURN credential
        <input
          name="turnCredential"
          type="password"
          autoComplete="off"
          maxLength={1024}
        />
      </label>
      <label className="template">
        <input type="checkbox" name="relayOnly" />
        Require a TURN relay
      </label>
      <button
        className="full"
        type="button"
        disabled={checking}
        onClick={async (e) => {
          setChecking(true);
          setReport("");
          try {
            const config = getNetworkOptions(
              new FormData(e.currentTarget.form!),
            );
            const resolved = await resolveNetwork({
              ...config,
              iceTransportPolicy: "relay",
            });
            await checkRelay(resolved);
            setReport(
              "Relay reachable. Join a meeting to test both directions.",
            );
          } catch (err) {
            setReport(
              err instanceof Error
                ? err.message
                : "Couldn’t reach this TURN server.",
            );
          } finally {
            setChecking(false);
          }
        }}
      >
        {checking ? "Checking…" : "Test relay"}
      </button>
      {report && (
        <p className="tip" role="status">
          {report}
        </p>
      )}
    </details>
  );
}
