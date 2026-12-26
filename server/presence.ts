// Ephemeral positions never go to disk. Each browser tab owns its own cursor.
type Entry = { owner: string; seen: number; peer: object };
const rooms = new Map<string, Map<string, Entry>>();
function prune(room: string, now: number) {
  const list = rooms.get(room);
  if (!list) return;
  for (const [key, p] of list) if (p.seen < now - 14000) list.delete(key);
  if (!list.size) rooms.delete(room);
}
setInterval(() => {
  for (const room of rooms.keys()) prune(room, Date.now());
}, 15000).unref();
export function remove(room: string, owner: string, client?: string) {
  const list = rooms.get(room);
  if (!list) return;
  for (const [id, p] of list)
    if (p.owner === owner && (!client || client === id)) list.delete(id);
  if (!list.size) rooms.delete(room);
}
export function roster(
  room: string,
  owner: string,
  client: string,
  person?: object,
) {
  const now = Date.now();
  prune(room, now);
  const list = rooms.get(room) ?? new Map<string, Entry>();
  const current = list.get(client);
  if (person && (!current || current.owner === owner)) {
    if (!current && list.size >= 1024) list.delete(list.keys().next().value!);
    list.delete(client);
    list.set(client, { owner, seen: now, peer: { id: client, ...person } });
    rooms.set(room, list);
  }
  const peers: object[] = [];
  const count = list.size - (list.has(client) ? 1 : 0);
  for (const [id, p] of list) if (id !== client) peers.push(p.peer);
  return { peers: peers.slice(-100), totalPeers: count };
}
