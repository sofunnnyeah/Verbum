// Чистые функции планирования (без обращения к браузеру — их можно тестировать в Node).
import { levelOfProg } from './srs.js';
import { shuffle } from '../core/util.js';
const DAY = 86400000;

/** Чередование: по очереди берём слова из разных категорий */
export function interleave(items, keyOf = (it) => it.word.categoryId || it.word.courseId) {
  const groups = new Map(); for (const it of items) { const k = keyOf(it); (groups.get(k) || groups.set(k, []).get(k)).push(it); }
  const lists = shuffle([...groups.values()]); const out = []; let more = true;
  for (let i = 0; more; i++) { more = false; for (const l of lists) if (i < l.length) { out.push(l[i]); more = true; } }
  return out;
}

/** Слова для отложенной проверки: хорошо знакомые, но давно не повторявшиеся (и ещё не «просроченные» очередью) */
export function delayedCandidates(words, progress, dirs, { now = Date.now(), skip = new Set(), minDays = 7, limit = 5 } = {}) {
  const out = [];
  for (const w of words) for (const d of dirs) {
    const p = progress.get(w.id + '|' + d); if (!p || p.state === 'new' || skip.has(w.id + '|' + d)) continue;
    if (levelOfProg(p) >= 2 && p.last && now - p.last >= minDays * DAY) out.push({ word: w, dir: d, gap: now - p.last });
  }
  return out.sort((a, b) => b.gap - a.gap).slice(0, limit);
}

