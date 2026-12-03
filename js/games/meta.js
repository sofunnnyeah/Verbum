// Сводная статистика и проверка достижений.
import * as D from '../db/data.js';
import { summarize } from '../domain/stats.js';
import { ACHIEVEMENTS, evaluate } from '../domain/achievements.js';
import { levelOfProg } from '../domain/srs.js';
import { S } from '../core/settings.js';
import { play as sfx } from '../audio/sfx.js';
import { toast } from '../ui/ui.js';
import { on } from '../core/events.js';

let cache = null;
export const invalidateStats = () => { cache = null; };
on('session', invalidateStats);
export async function getSummary() {
  if (cache) return cache;
  const [reviews, sessions] = await Promise.all([D.getReviews(), D.getSessions()]);
  cache = { ...summarize({ reviews, sessions }), reviews, sessions };
  return cache;
}
export async function achievementContext() {
  const s = await getSummary(); const words = D.words();
  let mastered = 0; for (const w of words) if (Math.max(levelOfProg(D.getProgress(w.id, 'f')), levelOfProg(D.getProgress(w.id, 'r'))) === 4) mastered++;
  let goalDays = 0; for (const d of s.byDay.values()) if (d.n >= S.dailyGoal) goalDays++;
  const last = s.sessions.at(-1);
  return { words: words.length, total: s.total, sessions: s.sessions.length, bestStreak: s.bestStreak, perfectSessions: s.perfectSessions, mastered, langs: new Set(words.map((w) => w.lang)).size, withImages: words.filter((w) => w.images?.length).length, withAudio: words.filter((w) => w.audio?.length).length, speedHigh: S.speedHigh || 0, goalDays, night: s.sessions.some((x) => new Date(x.start).getHours() >= 23 || new Date(x.start).getHours() < 4), level: s.level, xp: s.xp };
}
export async function checkAchievements({ silent = false } = {}) {
  invalidateStats();
  const ctx = await achievementContext(); const have = (await D.getAchievements()).map((a) => a.id);
  const fresh = evaluate(ctx, have); const out = [];
  for (const a of fresh) { await D.unlockAchievement(a.id); out.push(a); }
  if (out.length && !silent) { sfx('achv'); out.forEach((a, i) => setTimeout(() => toast('🏆 Достижение: ' + a.title, { type: 'good', ms: 4200 }), i * 900)); }
  return out;
}
