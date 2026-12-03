// Низкоуровневая обёртка над IndexedDB.
const DB_NAME = 'verbum';
const DB_VER = 1;
export const STORES = {
  courses: { keyPath: 'id' },
  categories: { keyPath: 'id', indexes: ['courseId'] },
  words: { keyPath: 'id', indexes: ['courseId', 'categoryId'] },
  media: { keyPath: 'id' },
  progress: { keyPath: 'id', indexes: ['wordId', 'due'] },
  reviews: { keyPath: 'id', indexes: ['ts', 'wordId'] },
  sessions: { keyPath: 'id', indexes: ['start'] },
  workouts: { keyPath: 'id' },
  languages: { keyPath: 'code' },
  achievements: { keyPath: 'id' },
  tombstones: { keyPath: 'id' },
  kv: { keyPath: 'key' },
};

let dbp = null;
export function openDB() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, DB_VER);
    r.onupgradeneeded = () => {
      const db = r.result;
      for (const [name, def] of Object.entries(STORES)) {
        const os = db.objectStoreNames.contains(name) ? r.transaction.objectStore(name) : db.createObjectStore(name, { keyPath: def.keyPath });
        for (const ix of def.indexes || []) if (!os.indexNames.contains(ix)) os.createIndex(ix, ix);
      }
    };
    r.onsuccess = () => {
      const db = r.result;
      db.onversionchange = () => { db.close(); dbp = null; };
      resolve(db);
    };
    r.onerror = () => reject(r.error);
    r.onblocked = () => reject(new Error('База данных заблокирована другой вкладкой. Закройте её и обновите страницу.'));
  });
  return dbp;
}

const wrap = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
const done = (t) => new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('transaction aborted')); });

export async function get(store, key) { const db = await openDB(); return wrap(db.transaction(store).objectStore(store).get(key)); }
export async function getAll(store) { const db = await openDB(); return wrap(db.transaction(store).objectStore(store).getAll()); }
export async function getAllKeys(store) { const db = await openDB(); return wrap(db.transaction(store).objectStore(store).getAllKeys()); }
export async function count(store) { const db = await openDB(); return wrap(db.transaction(store).objectStore(store).count()); }
export async function byIndex(store, index, key) { const db = await openDB(); return wrap(db.transaction(store).objectStore(store).index(index).getAll(key)); }
export async function range(store, index, lo, hi) {
  const db = await openDB();
  return wrap(db.transaction(store).objectStore(store).index(index).getAll(IDBKeyRange.bound(lo, hi)));
}
export async function put(store, obj) { const db = await openDB(); const t = db.transaction(store, 'readwrite'); t.objectStore(store).put(obj); await done(t); return obj; }
export async function putMany(store, arr) {
  if (!arr.length) return;
  const db = await openDB(); const t = db.transaction(store, 'readwrite'); const os = t.objectStore(store);
  for (const o of arr) os.put(o);
  await done(t);
}
export async function del(store, key) { const db = await openDB(); const t = db.transaction(store, 'readwrite'); t.objectStore(store).delete(key); await done(t); }
export async function delMany(store, keys) {
  if (!keys.length) return;
  const db = await openDB(); const t = db.transaction(store, 'readwrite'); const os = t.objectStore(store);
  for (const k of keys) os.delete(k);
  await done(t);
}
export async function clearStore(store) { const db = await openDB(); const t = db.transaction(store, 'readwrite'); t.objectStore(store).clear(); await done(t); }
/** Несколько операций в одной транзакции: ops = [{store, put|del}] */
export async function batch(ops) {
  if (!ops.length) return;
  const db = await openDB();
  const names = [...new Set(ops.map((o) => o.store))];
  const t = db.transaction(names, 'readwrite');
  for (const o of ops) { const os = t.objectStore(o.store); if (o.del !== undefined) os.delete(o.del); else os.put(o.put); }
  await done(t);
}
export async function iterate(store, fn) {
  const db = await openDB();
  return new Promise((res, rej) => {
    const r = db.transaction(store).objectStore(store).openCursor();
    r.onsuccess = () => { const c = r.result; if (!c) return res(); fn(c.value); c.continue(); };
    r.onerror = () => rej(r.error);
  });
}
