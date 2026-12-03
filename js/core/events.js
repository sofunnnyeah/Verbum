const map = new Map();
export function on(evt, fn) {
  if (!map.has(evt)) map.set(evt, new Set());
  map.get(evt).add(fn);
  return () => map.get(evt)?.delete(fn);
}
export function emit(evt, data) {
  for (const fn of [...(map.get(evt) || [])]) { try { fn(data); } catch (e) { console.error('[events]', evt, e); } }
}
