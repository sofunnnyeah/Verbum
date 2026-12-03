import { dayKey, DAY, startOfDay } from '../core/util.js';
import { levelOfProg } from './srs.js';
import { forgivingStreak } from './rewards.js';

export const xpForLevel = (l) => Math.round(60 * (l - 1) ** 2);
export const levelFromXp = (xp) => Math.floor(Math.sqrt(Math.max(0, xp) / 60)) + 1;
export const TITLES = ['Новичок', 'Ученик', 'Любитель слов', 'Знаток', 'Полиглот', 'Эрудит', 'Мастер слова', 'Лингвист', 'Хранитель языка', 'Легенда'];
export const levelTitle = (l) => TITLES[Math.min(TITLES.length - 1, Math.floor((l - 1) / 3))];

export function summarize({ reviews = [], sessions = [], now = Date.now() }) {
  const byDay = new Map();
  let ok = 0, wrong = 0, ms = 0;
  for (const r of reviews) {
    const k = dayKey(r.ts); let d = byDay.get(k); if (!d) byDay.set(k, d = { n: 0, ok: 0, ms: 0 });
    d.n++; if (r.correct) { d.ok++; ok++; } else wrong++; d.ms += r.ms || 0; ms += r.ms || 0;
  }
  // время занятий лучше брать из сессий
  const sessDay = new Map(); let sessMs = 0, xp = 0, perfect = 0, bestStreak = 0;
  for (const s of sessions) {
    const k = dayKey(s.start); sessDay.set(k, (sessDay.get(k) || 0) + (s.durationMs || 0)); sessMs += s.durationMs || 0; xp += s.xp || 0;
    if (s.total >= 5 && s.correct === s.total) perfect++;
    if (!byDay.has(k)) byDay.set(k, { n: 0, ok: 0, ms: 0 });
  }
  for (const [k, v] of sessDay) byDay.get(k).sessMs = v;
  // серия дней
  const active = (k) => (byDay.get(k)?.n || 0) > 0;
  let streak = 0; let cursor = startOfDay(now);
  if (!active(dayKey(cursor))) cursor -= DAY;
  while (active(dayKey(cursor))) { streak++; cursor -= DAY; }
  const keys = [...byDay.keys()].filter(active).sort();
  let run = 0, prev = null;
  for (const k of keys) {
    const t = new Date(k + 'T12:00:00').getTime();
    run = prev !== null && Math.round((t - prev) / DAY) === 1 ? run + 1 : 1; prev = t; bestStreak = Math.max(bestStreak, run);
  }
  // мягкая серия: один пропущенный день не обрывает серию; строгая серия остаётся в strictStreak
  const soft = forgivingStreak(new Set(keys), now, dayKey);
  const strictStreak = streak; streak = soft.streak; bestStreak = Math.max(bestStreak, soft.best);
  const today = byDay.get(dayKey(now)) || { n: 0, ok: 0, ms: 0, sessMs: 0 };
  const range = (days) => { let n = 0, o = 0; for (let i = 0; i < days; i++) { const d = byDay.get(dayKey(now - i * DAY)); if (d) { n += d.n; o += d.ok; } } return { n, ok: o, acc: n ? o / n : null }; };
  return { total: ok + wrong, ok, wrong, accuracy: ok + wrong ? ok / (ok + wrong) : null, reviewMs: ms, studyMs: sessMs || ms, byDay, streak, bestStreak, strictStreak, activeDays7: soft.activeDays7, activeDays30: soft.activeDays30, today, week: range(7), month: range(30), xp, level: levelFromXp(xp), perfectSessions: perfect, sessions: sessions.length, activeDays: keys.length };
}

/** Прогресс по группам слов: массив {key,label,count,levels[5],pct} */
export function progressBy(words, progress, keyFn, labelFn) {
  const m = new Map();
  for (const w of words) {
    const k = keyFn(w); if (k == null) continue;
    let g = m.get(k); if (!g) m.set(k, g = { key: k, label: labelFn(k), count: 0, levels: [0, 0, 0, 0, 0] });
    g.count++;
    const lv = Math.max(levelOfProg(progress.get(w.id + '|f')), levelOfProg(progress.get(w.id + '|r')));
    g.levels[lv]++;
  }
  return [...m.values()].map((g) => ({ ...g, pct: g.count ? (g.levels[3] * 0.7 + g.levels[4] + g.levels[2] * 0.3) / g.count : 0 })).sort((a, b) => b.count - a.count);
}
