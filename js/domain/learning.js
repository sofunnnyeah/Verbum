// Формирование очередей повторения и ответов по словам (чистые функции).
import { shuffle, startOfDay, endOfDay, DAY } from '../core/util.js';
import { levelOfProg, wordLevel, accuracy } from './srs.js';
import { displayTerm } from './languages.js';

export const dirsOf = (cfgDir) => (cfgDir === 'mixed' ? ['f', 'r'] : [cfgDir === 'r' ? 'r' : 'f']);

/** Что показывать в вопросе и какие ответы принимать */
export function promptFor(w, dir, rnd = Math.random) {
  if (dir === 'f') return { text: w.term, display: displayTerm(w), lang: w.lang, answers: w.translations.filter(Boolean), answerLang: w.transLang, answerMain: w.translations[0] || '' };
  const t = w.translations.filter(Boolean);
  const text = t.length ? t[Math.floor(rnd() * t.length)] : '';
  const acc = [w.term]; const dt = displayTerm(w); if (dt !== w.term) acc.push(dt);
  return { text, display: text, lang: w.transLang, answers: acc, answerLang: w.lang, answerMain: dt, all: t };
}
export const hasTranslation = (w) => w.translations && w.translations.some(Boolean);

export function filterWords(words, f = {}) {
  return words.filter((w) => {
    if (f.courseIds?.length && !f.courseIds.includes(w.courseId)) return false;
    if (f.categoryIds?.length && !f.categoryIds.includes(w.categoryId)) return false;
    if (f.lang && w.lang !== f.lang) return false;
    if (f.tags?.length && !f.tags.some((t) => (w.tags || []).includes(t))) return false;
    if (f.favorite && !w.favorite) return false;
    if (f.pos && w.pos !== f.pos) return false;
    if (f.hasImage && !(w.images && w.images.length)) return false;
    if (f.hasAudio && !(w.audio && w.audio.length)) return false;
    return true;
  });
}

const getP = (map, id, d) => map.get(id + '|' + d);

/**
 * Очередь повторения.
 * kind: today | difficult | forgotten | mistakes | new | all | favorites
 * @returns [{word, dir, prog}]
 */
export function buildQueue({ words, progress, kind = 'today', dirs = ['f'], now = Date.now(), cfg = {}, limit = 0 }) {
  const items = [];
  const eod = endOfDay(now);
  const sod = startOfDay(now);
  let newToday = 0;
  if (kind === 'today') for (const p of progress.values()) if (p.firstSeen >= sod) newToday++;
  const newBudget = Math.max(0, (cfg.newPerDay ?? 10) - newToday);
  const due = [], fresh = [];
  for (const w of words) {
    if (!hasTranslation(w)) continue;
    for (const d of dirs) {
      const p = getP(progress, w.id, d);
      const it = { word: w, dir: d, prog: p };
      switch (kind) {
        case 'today': if (!p || p.state === 'new') fresh.push(it); else if (p.due <= eod) due.push(it); break;
        case 'difficult': if (p && p.state !== 'new' && ((p.ease < 2.0) || p.lapses >= 2 || ((p.correct + p.wrong) >= 3 && accuracy(p) < 0.6))) items.push(it); break;
        case 'forgotten': if (p && p.state !== 'new' && (p.state === 'relearning' || (p.lapses > 0 && p.hist.slice(-2).includes('0')) || (p.due < now - Math.max(2, p.interval) * DAY))) items.push(it); break;
        case 'mistakes': if (p && p.hist && p.hist.slice(-5).includes('0')) items.push(it); break;
        case 'new': if (!p || p.state === 'new') items.push(it); break;
        case 'favorites': if (w.favorite) items.push(it); break;
        default: items.push(it);
      }
    }
  }
  if (kind === 'today') {
    due.sort((a, b) => a.prog.due - b.prog.due);
    const maxR = cfg.maxReviewsPerDay ?? 200;
    const newItems = shuffle(fresh).slice(0, newBudget);
    return [...due.slice(0, maxR), ...newItems];
  }
  let out = kind === 'all' || kind === 'new' || kind === 'favorites' ? shuffle(items) : items.sort((a, b) => (a.prog?.ease ?? 2.5) - (b.prog?.ease ?? 2.5));
  if (limit) out = out.slice(0, limit);
  return out;
}

export function countQueues({ words, progress, dirs, now = Date.now(), cfg }) {
  const eod = endOfDay(now), sod = startOfDay(now);
  let due = 0, learning = 0, fresh = 0, newToday = 0, difficult = 0, forgotten = 0, mistakes = 0;
  for (const p of progress.values()) if (p.firstSeen >= sod) newToday++;
  for (const w of words) {
    if (!hasTranslation(w)) continue;
    for (const d of dirs) {
      const p = getP(progress, w.id, d);
      if (!p || p.state === 'new') { fresh++; continue; }
      if (p.due <= eod) due++;
      if (p.reps === 0) learning++;
      if (p.ease < 2.0 || p.lapses >= 2) difficult++;
      if (p.state === 'relearning') forgotten++;
      if (p.hist && p.hist.slice(-5).includes('0')) mistakes++;
    }
  }
  const newAvail = Math.min(fresh, Math.max(0, (cfg.newPerDay ?? 10) - newToday));
  return { due, learning, fresh, newAvail, today: due + newAvail, difficult, forgotten, mistakes };
}

/** Словарь по уровням: [new, learning, known, good, mastered] */
export function levelCounts(words, progress, dirs = ['f', 'r']) {
  const c = [0, 0, 0, 0, 0];
  for (const w of words) { c[wordLevel(getP(progress, w.id, 'f'), getP(progress, w.id, 'r'))]++; }
  return c;
}
