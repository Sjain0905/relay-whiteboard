import { useState } from "react";
import {
  Eye,
  EyeOff,
  PenTool,
  LockKeyhole,
  LoaderCircle,
  Zap,
  ArrowRight,
  PencilLine,
} from "lucide-react";
import { host, join, type Session } from "./meeting";
import { ConnectionOptions, getNetworkOptions } from "./connection";
import { recent, restore } from "./storage";

export function RoomGate({ enter }: { enter: (session: Session) => void }) {
  const [mode, setMode] = useState("Create room");
  const joining = mode === "Join room";
  const [display, setDisplay] = useState(() => {
    try {
      return localStorage.getItem("relay-name") || "";
    } catch {
      return "";
    }
  });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [source, setSource] = useState("");
  const [offline, setOffline] = useState(false);
  const [saves] = useState(recent);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    const name = display.trim();
    const password = String(data.get("password"));
    const title = String(data.get("title") || "").trim() || "Untitled board";
    setBusy(true);
    setError("");
    try {
      if (!crypto.subtle || !crypto.randomUUID)
        throw Error(
          "Open Relay.html in a current desktop browser with Web Crypto.",
        );
      if (!name) throw Error("Enter a display name.");
      if (password.trim().length < 10)
        throw Error("Use at least 10 characters for your password.");
      const config = offline ? undefined : getNetworkOptions(data);
      let session: Session;
      if (joining)
        session = await join(name, password, String(data.get("id")), config);
      else {
        let board = {
          name: title,
          template: data.has("template"),
          items: [],
        } as import("./state").Snapshot;
        if (source) {
          const file = data.get("backup");
          if (file instanceof File && file.size > 20000000)
            throw Error("This file exceeds the 20 MB import limit.");
          const text =
            source === "file"
              ? (file as File).text()
              : localStorage.getItem(source);
          board = await restore((await text) || "", password);
        }
        session = await host(
          name,
          password,
          board,
          offline,
          source && source !== "file" ? source : undefined,
          config,
        );
      }
      try {
        localStorage.setItem("relay-name", name);
      } catch {}
      enter(session);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Couldn’t open the board. Please try again.",
      );
      setBusy(false);
    }
  }
  return (
    <main className="lobby">
      <div className="roomWrap">
        <div className="entry">
          <div className="roomCard">
            <div className="nib">
              <PenTool size={27} />
            </div>
            <h1>Relay</h1>
            <p>Sketch together, wherever you are.</p>
            <div className="tabs" role="group" aria-label="Meeting options">
              {["Create room", "Join room"].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  disabled={busy}
                  aria-pressed={mode === tab}
                  onClick={() => {
                    setMode(tab);
                    setError("");
                    setShow(false);
                    setSource("");
                    setOffline(false);
                  }}
                >
                  {tab}
                </button>
              ))}
            </div>
            <form onSubmit={submit} key={mode}>
              <fieldset disabled={busy}>
                <label>
                  Your name
                  <input
                    value={display}
                    onChange={(e) => setDisplay(e.target.value)}
                    placeholder="e.g. Swayam"
                    autoComplete="nickname"
                    maxLength={32}
                    required
                  />
                </label>
                {joining && (
                  <label>
                    Meeting ID
                    <input
                      name="id"
                      autoCapitalize="characters"
                      autoComplete="off"
                      placeholder="ABCD-EFGH-JKLM"
                      required
                      maxLength={35}
                    />
                  </label>
                )}
                <label htmlFor="password">
                  {joining
                    ? "Room password"
                    : source
                      ? "Backup password"
                      : "Set a password"}
                </label>
                <div className="password">
                  <input
                    name="password"
                    id="password"
                    autoComplete="off"
                    type={show ? "text" : "password"}
                    placeholder={
                      joining || source
                        ? "Enter password"
                        : "At least 10 characters"
                    }
                    minLength={10}
                    maxLength={128}
                    required
                  />
                  <button
                    type="button"
                    aria-label={show ? "Hide password" : "Show password"}
                    onClick={() => setShow(!show)}
                  >
                    {show ? <EyeOff /> : <Eye />}
                  </button>
                </div>
                {!joining && (
                  <details>
                    <summary>
                      {source
                        ? "Reopen a saved board"
                        : "Board options & saved boards"}
                    </summary>
                    <label>
                      Start from
                      <select
                        value={source}
                        onChange={(e) => setSource(e.target.value)}
                      >
                        <option value="">New board</option>
                        <option value="file">Open a .relay file</option>
                        {saves.map((s) => (
                          <option key={s.key} value={s.key}>
                            Saved {new Date(s.time).toLocaleString()}
                          </option>
                        ))}
                      </select>
                    </label>
                    {source === "file" && (
                      <label>
                        Encrypted backup
                        <input
                          type="file"
                          name="backup"
                          accept=".relay"
                          required
                        />
                      </label>
                    )}
                    {!source && (
                      <>
                        <label>
                          Board name
                          <input
                            name="title"
                            maxLength={60}
                            placeholder="Untitled board"
                          />
                        </label>
                        <label className="template">
                          <input name="template" type="checkbox" />
                          Use the project kickoff template
                        </label>
                      </>
                    )}
                    <label className="template">
                      <input
                        type="checkbox"
                        checked={offline}
                        onChange={(e) => setOffline(e.target.checked)}
                      />
                      Work offline by myself
                    </label>
                  </details>
                )}
                {!offline && <ConnectionOptions />}
                <p className="tip">
                  {joining
                    ? "Use the ID and password from your host. Keep this tab open during the meeting."
                    : offline
                      ? "Only you can access this board. Save an editable backup from the board menu."
                      : "Share the meeting ID and password with your guests. Keep this tab open while you draw together."}
                </p>
                {error && (
                  <div className="roomError" role="alert">
                    {error}
                  </div>
                )}
                <button className="primary full" type="submit">
                  {busy ? (
                    <>
                      <LoaderCircle className="spin" />
                      Opening…
                    </>
                  ) : (
                    <>
                      {joining
                        ? "Join room"
                        : offline
                          ? "Open offline"
                          : "Create & Enter"}
                      <ArrowRight />
                    </>
                  )}
                </button>
              </fieldset>
            </form>
          </div>
          <div className="features">
            {(
              [
                [PencilLine, "Freehand tools"],
                [Zap, "Live edits"],
                [LockKeyhole, "Private rooms"],
              ] as const
            ).map(([Icon, text]) => (
              <div key={String(text)}>
                <Icon size={17} />
                {String(text)}
              </div>
            ))}
          </div>
          <footer>No sign-up needed · Boards saved on the host’s device</footer>
        </div>
      </div>
    </main>
  );
}
