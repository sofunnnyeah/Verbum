// Слой данных: кэш в памяти + сохранение в IndexedDB + события изменений.
import * as DB from './db.js';
import { uid, DAY } from '../core/util.js';
import { emit } from '../core/events.js';
import { setCustomLanguages } from '../domain/languages.js';

export const state = {
  courses: new Map(), categories: new Map(), words: new Map(), progress: new Map(), workouts: new Map(), languages: new Map(), loaded: false,
};
const now = () => Date.now();
const stamp = (o) => { o.updatedAt = now(); if (!o.createdAt) o.createdAt = o.updatedAt; return o; };

export async function loadAll() {
  await DB.openDB();
  const [courses, cats, words, prog, wk, langs] = await Promise.all([
    DB.getAll('courses'), DB.getAll('categories'), DB.getAll('words'), DB.getAll('progress'), DB.getAll('workouts'), DB.getAll('languages'),
  ]);
  state.courses = new Map(courses.map((x) => [x.id, x]));
  state.categories = new Map(cats.map((x) => [x.id, x]));
  state.words = new Map(words.map((x) => [x.id, x]));
  state.progress = new Map(prog.map((x) => [x.id, x]));
  state.workouts = new Map(wk.map((x) => [x.id, x]));
  state.languages = new Map(langs.map((x) => [x.code, x]));
  setCustomLanguages(langs);
  state.loaded = true;
}
/** Перечитать всё из БД (после импорта) */
export async function reload() { await loadAll(); emit('data'); }

async function tomb(store, id) { await DB.put('tombstones', { id: store + ':' + id, store, rid: id, deletedAt: now() }); }
function tombOps(store, ids) { return ids.map((id) => ({ store: 'tombstones', put: { id: store + ':' + id, store, rid: id, deletedAt: now() } })); }

// ---------------- Курсы ----------------
export const courses = () => [...state.courses.values()].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.createdAt - b.createdAt);
export const getCourse = (id) => state.courses.get(id);
export function newCourse(p = {}) {
  return { id: uid(), name: '', emoji: '📚', color: '#4153e8', learnLang: 'de', transLang: 'ru', description: '', customFields: [], order: state.courses.size, ...p };
}
export async function saveCourse(c) {
  stamp(c); await DB.put('courses', c); state.courses.set(c.id, c); emit('data', { store: 'courses' }); return c;
}
export async function deleteCourse(id) {
  const catIds = [...state.categories.values()].filter((c) => c.courseId === id).map((c) => c.id);
  const wordIds = [...state.words.values()].filter((w) => w.courseId === id).map((w) => w.id);
  await removeWords(wordIds, true);
  await DB.delMany('categories', catIds);
  await DB.batch(tombOps('categories', catIds));
  await DB.del('courses', id); await tomb('courses', id);
  catIds.forEach((x) => state.categories.delete(x));
  state.courses.delete(id);
  await gcMedia();
  emit('data', { store: 'courses' });
}

// ---------------- Категории ----------------
export const categoriesOf = (courseId) => [...state.categories.values()].filter((c) => c.courseId === courseId).sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.createdAt - b.createdAt);
export const childrenOf = (courseId, parentId = null) => categoriesOf(courseId).filter((c) => (c.parentId || null) === parentId);
export const getCategory = (id) => state.categories.get(id);
export function newCategory(p = {}) { return { id: uid(), courseId: '', parentId: null, name: '', emoji: '📁', kind: 'category', order: 0, ...p }; }
export async function saveCategory(c) { stamp(c); await DB.put('categories', c); state.categories.set(c.id, c); emit('data', { store: 'categories' }); return c; }
export function descendantIds(catId) {
  const out = [catId]; const stack = [catId];
  while (stack.length) { const p = stack.pop(); for (const c of state.categories.values()) if (c.parentId === p) { out.push(c.id); stack.push(c.id); } }
  return out;
}
export function categoryPath(catId) {
  const out = []; let c = state.categories.get(catId);
  while (c) { out.unshift(c); c = c.parentId ? state.categories.get(c.parentId) : null; }
  return out;
}
export async function deleteCategory(id, { moveTo } = {}) {
  const ids = descendantIds(id);
  const ws = [...state.words.values()].filter((w) => ids.includes(w.categoryId));
  if (moveTo) await moveWords(ws.map((w) => w.id), moveTo.courseId, moveTo.categoryId);
  else await removeWords(ws.map((w) => w.id), true);
  await DB.delMany('categories', ids); await DB.batch(tombOps('categories', ids));
  ids.forEach((x) => state.categories.delete(x));
  await gcMedia();
  emit('data', { store: 'categories' });
}
export async function moveCategory(id, parentId) {
  const c = state.categories.get(id); if (!c) return;
  if (parentId && descendantIds(id).includes(parentId)) throw new Error('Нельзя переместить категорию внутрь самой себя');
  c.parentId = parentId || null; await saveCategory(c);
}

// ---------------- Слова ----------------
export function newWord(p = {}) {
  return {
    id: uid(), courseId: '', categoryId: null, lang: 'de', term: '', translations: [], transLang: 'ru', transcription: '', pos: '', syllables: '',
    definition: '', examples: [], notes: '', tags: [], fields: {}, custom: {}, images: [], audio: [], synonyms: [], antonyms: [], related: [], favorite: false, ...p,
  };
}
export const words = () => [...state.words.values()];
export const getWord = (id) => state.words.get(id);
export const wordsOfCourse = (courseId) => words().filter((w) => w.courseId === courseId);
export function wordsOfCategory(catId, recursive = true) {
  const ids = new Set(recursive ? descendantIds(catId) : [catId]);
  return words().filter((w) => ids.has(w.categoryId));
}
export async function saveWord(w) { stamp(w); await DB.put('words', w); state.words.set(w.id, w); emit('data', { store: 'words' }); return w; }
export async function saveWords(arr) {
  arr.forEach(stamp); await DB.putMany('words', arr); arr.forEach((w) => state.words.set(w.id, w)); emit('data', { store: 'words' });
}
export async function removeWords(ids, silent) {
  if (!ids.length) return;
  const progIds = [];
  for (const id of ids) for (const d of ['f', 'r']) { const k = id + '|' + d; if (state.progress.has(k)) progIds.push(k); }
  await DB.delMany('words', ids); await DB.delMany('progress', progIds);
  await DB.batch(tombOps('words', ids).concat(tombOps('progress', progIds)));
  ids.forEach((id) => state.words.delete(id)); progIds.forEach((k) => state.progress.delete(k));
  if (!silent) { await gcMedia(); emit('data', { store: 'words' }); }
}
export async function moveWords(ids, courseId, categoryId) {
  const arr = ids.map((id) => state.words.get(id)).filter(Boolean);
  arr.forEach((w) => { w.courseId = courseId; w.categoryId = categoryId || null; });
  await saveWords(arr);
}
export async function duplicateWords(ids) {
  const out = [];
  for (const id of ids) {
    const w = state.words.get(id); if (!w) continue;
    const c = JSON.parse(JSON.stringify(w)); c.id = uid(); c.createdAt = 0; c.favorite = w.favorite;
    // копия медиа не нужна — ссылки на те же файлы; при удалении оригинала gcMedia учтёт ссылки
    out.push(c);
  }
  await saveWords(out); return out;
}
export const allTags = () => { const m = new Map(); for (const w of state.words.values()) for (const t of w.tags || []) m.set(t, (m.get(t) || 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1]); };

// ---------------- Прогресс (SRS) ----------------
export const progKey = (wid, dir) => wid + '|' + dir;
export const getProgress = (wid, dir) => state.progress.get(progKey(wid, dir));
export async function saveProgress(p) { p.updatedAt = now(); state.progress.set(p.id, p); await DB.put('progress', p); }
export async function saveProgressMany(arr) { arr.forEach((p) => { p.updatedAt = now(); state.progress.set(p.id, p); }); await DB.putMany('progress', arr); }
export async function resetProgress(wordIds) {
  const keys = []; for (const id of wordIds) for (const d of ['f', 'r']) if (state.progress.has(progKey(id, d))) keys.push(progKey(id, d));
  await DB.delMany('progress', keys); await DB.batch(tombOps('progress', keys)); keys.forEach((k) => state.progress.delete(k)); emit('data', { store: 'progress' });
}

// ---------------- Журналы ----------------
export async function logReview(r) { r.id = r.id || uid(); await DB.put('reviews', r); }
export async function logReviews(arr) { arr.forEach((r) => { r.id = r.id || uid(); }); await DB.putMany('reviews', arr); }
export const getReviews = (from = 0, to = Infinity) => DB.range('reviews', 'ts', from, to === Infinity ? 8.64e15 : to);
export async function saveSession(s) { s.id = s.id || uid(); await DB.put('sessions', s); emit('session', s); return s; }
export const getSessions = () => DB.getAll('sessions');

// ---------------- Тренировки ----------------
export const workouts = () => [...state.workouts.values()].sort((a, b) => a.createdAt - b.createdAt);
export async function saveWorkout(w) { stamp(w); await DB.put('workouts', w); state.workouts.set(w.id, w); emit('data', { store: 'workouts' }); return w; }
export async function deleteWorkout(id) { await DB.del('workouts', id); await tomb('workouts', id); state.workouts.delete(id); emit('data', { store: 'workouts' }); }

// ---------------- Языки пользователя ----------------
export async function saveLanguage(l) { stamp(l); await DB.put('languages', l); state.languages.set(l.code, l); setCustomLanguages([...state.languages.values()]); emit('data', { store: 'languages' }); }
export async function deleteLanguage(code) { await DB.del('languages', code); await tomb('languages', code); state.languages.delete(code); setCustomLanguages([...state.languages.values()]); emit('data', { store: 'languages' }); }

// ---------------- Достижения ----------------
export const getAchievements = () => DB.getAll('achievements');
export async function unlockAchievement(id) { const a = { id, ts: now() }; await DB.put('achievements', a); return a; }

// ---------------- Медиа ----------------
const urlCache = new Map();
export async function addMedia(blob, { kind, name = '', source = '', thumb = null } = {}) {
  const m = { id: uid(), kind: kind || (blob.type.startsWith('audio') ? 'audio' : 'image'), mime: blob.type, blob, thumb, size: blob.size + (thumb ? thumb.size : 0), name, source, createdAt: now(), updatedAt: now() };
  await DB.put('media', m); emit('media'); return m.id;
}
export const getMedia = (id) => DB.get('media', id);
export async function mediaURL(id, thumb = false) {
  if (!id) return '';
  const key = thumb ? id + ':t' : id;
  if (urlCache.has(key)) return urlCache.get(key);
  const m = await DB.get('media', id);
  if (!m) return '';
  const b = thumb && m.thumb ? m.thumb : m.blob;
  const u = URL.createObjectURL(b); urlCache.set(key, u); return u;
}
export function revokeMediaURL(id) { for (const k of [id, id + ':t']) { const u = urlCache.get(k); if (u) { URL.revokeObjectURL(u); urlCache.delete(k); } } }
export async function deleteMedia(id) { revokeMediaURL(id); await DB.del('media', id); await tomb('media', id); emit('media'); }
const keepers = [];
/** Модули (например, музыка) могут объявить медиа, которые нельзя считать «неиспользуемыми» */
export const addMediaKeeper = (fn) => { keepers.push(fn); };
export function usedMediaIds() {
  const s = new Set(); for (const k of keepers) { try { k().forEach((i) => s.add(i)); } catch {} }
  for (const w of state.words.values()) { (w.images || []).forEach((i) => s.add(typeof i === 'string' ? i : i.id)); (w.audio || []).forEach((a) => s.add(a.id)); }
  return s;
}
/** Удаляет медиа, на которые больше никто не ссылается */
export async function gcMedia() {
  const used = usedMediaIds(); const keys = await DB.getAllKeys('media');
  const orphan = keys.filter((k) => !used.has(k));
  for (const k of orphan) { revokeMediaURL(k); }
  await DB.delMany('media', orphan); await DB.batch(tombOps('media', orphan));
  return orphan.length;
}
export async function mediaList() {
  const all = await DB.getAll('media'); const used = usedMediaIds();
  return all.map((m) => ({ id: m.id, kind: m.kind, size: m.size, name: m.name, mime: m.mime, createdAt: m.createdAt, used: used.has(m.id), source: m.source }));
}
