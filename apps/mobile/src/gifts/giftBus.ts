// One place that every gift event goes through, so the room, the Ludo table, profiles and chats all show the same effects.
import type { View } from 'react-native';
type Row = Record<string, any>;
type Listener = (event: Row) => void;
const listeners = new Set<Listener>(); const broadcastListeners = new Set<Listener>();
const seen = new Map<string, number>();

/** Shows a gift (a transaction from the API, a socket event, or a demo event). Repeats of the same transaction are ignored. */
export function showGift(event: Row) {
  const id = event?.id || event?.key; if (!id) return;
  const now = Date.now();
  for (const [k, at] of seen) if (now - at > 60000) seen.delete(k);
  if (seen.has(id)) return; seen.set(id, now);
  listeners.forEach(l => l(event));
}
export function onGift(l: Listener) { listeners.add(l); return () => { listeners.delete(l); }; }
export function showBroadcast(event: Row) { broadcastListeners.forEach(l => l(event)); }
export function onBroadcast(l: Listener) { broadcastListeners.add(l); return () => { broadcastListeners.delete(l); }; }

/** Seats and player avatars register here so a gift can fly to the person who receives it. */
const targets = new Map<string, View>();
export function registerGiftTarget(userId: string | undefined | null) {
  return (node: View | null) => { if (!userId) return; if (node) targets.set(userId, node); else targets.delete(userId); };
}
export function measureGiftTarget(userId: string): Promise<{ x: number; y: number; size: number } | null> {
  const node = targets.get(userId);
  if (!node?.measureInWindow) return Promise.resolve(null);
  return new Promise(resolve => {
    try { node.measureInWindow((x, y, w, h) => resolve(w > 0 ? { x: x + w / 2, y: y + h / 2, size: Math.max(w, h) } : null)); }
    catch { resolve(null); }
    setTimeout(() => resolve(null), 120);
  });
}
