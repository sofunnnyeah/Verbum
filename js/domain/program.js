// Курс как программа: уроки (категории верхнего уровня) → практика → тест урока → итоговое повторение.
import * as D from '../db/data.js';
import { levelOf, buildPool, pickWords, itemsFrom, modeEligible } from '../games/launch.js';
import { getGame } from '../games/registry.js';
import { hasTranslation } from './learning.js';
import { S } from '../core/settings.js';

export const PASS = 0.8;          // порог зачёта теста
export const LEARNED_LEVEL = 2;   // «Знакомое» и выше считается усвоенным
const MIN_TEST = 4;

export function lessonsOf(courseId) {
  const course = D.getCourse(courseId); const tests = course?.tests || {};
  const cats = D.childrenOf(courseId, null);
  const lessons = cats.map((cat, i) => buildLesson(cat, i, D.wordsOfCategory(cat.id, true), tests[cat.id]));
  const loose = D.wordsOfCourse(courseId).filter((w) => !w.categoryId);
  if (loose.length) lessons.push(buildLesson({ id: '_loose', name: 'Без категории', emoji: '🗂️' }, lessons.length, loose, tests._loose));
  return lessons;
}
function buildLesson(cat, i, words, test) {
  const usable = words.filter(hasTranslation);
  const lv = usable.map(levelOf);
  const learned = lv.filter((l) => l >= LEARNED_LEVEL).length;
  const started = lv.filter((l) => l > 0).length;
  const pct = usable.length ? learned / usable.length : 0;
  return {
    index: i, cat, key: cat.id, words, usable, total: usable.length, started, learned, pct,
    mastered: lv.filter((l) => l >= 4).length, test: test || null, passed: !!test && test.best >= PASS,
    canTest: usable.length >= MIN_TEST, incomplete: words.length - usable.length,
  };
}

export function programState(courseId) {
  const lessons = lessonsOf(courseId); const course = D.getCourse(courseId);
  const allWords = lessons.flatMap((l) => l.usable);
  const learned = allWords.filter((w) => levelOf(w) >= LEARNED_LEVEL).length;
  const final = course?.tests?.final || null;
  const done = lessons.filter((l) => l.passed).length;
  const pct = lessons.length ? (lessons.reduce((s, l) => s + l.pct, 0) / lessons.length) : 0;
  // рекомендуемый следующий шаг
  let next = null;
  for (const l of lessons) { if (!l.total) continue; if (l.pct < 0.6) { next = { type: 'learn', lesson: l }; break; } if (!l.passed && l.canTest) { next = { type: 'test', lesson: l }; break; } }
  if (!next && lessons.length && lessons.every((l) => !l.total || (l.passed || !l.canTest))) next = { type: 'final' };
  if (!lessons.some((l) => l.total)) next = { type: 'empty' };
  return { lessons, total: allWords.length, learned, done, pct, final, next, finalReady: allWords.length >= MIN_TEST };
}

/** Тест: каждое слово спрашивается активно (выбор для новых, ввод для знакомых), без подсказок-карточек */
export function testPlan(words, { title, meta, count = 20 } = {}) {
  const usable = words.filter(hasTranslation); if (usable.length < MIN_TEST) return null;
  const chosen = pickWords(usable, Math.min(count, usable.length)); const pool = buildPool(usable);
  const steps = []; let prev = null;
  for (const w of chosen) {
    const lv = levelOf(w); const prefer = lv >= 3 ? ['typing', 'listening', 'quiz'] : lv >= 2 ? ['typing', 'quiz', 'letters'] : ['quiz', 'letters', 'typing'];
    let id = prefer.find((m) => m !== prev && getGame(m) && !(getGame(m).needsPool && pool.length < getGame(m).needsPool + 1) && modeEligible(getGame(m), w, { pool })) || 'typing';
    prev = id; steps.push({ mode: id, items: itemsFrom([w], S.defaultDir === 'mixed' ? 'mixed' : S.defaultDir), opts: { noHints: true } });
  }
  return { title, kind: 'test', srs: true, requeue: false, pool, all: D.words(), steps, hints: 0, meta };
}

export async function recordTest(courseId, key, acc, total) {
  const c = D.getCourse(courseId); if (!c || !total) return null;
  const tests = { ...(c.tests || {}) }; const prev = tests[key] || { best: 0, attempts: 0 };
  tests[key] = { best: Math.max(prev.best || 0, acc), last: acc, at: Date.now(), attempts: (prev.attempts || 0) + 1, total };
  c.tests = tests; await D.saveCourse(c); return { first: !(prev.best >= PASS) && acc >= PASS, test: tests[key] };
}
