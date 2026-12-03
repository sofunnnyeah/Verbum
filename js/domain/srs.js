// Интервальное повторение: вариант SM-2 с шагами обучения, учётом времени, подсказок и типа задания.
import { DAY, clamp } from '../core/util.js';

export const LEVELS = ['Новое', 'Изучается', 'Знакомое', 'Хорошо знаю', 'Выучено'];
export const LEVEL_COLORS = ['var(--line2)', 'var(--warn)', 'var(--syl6)', 'var(--primary)', 'var(--good)'];

export function newProgress(wordId, dir, cfg = {}) {
  return { id: wordId + '|' + dir, wordId, dir, ease: cfg.startEase || 2.5, interval: 0, reps: 0, lapses: 0, due: 0, last: 0, firstSeen: 0, correct: 0, wrong: 0, totalMs: 0, hist: '', state: 'new' };
}

/** 0..4 — уровень освоения по прогрессу одного направления */
export function levelOfProg(p) {
  if (!p || p.state === 'new' || !p.firstSeen) return 0;
  if (p.reps === 0) return 1;
  if (p.interval < 7) return 2;
  if (p.interval < 21) return 3;
  return 4;
}
export function wordLevel(progF, progR) { return Math.max(levelOfProg(progF), levelOfProg(progR)); }

/**
 * Оценка качества ответа 0..5.
 * @param {object} r {correct, ms, hints, near, cap (максимум по типу задания), slowMs}
 */
export function gradeQuality(r) {
  const { correct, ms = 0, hints = 0, near = false, cap = 5, slowMs = 6000 } = r;
  if (!correct) return 1;
  let q = 3;
  if (ms <= slowMs) q = 4;
  if (ms <= slowMs * 0.5 && !hints && !near) q = 5;
  if (hints > 0 || near) q = Math.min(q, 3);
  return Math.min(q, cap);
}

/**
 * Обновляет прогресс по оценке q (0..5).
 * @returns новый объект прогресса (копия)
 */
export function schedule(prev, q, cfg = {}, now = Date.now(), ms = 0) {
  const p = { ...prev };
  const learnMin = cfg.learnSteps ?? 10;
  const mod = cfg.intervalMod ?? 1;
  const easyBonus = cfg.easyBonus ?? 1.3;
  if (!p.firstSeen) p.firstSeen = now;
  p.last = now;
  p.totalMs = (p.totalMs || 0) + ms;
  const ok = q >= 3;
  p.hist = ((p.hist || '') + (ok ? '1' : '0')).slice(-12);
  if (ok) p.correct = (p.correct || 0) + 1; else p.wrong = (p.wrong || 0) + 1;

  if (!ok) {
    if (p.reps > 0 || p.state === 'review') p.lapses = (p.lapses || 0) + 1;
    p.reps = 0; p.interval = 0;
    p.ease = Math.max(1.3, p.ease - 0.2);
    p.state = p.lapses > 0 ? 'relearning' : 'learning';
    p.due = now + learnMin * 60000;
    return p;
  }
  // верный ответ
  if (p.reps === 0 && p.interval === 0) {
    // выпуск из шагов обучения
    if (q === 3 && p.state !== 'new' && p.state !== 'learning' && p.state !== 'relearning') { p.due = now + learnMin * 60000; return p; }
    if (q === 3 && (p.state === 'new')) { p.state = 'learning'; p.due = now + learnMin * 60000; return p; }
    p.reps = 1; p.interval = q === 5 ? 2 : 1; p.state = 'review';
  } else {
    p.reps += 1;
    let iv;
    if (p.reps === 1) iv = 1; else if (p.reps === 2) iv = 6; else iv = p.interval * p.ease;
    if (q === 3) iv = Math.max(p.interval * 1.2, iv * 0.8);
    if (q === 5) iv *= easyBonus;
    p.interval = Math.max(1, Math.round(iv * mod));
    p.state = 'review';
  }
  p.ease = clamp(p.ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)), 1.3, 3.2);
  p.due = dueAtDay(now, p.interval);
  return p;
}
/** Время повторения: в 04:00 утра нужного дня — чтобы вечерние занятия не «сгорали» */
export function dueAtDay(now, days) {
  const d = new Date(now + days * DAY); d.setHours(4, 0, 0, 0);
  return Math.max(d.getTime(), now + 3600e3 * 12);
}
export const isDue = (p, now = Date.now(), horizon = 0) => !!p && p.state !== 'new' && p.due <= now + horizon;
export const accuracy = (p) => { const t = (p?.correct || 0) + (p?.wrong || 0); return t ? p.correct / t : null; };

/** Прогноз интервалов для кнопок «Снова/Трудно/Хорошо/Легко» */
export function previewIntervals(p, cfg = {}, now = Date.now()) {
  return [1, 3, 4, 5].map((q) => { const n = schedule(p, q, cfg, now); return n.interval === 0 ? (cfg.learnSteps ?? 10) + ' мин' : n.interval + ' д'; });
}
