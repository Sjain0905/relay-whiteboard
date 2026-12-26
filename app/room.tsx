import { useState, useEffect } from "react";
import {
  Eye,
  EyeOff,
  LockKeyhole,
  LoaderCircle,
  Check,
  CloudCheck,
} from "lucide-react";
import { Artwork, Defs } from "./art";
import { sample, isHost, networkAddress } from "./board";

export type Session = {
  room: string;
  name: string;
  pass: string;
  template: number;
};
export const sessionKey = (room: string) => "relay-pass:" + room;
export async function access(body: object): Promise<Session> {
  const r = await fetch("/api/room", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const out = (await r.json()) as Session & { error?: string };
  if (!r.ok)
    throw new Error(
      out.error || "The board is locked. Enter the password to rejoin.",
    );
  return out;
}
function Background() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    Promise.all([
      document.fonts.load("25px Notes"),
      document.fonts.load("46px Heading"),
    ]).then(() => setReady(true));
  }, []);
  const notes = sample().filter((i) => i.kind === "note");
  return (
    <svg className="sketches" aria-hidden="true" viewBox="-590 -310 1180 620">
      <Defs />
      {notes.map((o, i) => (
        <g
          key={i}
          transform={`translate(${[-456, 446, -417, 464][i]} ${[-147, -166, 161, 147][i]}) scale(.95)`}
        >
          <Artwork
            o={{
              ...o,
              x: -96,
              y: -90,
              rot: [-9, 8, 6, -6][i],
              text: [
                "Map the user\njourney",
                "Explore new\nideas",
                "Build a\nprototype",
                "Test on\nmobile",
              ][i],
            }}
            edit={false}
            fonts={ready}
          />
        </g>
      ))}
      <g
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        stroke="#28262e"
      >
        <path d="M-231 -68C-290 -71 -247 -152 -343 -149m14 -9 -15 9 15 9M-310 146C-257 140 -297 62 -229 61m-15 -9 16 9 -15 9M232 -49C283 -42 244 -163 338 -155m-16 -10 16 10 -16 7M354 141C275 137 307 70 231 71m15 -9 -16 9 14 9" />
        <path
          stroke="#fc6124"
          strokeWidth="4.5"
          d="M-340 -225l15 -19m-5 34 25 -8m-48 -17 4 -23 M357 208l-22 9m33 -1 -16 23m31 -16 -5 24"
        />
      </g>
    </svg>
  );
}
export function RoomGate({
  enter,
  invite,
  expired = false,
}: {
  enter: (s: Session) => void;
  invite: string;
  expired?: boolean;
}) {
  const host = isHost();
  const [create, setCreate] = useState(!invite && host),
    [reveal, setReveal] = useState(false),
    [error, message] = useState(""),
    [busy, wait] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    message("");
    wait(true);
    try {
      const session = await access({
        mode: create ? "create" : "join",
        name: data.get("name") || undefined,
        password: data.get("password"),
        template: data.has("template"),
        room: invite || undefined,
      });
      enter(session);
    } catch (e) {
      message(
        e instanceof Error &&
          !["TimeoutError", "TypeError", "SyntaxError"].includes(e.name)
          ? e.message
          : "Couldn’t reach the board. Check your connection and retry.",
      );
      wait(false);
    }
  }
  return (
    <main className="lobby">
      <Background />
      <div className="roomWrap">
        <section className="roomCard">
          <h1>
            <img src="/favicon.svg" alt="" />
            Relay
          </h1>
          <p>
            {invite
              ? expired
                ? "Session expired. Unlock your board to continue."
                : "Enter the room password to join."
              : host
                ? "A private whiteboard for your team."
                : "Join a board on this network."}
          </p>
          {!invite && host && (
            <div className="tabs">
              {[true, false].map((v) => (
                <button
                  key={String(v)}
                  disabled={busy}
                  aria-pressed={v === create}
                  onClick={() => {
                    setCreate(v);
                    message("");
                    setReveal(false);
                  }}
                >
                  {v ? "Create board" : "Join board"}
                </button>
              ))}
            </div>
          )}
          {!host && networkAddress().startsWith("http:") && (
            <div className="networkHint">
              Use a unique room password. This local HTTP connection is
              unencrypted.
            </div>
          )}
          <form onSubmit={submit}>
            {!invite && (
              <label>
                Board name
                <input
                  required
                  name="name"
                  maxLength={60}
                  autoComplete="off"
                  placeholder="Project kickoff"
                />
              </label>
            )}
            <label htmlFor="password">Room password</label>
            <div className="password">
              <input
                id="password"
                name="password"
                type={reveal ? "text" : "password"}
                autoComplete={create ? "new-password" : "current-password"}
                placeholder={
                  create ? "At least 8 characters" : "Enter password"
                }
                minLength={8}
                maxLength={160}
                required
              />
              <button
                type="button"
                aria-label={reveal ? "Hide password" : "Show password"}
                onClick={() => setReveal(!reveal)}
              >
                {reveal ? <EyeOff /> : <Eye />}
              </button>
            </div>
            {create && (
              <label className="template">
                <input type="checkbox" name="template" />
                Start with a sample brainstorm
              </label>
            )}
            {error && (
              <div className="roomError" role="alert">
                {error}
              </div>
            )}
            <button className="primary full" disabled={busy}>
              {busy ? <LoaderCircle className="spin" /> : <LockKeyhole />}
              {create ? "Create private board" : "Join board"}
            </button>
          </form>
          {invite && !expired && <a href="/">Join a different board</a>}
          <div className="reassure">
            <CloudCheck /> Saved on host <span />{" "}
            {networkAddress()
              ? networkAddress().startsWith("https:")
                ? "Local HTTPS"
                : "Local HTTP"
              : "This device only"}
          </div>
        </section>
      </div>
    </main>
  );
}
