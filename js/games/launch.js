// Построение планов тренировок и запуск игровой сессии.
import * as D from '../db/data.js';
import { navigate } from '../core/router.js';
import { S } from '../core/settings.js';
import { shuffle, sample, pick } from '../core/util.js';
import { allGames, getGame } from './registry.js';
import './modes/index.js';
import { wordLevel } from '../domain/srs.js';
import { buildQueue, dirsOf, hasTranslation, filterWords } from '../domain/learning.js';
import { toast } from '../ui/ui.js';

let pendingPlan = null, pendingScope = null;
export const takePlan = () => { const p = pendingPlan; return p; };
export const setPlan = (p) => { pendingPlan = p; };
export const getScope = () => pendingScope;
export function launchGame(scope = {}) { pendingScope = scope; navigate('/games'); }
export function startPlan(plan) { pendingPlan = plan; navigate('/play'); }

export const levelOf = (w) => wordLevel(D.getProgress(w.id, 'f'), D.getProgress(w.id, 'r'));

/** Слова по описанию области */
export function scopeWords(scope = {}) {
  let ws;
  if (scope.wordIds) ws = scope.wordIds.map(D.getWord).filter(Boolean);
  else if (scope.categoryId) ws = D.wordsOfCategory(scope.categoryId, true);
  else if (scope.courseId) ws = D.wordsOfCourse(scope.courseId);
  else ws = D.words();
  if (scope.favorites) ws = ws.filter((w) => w.favorite);
  if (scope.tags?.length) ws = ws.filter((w) => scope.tags.some((t) => (w.tags || []).includes(t)));
  return ws.filter(hasTranslation);
}
/** Пул для подбора неправильных ответов */
export function buildPool(words) {
  let pool = [...words];
  if (pool.length < 12) {
    const courses = new Set(words.map((w) => w.courseId));
    const extra = D.words().filter((w) => hasTranslation(w) && !pool.includes(w) && (courses.has(w.courseId) || (words[0] && w.lang === words[0].lang && w.transLang === words[0].transLang)));
    pool = pool.concat(shuffle(extra).slice(0, 40));
  }
  return pool;
}
/** Выбор слов: чаще попадаются слабые */
export function pickWords(words, n) {
  if (words.length <= n) return shuffle(words);
  const scored = words.map((w) => ({ w, k: Math.random() * (1 + (4 - levelOf(w)) * 0.8) })).sort((a, b) => b.k - a.k);
  return scored.slice(0, n).map((x) => x.w);
}
const dirFor = (d) => (d === 'mixed' ? (Math.random() < 0.5 ? 'f' : 'r') : d || 'f');
export const itemsFrom = (words, dir = S.defaultDir) => words.map((word) => ({ word, dir: dirFor(dir) }));

export function modeEligible(mode, w, ctx) {
  if (S.disabledModes?.includes(mode.id)) return false;
  if (mode.eligible && !mode.eligible(w, ctx)) return false;
  return true;
}
export function modeAvailable(mode, words, pool) {
  if (!words.length) return { ok: false, reason: 'Нет слов' };
  const ctx = { pool };
  if (mode.needsPool && pool.length < mode.needsPool + 1) return { ok: false, reason: `Нужно хотя бы ${mode.needsPool + 1} слов` };
  if (mode.kind === 'board') {
    const min = mode.minItems || 3;
    if (mode.pickItems) { const it = mode.pickItems(pool, mode.boardSize?.[1] || 6); return it && it.length >= min ? { ok: true } : { ok: false, reason: mode.needs === 'categories' ? 'Нужно 2+ категории по 3+ слова' : 'Мало подходящих слов' }; }
    return words.length >= min ? { ok: true } : { ok: false, reason: `Нужно хотя бы ${min} слова` };
  }
  const n = words.filter((w) => modeEligible(mode, w, ctx)).length;
  if (!n) return { ok: false, reason: ({ image: 'Нужны слова с картинками', examples: 'Нужны примеры предложений' }[mode.needs]) || 'Нет подходящих слов' };
  return { ok: true, count: n };
}

/** План для одного режима */
export function singlePlan(modeId, words, { count = S.sessionLength, dir = S.defaultDir, opts = {}, srs = true, title } = {}) {
  const mode = getGame(modeId); const pool = buildPool(words);
  let items;
  if (mode.kind === 'board') {
    const size = mode.boardSize || [6, 6]; const n = Math.max(size[0], Math.min(size[1], count));
    if (mode.pickItems) items = mode.pickItems(pool, n);
    else items = itemsFrom(pickWords(words.filter((w) => modeEligible(mode, w, { pool })), n), dir);
    if (!items?.length) return null;
    if (modeId === 'speed') items = itemsFrom(pickWords(words, Math.max(12, Math.min(40, count * 3))), dir);
    return { title: title || mode.name, kind: 'game', srs, pool, all: D.words(), steps: [{ mode: modeId, items, opts }], meta: { modeId } };
  }
  const elig = words.filter((w) => modeEligible(mode, w, { pool }));
  const chosen = pickWords(elig, count);
  if (!chosen.length) return null;
  return { title: title || mode.name, kind: 'game', srs, pool, all: D.words(), steps: [{ mode: modeId, items: itemsFrom(chosen, dir), opts }], meta: { modeId }, requeue: false };
}

const WEIGHTS = [
  { cards: 6, quiz: 4, picture: 2, listening: 2 },
  { quiz: 4, letters: 3, picture: 3, listening: 3, missing: 2, cloze: 2, spot: 1, syllables: 2, typing: 1 },
  { typing: 3, letters: 2, listening: 3, missing: 2, cloze: 2, spot: 2, reveal: 1, syllables: 2, grammar: 2, sentence: 1, picture: 2, quiz: 1 },
  { typing: 4, listening: 3, reveal: 2, grammar: 3, sentence: 2, speak: 1, spot: 2, cloze: 2, picture: 1 },
  { typing: 4, listening: 2, reveal: 2, grammar: 3, sentence: 2, speak: 1, spot: 2 },
];
let biasFn = null;
/** Адаптация под профиль навыков: функция id режима → множитель веса (≥1 усиливает режим). null — выключено */
export const setModeBias = (f) => { biasFn = f; };
export function chooseMode(item, pool, prev) {
  const lv = levelOf(item.word); const w = WEIGHTS[Math.min(4, lv)]; const cands = [];
  for (const [id, wt] of Object.entries(w)) {
    const m = getGame(id); if (!m || id === prev) continue;
    if (m.needsPool && pool.length < m.needsPool + 1) continue;
    if (!modeEligible(m, item.word, { pool })) continue;
    const k = Math.max(1, Math.round(wt * (biasFn?.(id) ?? 1)));
    for (let i = 0; i < k; i++) cands.push(id);
  }
  if (!cands.length) return pool.length >= 4 ? 'quiz' : 'typing';
  return pick(cands);
}
/** Смешанный/адаптивный план: режим подбирается под уровень каждого слова */
export function mixedPlan(items, { title = 'Смешанная тренировка', srs = true, requeue = true, boards = true, pool, kind = 'game', meta = {} } = {}) {
  pool = pool || buildPool(items.map((i) => i.word));
  const steps = []; let prev = null; const later = [];
  for (const it of items) {
    const lv = levelOf(it.word); const id = lv === 0 && getGame('cards') ? 'cards' : chooseMode(it, pool, prev); prev = id;
    steps.push({ mode: id, items: [it], opts: {} });
    if (lv === 0 && pool.length >= 4) later.push({ mode: 'quiz', items: [{ word: it.word, dir: it.dir }], opts: {} });
  }
  steps.push(...later);
  if (boards && items.length >= 8) { const bw = sample(items, 5).map((i) => ({ word: i.word, dir: i.dir })); steps.splice(Math.floor(steps.length / 2), 0, { mode: 'match', items: bw, opts: {} }); }
  return { title, kind, srs, requeue, pool, all: D.words(), steps, meta };
}

/** План повторения по очереди SRS */
export function reviewPlan(kind, scope = {}, count = 0) {
  const words = scopeWords(scope); const dirs = dirsOf(S.defaultDir);
  const q = buildQueue({ words, progress: D.state.progress, kind, dirs, cfg: S, limit: count });
  if (!q.length) return null;
  const limit = count || (kind === 'today' ? Math.min(q.length, Math.max(S.sessionLength * 2, 20)) : Math.min(q.length, 30));
  const items = q.slice(0, limit).map((x) => ({ word: x.word, dir: x.dir }));
  const titles = { today: 'Повторение на сегодня', difficult: 'Сложные слова', forgotten: 'Забытые слова', mistakes: 'Работа над ошибками', favorites: 'Избранное', new: 'Новые слова', all: 'Повторение' };
  return mixedPlan(items, { title: titles[kind] || 'Повторение', kind: 'review', pool: buildPool(words), meta: { review: kind } });
}

/** План пользовательской тренировки */
export function workoutPlan(wk) {
  const sc = wk.scope || {}; let words = D.words().filter(hasTranslation);
  if (sc.courseIds?.length) words = words.filter((w) => sc.courseIds.includes(w.courseId));
  if (sc.categoryIds?.length) { const ids = new Set(sc.categoryIds.flatMap((id) => D.descendantIds(id))); words = words.filter((w) => ids.has(w.categoryId)); }
  if (sc.tags?.length) words = words.filter((w) => sc.tags.some((t) => (w.tags || []).includes(t)));
  if (sc.favorites) words = words.filter((w) => w.favorite);
  const diff = wk.difficulty || 'any';
  if (diff === 'new') words = words.filter((w) => levelOf(w) === 0); else if (diff === 'weak') words = words.filter((w) => levelOf(w) <= 2); else if (diff === 'strong') words = words.filter((w) => levelOf(w) >= 3);
  if (!words.length) return null;
  const pool = buildPool(words); const n = Math.min(wk.wordCount || 20, words.length); const chosen = pickWords(words, n); let cursor = 0;
  const steps = [];
  for (const st of wk.steps || []) {
    const mode = getGame(st.mode); if (!mode) continue;
    const need = Math.max(1, st.count || 5);
    if (mode.kind === 'board') {
      let items = mode.pickItems ? mode.pickItems(pool, need) : null;
      if (!items) { const e = chosen.filter((w) => modeEligible(mode, w, { pool })); items = itemsFrom(e.length >= (mode.minItems || 3) ? sample(e, Math.min(e.length, Math.max(need, mode.boardSize?.[0] || 4))) : [], st.dir || wk.dir || S.defaultDir); }
      if (st.mode === 'speed') items = itemsFrom(sample(chosen, Math.min(chosen.length, Math.max(12, need * 3))), st.dir || S.defaultDir);
      if (items?.length >= (mode.minItems || 1)) steps.push({ mode: st.mode, items, opts: { ...(st.opts || {}), seconds: st.seconds } });
      continue;
    }
    const picked = []; let guard = 0;
    while (picked.length < need && guard++ < chosen.length * 3) { const w = chosen[cursor++ % chosen.length]; if (modeEligible(mode, w, { pool }) && !picked.includes(w)) picked.push(w); }
    if (picked.length) steps.push({ mode: st.mode, items: itemsFrom(picked, st.dir || wk.dir || S.defaultDir), opts: st.opts || {} });
  }
  if (!steps.length) return null;
  return { title: wk.name, kind: 'workout', srs: true, requeue: false, pool, all: D.words(), steps, timeLimit: (wk.timeLimit || 0) * 60000, hints: wk.hints, meta: { workoutId: wk.id } };
}
export function warn(msg) { toast(msg, { type: 'bad' }); }
