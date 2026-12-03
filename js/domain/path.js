// «Путь на сегодня» — ежедневный план по принципам доказательного обучения:
//  1) интервальные повторения (сначала то, что пора вспомнить), 2) активное вспоминание (ответ из памяти, а не «узнавание»),
//  3) чередование тем (слова разных категорий перемешаны, а не блоками), 4) постепенное усложнение (режим зависит от уровня слова),
//  5) отложенная проверка (слова, не виденные неделю+, спрашиваются без подсказок), 6) адаптация под самый слабый навык профиля.
import * as D from './../db/data.js';
import { S } from '../core/settings.js';
import { getSummary } from '../games/meta.js';
import { buildQueue, dirsOf } from './learning.js';
import { computeSkills } from './skills.js';
import { mixedPlan, buildPool, scopeWords, setModeBias, itemsFrom } from '../games/launch.js';
import { getGame } from '../games/registry.js';
import { interleave, delayedCandidates } from './spacing.js';

export async function weakestSkill() {
  try { const sum = await getSummary(); const sk = computeSkills(sum.reviews || [], { slowOf: (m) => getGame(m)?.slowMs || 6000 }).filter((s) => s.score != null && s.rel.rank >= 1); if (sk.length < 2) return null; const w = sk.sort((a, b) => a.score - b.score)[0]; return w.score < 0.75 ? w : null; } catch { return null; }
}

export async function dailyPlan() {
  const words = D.words(); const dirs = dirsOf(S.defaultDir);
  const q = buildQueue({ words, progress: D.state.progress, kind: 'today', dirs, cfg: S });
  const fresh = q.filter((x) => !x.prog || x.prog.state === 'new'); const due = q.filter((x) => x.prog && x.prog.state !== 'new');
  const skip = new Set(q.map((x) => x.word.id + '|' + x.dir));
  const delayed = delayedCandidates(words, D.state.progress, dirs, { skip, limit: 5 });
  const limit = Math.max(S.sessionLength * 2, 20);
  const main = interleave([...due.slice(0, limit), ...fresh.slice(0, Math.max(0, limit - due.length))].slice(0, limit)).map((x) => ({ word: x.word, dir: x.dir }));
  if (!main.length && !delayed.length) return null;
  const weak = await weakestSkill();
  setModeBias(weak ? (id) => (weak.modes.includes(id) ? 2 : 1) : null);
  const pool = buildPool((main.length ? main : delayed).map((i) => i.word));
  const plan = main.length ? mixedPlan(main, { title: 'Путь на сегодня', kind: 'review', pool, meta: { review: 'today', path: true, weakSkill: weak?.key || null } }) : { title: 'Путь на сегодня', kind: 'review', srs: true, requeue: false, pool, all: D.words(), steps: [], meta: { review: 'today', path: true } };
  if (delayed.length) for (const d of delayed) plan.steps.push({ mode: getGame('typing')?.eligible?.(d.word) === false ? 'quiz' : 'typing', items: [{ word: d.word, dir: d.dir }], opts: { noHints: true } });
  setModeBias(null);
  plan.summary = { due: due.length, fresh: Math.min(fresh.length, Math.max(0, limit - due.length)), delayed: delayed.length, weak: weak?.name || null };
  return plan;
}
