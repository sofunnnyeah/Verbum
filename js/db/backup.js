// Резервные копии, экспорт/импорт курсов, слияние данных с разных устройств, автобэкап в папку.
import * as DB from './db.js';
import * as D from './data.js';
import { uid, dayKey } from '../core/util.js';
import { settings, setSetting, flushSettings } from '../core/settings.js';

const MAGIC = 'VERBUM01';
const enc = new TextEncoder(), dec = new TextDecoder();
const SYNC_STORES = ['courses', 'categories', 'words', 'progress', 'workouts', 'languages', 'achievements'];
const LOG_STORES = ['reviews', 'sessions'];

export function deviceId() { let d = localStorage.getItem('verbum.device'); if (!d) { d = uid(); localStorage.setItem('verbum.device', d); } return d; }

/** Собирает файл .verbum. opts: {courseIds, history, settings, progress} */
export async function buildBackup(opts = {}) {
  const { courseIds = null, history = true, withSettings = true, progress = true } = opts;
  const data = {};
  let courses = await DB.getAll('courses'); let cats = await DB.getAll('categories'); let words = await DB.getAll('words');
  if (courseIds) { const set = new Set(courseIds); courses = courses.filter((c) => set.has(c.id)); cats = cats.filter((c) => set.has(c.courseId)); words = words.filter((w) => set.has(w.courseId)); }
  data.courses = courses; data.categories = cats; data.words = words;
  const wid = new Set(words.map((w) => w.id));
  data.progress = progress ? (await DB.getAll('progress')).filter((p) => wid.has(p.wordId)) : [];
  data.workouts = courseIds ? [] : await DB.getAll('workouts');
  data.languages = await DB.getAll('languages');
  data.achievements = courseIds ? [] : await DB.getAll('achievements');
  data.tombstones = courseIds ? [] : await DB.getAll('tombstones');
  if (history && !courseIds) for (const s of LOG_STORES) data[s] = await DB.getAll(s); else for (const s of LOG_STORES) data[s] = [];
  if (withSettings && !courseIds) data.settings = settings();
  // медиа: только используемые (при экспорте курса) или все
  const used = new Set(); for (const w of words) { (w.images || []).forEach((i) => used.add(i)); (w.audio || []).forEach((a) => used.add(a.id)); }
  const mediaIds = (await DB.getAllKeys('media')).filter((k) => !courseIds || used.has(k));
  const parts = []; const index = []; let off = 0;
  for (const id of mediaIds) {
    const m = await DB.get('media', id); if (!m) continue;
    const e = { id: m.id, kind: m.kind, mime: m.mime, name: m.name, source: m.source, createdAt: m.createdAt, updatedAt: m.updatedAt, offset: off, length: m.blob.size };
    parts.push(m.blob); off += m.blob.size;
    if (m.thumb) { e.thumbOffset = off; e.thumbLength = m.thumb.size; e.thumbMime = m.thumb.type; parts.push(m.thumb); off += m.thumb.size; }
    index.push(e);
  }
  const header = enc.encode(JSON.stringify({ app: 'verbum', version: 1, exportedAt: Date.now(), device: deviceId(), scope: courseIds ? 'course' : 'all', data, media: index }));
  const len = new Uint8Array(4); new DataView(len.buffer).setUint32(0, header.length, true);
  return new Blob([enc.encode(MAGIC), len, header, ...parts], { type: 'application/octet-stream' });
}
export const backupFileName = (prefix = 'verbum') => `${prefix}-${dayKey()}.verbum`;

export async function parseBackup(file) {
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (dec.decode(head.slice(0, 8)) !== MAGIC) {
    // допускаем обычный JSON (на всякий случай)
    try { const j = JSON.parse(await file.text()); if (j?.data) return { header: j, base: 0, file, plainJson: true }; } catch {}
    throw new Error('Это не файл резервной копии Verbum (.verbum)');
  }
  const hl = new DataView(head.buffer).getUint32(8, true);
  const header = JSON.parse(dec.decode(new Uint8Array(await file.slice(12, 12 + hl).arrayBuffer())));
  if (header.app !== 'verbum') throw new Error('Неизвестный формат файла');
  return { header, base: 12 + hl, file };
}
export function previewBackup(parsed) {
  const d = parsed.header.data;
  return { courses: d.courses?.length || 0, words: d.words?.length || 0, media: parsed.header.media?.length || 0, exportedAt: parsed.header.exportedAt, device: parsed.header.device, scope: parsed.header.scope, reviews: d.reviews?.length || 0 };
}

/**
 * Импорт. mode: 'merge' — слияние по времени изменения (безопасно для синхронизации), 'replace' — полная замена.
 * @returns {added, updated, removed, skipped}
 */
export async function importBackup(parsed, { mode = 'merge', withSettings = false, newIds = false } = {}) {
  const { header, base, file } = parsed; const d = header.data;
  const stat = { added: 0, updated: 0, removed: 0, skipped: 0 };
  if (mode === 'replace') {
    for (const s of [...SYNC_STORES, ...LOG_STORES, 'media', 'tombstones']) await DB.clearStore(s);
  }
  const localTombs = new Map((await DB.getAll('tombstones')).map((t) => [t.id, t]));
  const inTombs = d.tombstones || [];

  // импорт курса «как новый» (чтобы не перезаписать исходный)
  if (newIds) return importAsNew(parsed, stat);

  // 1) входящие удаления
  const delOps = []; const delWords = [];
  for (const t of inTombs) {
    const lt = localTombs.get(t.id); if (!lt || lt.deletedAt < t.deletedAt) { delOps.push({ store: 'tombstones', put: t }); localTombs.set(t.id, t); }
    const cur = await DB.get(t.store, t.rid);
    if (cur && (cur.updatedAt || 0) <= t.deletedAt) { delOps.push({ store: t.store, del: t.rid }); stat.removed++; if (t.store === 'words') delWords.push(t.rid); }
  }
  await DB.batch(delOps);

  // 2) основные хранилища
  for (const s of SYNC_STORES) {
    const keyPath = s === 'languages' ? 'code' : 'id';
    const incoming = d[s] || [];
    const puts = [];
    const existing = new Map((await DB.getAll(s)).map((x) => [x[keyPath], x]));
    for (const r of incoming) {
      const tb = localTombs.get(s + ':' + r[keyPath]);
      if (tb && tb.deletedAt >= (r.updatedAt || r.ts || 0)) { stat.skipped++; continue; }
      const cur = existing.get(r[keyPath]);
      if (!cur) { puts.push(r); stat.added++; }
      else if ((r.updatedAt || r.ts || 0) > (cur.updatedAt || cur.ts || 0)) { puts.push(r); stat.updated++; }
      else stat.skipped++;
    }
    await DB.putMany(s, puts);
  }
  // 3) журналы — объединение по id
  for (const s of LOG_STORES) {
    const inc = d[s] || []; if (!inc.length) continue;
    const have = new Set(await DB.getAllKeys(s));
    await DB.putMany(s, inc.filter((r) => !have.has(r.id)));
  }
  // 4) медиа
  const haveM = new Set(await DB.getAllKeys('media'));
  for (const m of header.media || []) {
    if (haveM.has(m.id) || localTombs.has('media:' + m.id)) continue;
    const blob = file.slice(base + m.offset, base + m.offset + m.length, m.mime);
    const thumb = m.thumbLength ? file.slice(base + m.thumbOffset, base + m.thumbOffset + m.thumbLength, m.thumbMime || 'image/webp') : null;
    await DB.put('media', { id: m.id, kind: m.kind, mime: m.mime, blob, thumb, size: m.length, name: m.name, source: m.source, createdAt: m.createdAt, updatedAt: m.updatedAt });
  }
  if ((mode === 'replace' || withSettings) && d.settings) { setSetting({ ...d.settings, aiKey: settings().aiKey }); await flushSettings(); }
  await D.reload();
  return stat;
}

/** Добавляет курс из файла как новый (новые id для курса, категорий, слов; без прогресса) */
async function importAsNew(parsed, stat) {
  const { header, base, file } = parsed; const d = header.data;
  const idMap = new Map(); const mm = (id) => { if (!id) return id; if (!idMap.has(id)) idMap.set(id, uid()); return idMap.get(id); };
  const mediaMap = new Map();
  for (const m of header.media || []) {
    const blob = file.slice(base + m.offset, base + m.offset + m.length, m.mime);
    const thumb = m.thumbLength ? file.slice(base + m.thumbOffset, base + m.thumbOffset + m.thumbLength, m.thumbMime || 'image/webp') : null;
    mediaMap.set(m.id, await D.addMedia(blob, { kind: m.kind, name: m.name, source: m.source, thumb }));
  }
  const now = Date.now();
  const courses = (d.courses || []).map((c) => ({ ...c, id: mm(c.id), createdAt: now, updatedAt: now }));
  const cats = (d.categories || []).map((c) => ({ ...c, id: mm(c.id), courseId: mm(c.courseId), parentId: c.parentId ? mm(c.parentId) : null, createdAt: now, updatedAt: now }));
  const words = (d.words || []).map((w) => ({ ...w, id: mm(w.id), courseId: mm(w.courseId), categoryId: w.categoryId ? mm(w.categoryId) : null, images: (w.images || []).map((i) => mediaMap.get(i) || i), audio: (w.audio || []).map((a) => ({ ...a, id: mediaMap.get(a.id) || a.id })), synonyms: [], antonyms: [], related: [], createdAt: now, updatedAt: now }));
  await DB.putMany('courses', courses); await DB.putMany('categories', cats); await DB.putMany('words', words);
  stat.added = words.length; await D.reload(); return stat;
}

// ---------------- Экспорт в CSV (для таблиц) ----------------
export function wordsToCSV(words) {
  const esc = (s) => { s = String(s ?? ''); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = [['Слово', 'Перевод', 'Транскрипция', 'Часть речи', 'Артикль', 'Мн. число', 'Пример', 'Перевод примера', 'Заметка', 'Теги']];
  for (const w of words) rows.push([w.term, (w.translations || []).join(', '), w.transcription, w.pos, w.fields?.article || '', w.fields?.plural || '', w.examples?.[0]?.text || '', w.examples?.[0]?.translation || '', w.notes, (w.tags || []).join(' ')]);
  return new Blob(['﻿' + rows.map((r) => r.map(esc).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
}

// ---------------- Автобэкап / синхронизация через папку (Chromium: Windows, Android, macOS) ----------------
export const folderSupported = typeof window.showDirectoryPicker === 'function';
const SYNC_FILE = 'verbum-sync.verbum';
export async function chooseFolder() {
  const handle = await window.showDirectoryPicker({ id: 'verbum-backup', mode: 'readwrite', startIn: 'documents' });
  await DB.put('kv', { key: 'backupDir', value: handle }); return handle;
}
export async function getFolder() { const row = await DB.get('kv', 'backupDir'); return row?.value || null; }
export async function forgetFolder() { await DB.del('kv', 'backupDir'); }
export async function folderPermission(handle, request = false) {
  if (!handle) return 'none';
  let p = await handle.queryPermission({ mode: 'readwrite' });
  if (p !== 'granted' && request) p = await handle.requestPermission({ mode: 'readwrite' });
  return p;
}
async function writeFile(dir, name, blob) { const fh = await dir.getFileHandle(name, { create: true }); const w = await fh.createWritable(); await w.write(blob); await w.close(); }

/** Записывает свежую копию в папку и хранит 7 последних дневных снимков */
export async function writeToFolder(handle, { daily = true } = {}) {
  const blob = await buildBackup();
  await writeFile(handle, SYNC_FILE, blob);
  if (daily) {
    await writeFile(handle, backupFileName('verbum-backup'), blob);
    const names = []; for await (const [n] of handle.entries()) if (/^verbum-backup-\d{4}-\d{2}-\d{2}\.verbum$/.test(n)) names.push(n);
    names.sort(); for (const n of names.slice(0, Math.max(0, names.length - 7))) { try { await handle.removeEntry(n); } catch {} }
  }
  setSetting('lastBackup', Date.now()); await flushSettings();
  return blob.size;
}
/** Синхронизация: читает общий файл из папки, сливает с локальными данными, пишет обратно */
export async function syncWithFolder(handle) {
  let stat = null;
  try {
    const fh = await handle.getFileHandle(SYNC_FILE); const f = await fh.getFile();
    if (f.size > 20) { const parsed = await parseBackup(f); stat = await importBackup(parsed, { mode: 'merge' }); }
  } catch (e) { if (e.name !== 'NotFoundError') throw e; }
  const size = await writeToFolder(handle, { daily: false });
  return { stat, size };
}
let autoT;
/** Отложенный автобэкап после изменений (если выбрана папка и есть разрешение) */
export function scheduleAutoBackup() {
  clearTimeout(autoT);
  autoT = setTimeout(async () => {
    try { const h = await getFolder(); if (h && (await folderPermission(h)) === 'granted') await writeToFolder(h); } catch (e) { console.warn('[autobackup]', e.message); }
  }, 20000);
}

// ---------------- Передача файла (iPhone/Android: меню «Поделиться») ----------------
export async function shareFile(blob, name) {
  const file = new File([blob], name, { type: 'application/octet-stream' });
  if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Резервная копия Verbum' }); return true; }
  return false;
}
