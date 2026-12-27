import { snapshot, type Snapshot } from "./state";
const encoder = new TextEncoder(),
  decoder = new TextDecoder();
export const generateID = () =>
  Array.from(
    crypto.getRandomValues(new Uint8Array(12)),
    (n) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[n % 32],
  ).join("");
export const displayID = (id: string) => id.replace(/(.{4})(?=.)/g, "$1-");
export function normalizeID(input: string) {
  const id = input.replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-HJ-NP-Z2-9]{12}$/.test(id))
    throw Error("Enter the 12 characters of the meeting ID.");
  return id;
}
export async function keyFor(password: string, context: string) {
  if (!crypto.subtle)
    throw Error(
      "Open the extracted HTML in a current browser that supports Web Crypto.",
    );
  const source = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      iterations: 600000,
      salt: encoder.encode("Relay-3/" + context),
    },
    source,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function seal(key: CryptoKey, context: string, data: unknown) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(context) },
    key,
    encoder.encode(JSON.stringify(data)),
  );
  const bytes = new Uint8Array(iv.length + encrypted.byteLength);
  bytes.set(iv);
  bytes.set(new Uint8Array(encrypted), iv.length);
  return bytes.buffer;
}
export async function open(key: CryptoKey, context: string, data: ArrayBuffer) {
  if (!(data instanceof ArrayBuffer) || data.byteLength < 28)
    throw Error("Invalid data");
  const decrypted = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: data.slice(0, 12),
      additionalData: encoder.encode(context),
    },
    key,
    data.slice(12),
  );
  return JSON.parse(decoder.decode(decrypted));
}
const prefix = "relay3-save-";
export function recent() {
  try {
    return Object.keys(localStorage)
      .filter((k) => k.startsWith(prefix))
      .map((k) => ({ key: k, time: Number(localStorage.getItem("time-" + k)) }))
      .sort((a, b) => b.time - a.time);
  } catch {
    return [];
  }
}
export async function restore(text: string, password: string) {
  try {
    const { format, salt, body } = JSON.parse(text);
    if (
      format !== "relay-3" ||
      !/^\w{12}$/.test(salt) ||
      typeof body !== "string"
    )
      throw Error();
    const key = await keyFor(password, "file/" + salt);
    const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
    return snapshot.parse(await open(key, "snapshot", bytes.buffer));
  } catch {
    throw Error("Could not open this backup. Check the file and password.");
  }
}
export class LocalSave {
  timer = 0;
  pending = false;
  failed = false;
  generation = 0;
  salt = generateID();
  key: Promise<CryptoKey>;
  constructor(
    password: string,
    public get: () => Snapshot,
    public update: () => void,
    public slot = prefix + crypto.randomUUID(),
  ) {
    this.key = keyFor(password, "file/" + this.salt);
  }
  async text() {
    const bytes = new Uint8Array(
      await seal(await this.key, "snapshot", this.get()),
    );
    let raw = "";
    for (let i = 0; i < bytes.length; i += 16384)
      raw += String.fromCharCode(...bytes.subarray(i, i + 16384));
    return JSON.stringify({
      format: "relay-3",
      salt: this.salt,
      body: btoa(raw),
    });
  }
  schedule() {
    this.pending = true;
    this.update();
    if (!this.timer) this.timer = window.setTimeout(() => this.flush(), 400);
  }
  async flush() {
    clearTimeout(this.timer);
    this.timer = 0;
    const generation = ++this.generation;
    try {
      const text = await this.text();
      if (generation !== this.generation) return;
      localStorage.setItem(this.slot, text);
      localStorage.setItem("time-" + this.slot, String(Date.now()));
      this.failed = false;
    } catch {
      this.failed = true;
    } finally {
      if (generation === this.generation) {
        this.pending = !!this.timer;
        this.update();
      }
    }
  }
  async download() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([await this.text()], { type: "application/octet-stream" }),
    );
    link.download = "Relay-" + new Date().toISOString().slice(0, 10) + ".relay";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 15000);
  }
}
