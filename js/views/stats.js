import { h, icon, clear } from '../core/dom.js';
import * as D from '../db/data.js';
import { S } from '../core/settings.js';
import { getSummary, achievementContext } from '../games/meta.js';
import { levelFromXp, xpForLevel, levelTitle, progressBy } from '../domain/stats.js';
import { ACHIEVEMENTS } from '../domain/achievements.js';
import { LEVELS, LEVEL_COLORS } from '../domain/srs.js';
import { dayKey, DAY, startOfDay, fmtDuration, fmtDateTime, escapeHtml, nWords } from '../core/util.js';
import { pageHead, wordLevelOf } from './common.js';
import { stackBar, bar, ring, seg, emptyState } from '../ui/ui.js';
import { getLang, allLanguages } from '../domain/languages.js';
import { countQueues, dirsOf, levelCounts } from '../domain/learning.js';
import { getGame } from '../games/registry.js';

const NS = 'http://www.w3.org/2000/svg';
function svg(w, hgt, inner, extra = '') { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', `0 0 ${w} ${hgt}`); s.setAttribute('width', '100%'); s.setAttribute('role', 'img'); s.innerHTML = inner; if (extra) s.setAttribute('aria-label', extra); s.style.display = 'block'; return s; }

export async function statsView() {
  const root = h('div.stack.l');
  const s = await getSummary(); const words = D.words(); const ctx = await achievementContext();
  const unlocked = new Map((await D.getAchievements()).map((a) => [a.id, a.ts]));
  const q = countQueues({ words, progress: D.state.progress, dirs: dirsOf(S.defaultDir), cfg: S });
  const lc = levelCounts(words, D.state.progress);
  root.append(pageHead('Статистика', { sub: 'Ваш прогресс, активность и достижения' }));
  if (!words.length) { root.append(emptyState('📊', 'Статистика появится позже', 'Добавьте слова и пройдите первую тренировку.')); return root; }

  // плитки
  const tile = (n, l, sub) => h('div.card.stat', h('div.n', n), h('div.l', l), sub ? h('div.tiny.faint', sub) : null);
  root.append(h('div.grid.c4', tile(words.length, 'слов в словаре', D.courses().length + ' курсов'), tile(lc[3] + lc[4], 'выучено', 'уровни «Хорошо знаю» и «Выучено»'), tile(q.today, 'на повторение сегодня', q.due + ' + ' + q.newAvail + ' новых'),
    tile(s.accuracy == null ? '—' : Math.round(s.accuracy * 100) + '%', 'точность', s.total + ' ответов, ' + s.wrong + ' ошибок'), tile(fmtDuration(s.studyMs), 'время занятий', s.sessions.length + ' тренировок'), tile(s.streak, 'дней подряд', 'рекорд: ' + s.bestStreak), tile(s.today.n, 'ответов сегодня', 'цель: ' + S.dailyGoal), tile(s.week.acc == null ? '—' : Math.round(s.week.acc * 100) + '%', 'точность за неделю', s.week.n + ' ответов')));

  // уровень
  const lv = s.level, from = xpForLevel(lv), to = xpForLevel(lv + 1);
  root.append(h('div.card.stack.s', h('div.row.between', h('h3', `Уровень ${lv} · ${levelTitle(lv)}`), h('span.muted', `${s.xp} XP · до следующего ${to - s.xp}`)), bar((s.xp - from) / (to - from))));

  // тепловая карта
  const weeks = 20; const today = startOfDay(); const dow = (new Date(today).getDay() + 6) % 7; const startDay = today - (dow + (weeks - 1) * 7) * DAY;
  const heat = h('div.heat'); const goal = Math.max(5, S.dailyGoal);
  for (let t = startDay; t <= today + (6 - dow) * DAY; t += DAY) { const n = t > today ? -1 : (s.byDay.get(dayKey(t))?.n || 0); const l = n <= 0 ? 0 : n < goal * 0.25 ? 1 : n < goal * 0.5 ? 2 : n < goal ? 3 : 4; heat.append(n < 0 ? h('i', { style: 'visibility:hidden' }) : h('i', { dataset: { l }, title: new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) + ': ' + n + ' ответов' })); }
  root.append(h('div.card.stack', h('h3', 'Активность за ' + weeks + ' недель'), h('div', { style: 'overflow-x:auto;padding-bottom:4px' }, heat), h('div.row.tiny.muted', 'Меньше', h('div.heat', { style: 'grid-auto-flow:column;grid-template-rows:1fr' }, [0, 1, 2, 3, 4].map((l) => h('i', { dataset: { l } }))), 'Больше (цель — ' + S.dailyGoal + ' ответов)')));

  // столбики за 14 дней
  const days = Array.from({ length: 14 }, (_, i) => startOfDay() - (13 - i) * DAY); const vals = days.map((t) => s.byDay.get(dayKey(t)) || { n: 0, ok: 0 }); const max = Math.max(10, ...vals.map((v) => v.n));
  const W = 560, H = 150, bw = W / 14; let inner = `<line x1="0" x2="${W}" y1="${H - 24}" y2="${H - 24}" stroke="var(--line2)"/>`; if (S.dailyGoal) { const gy = H - 24 - (Math.min(S.dailyGoal, max) / max) * (H - 44); inner += `<line x1="0" x2="${W}" y1="${gy}" y2="${gy}" stroke="var(--warn)" stroke-dasharray="4 4"/><text x="${W - 2}" y="${gy - 4}" text-anchor="end" font-size="10" fill="var(--text3)">цель ${S.dailyGoal}</text>`; }
  vals.forEach((v, i) => { const bh = (v.n / max) * (H - 44); const okh = (v.ok / max) * (H - 44); const x = i * bw + 5; inner += `<rect x="${x}" y="${H - 24 - bh}" width="${bw - 10}" height="${bh}" rx="5" fill="var(--bad)" opacity=".35"><title>${v.n} ответов</title></rect><rect x="${x}" y="${H - 24 - okh}" width="${bw - 10}" height="${okh}" rx="5" fill="var(--primary)"><title>верно: ${v.ok} из ${v.n}</title></rect><text x="${x + (bw - 10) / 2}" y="${H - 8}" text-anchor="middle" font-size="10" fill="var(--text3)">${new Date(days[i]).getDate()}</text>`; });
  root.append(h('div.card.stack', h('div.row.between', h('h3', 'Ответы по дням'), h('div.row.tiny.muted', h('span', { style: 'color:var(--primary)' }, '■ верно'), h('span', { style: 'color:var(--bad)' }, '■ ошибки'))), svg(W, H, inner, 'Ответы за последние 14 дней')));

  // точность по неделям
  const wk = Array.from({ length: 8 }, (_, i) => { let n = 0, ok = 0; for (let d = 0; d < 7; d++) { const r = s.byDay.get(dayKey(startOfDay() - ((7 - i) * 7 - 1 - d) * DAY + 0)); if (r) { n += r.n; ok += r.ok; } } return { n, acc: n ? ok / n : null }; });
  const pts = wk.map((x, i) => ({ x: 30 + i * ((W - 60) / 7), y: x.acc == null ? null : 20 + (1 - x.acc) * 90, acc: x.acc })); const valid = pts.filter((p) => p.y != null);
  let li = [0, 0.25, 0.5, 0.75, 1].map((g) => `<line x1="30" x2="${W - 30}" y1="${20 + (1 - g) * 90}" y2="${20 + (1 - g) * 90}" stroke="var(--line)"/><text x="22" y="${24 + (1 - g) * 90}" text-anchor="end" font-size="10" fill="var(--text3)">${g * 100}%</text>`).join('');
  if (valid.length > 1) li += `<polyline fill="none" stroke="var(--primary)" stroke-width="3" stroke-linejoin="round" points="${valid.map((p) => p.x + ',' + p.y).join(' ')}"/>`;
  li += valid.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="5" fill="var(--primary)"><title>${Math.round(p.acc * 100)}%</title></circle>`).join('') + pts.map((p, i) => `<text x="${p.x}" y="140" text-anchor="middle" font-size="10" fill="var(--text3)">${i === 7 ? 'эта нед.' : '−' + (7 - i) + ' н.'}</text>`).join('');
  root.append(h('div.card.stack', h('h3', 'Точность по неделям'), svg(W, 150, li, 'Точность по неделям')));

  // прогресс по языкам / курсам / категориям
  const levelLegend = h('div.row.wrap.tiny.muted', { style: 'gap:14px' }, LEVELS.map((l, i) => h('span', h('i', { style: { display: 'inline-block', width: '9px', height: '9px', borderRadius: '3px', background: LEVEL_COLORS[i], marginRight: '5px' } }), l)));
  const groupCard = (title, groups) => h('div.card.stack', h('h3', title), levelLegend, h('div.stack', groups.map((g) => h('div.stack.s', h('div.row.between', h('b', g.label), h('span.muted.small', g.count + ' слов · ' + Math.round(g.pct * 100) + '%')), stackBar(g.levels.map((v, i) => ({ v, color: LEVEL_COLORS[i], label: LEVELS[i] + ': ' + v })))))));
  root.append(h('div.grid.c2', { style: 'align-items:start' },
    groupCard('По языкам', progressBy(words, D.state.progress, (w) => w.lang, (k) => getLang(k).flag + ' ' + getLang(k).name)),
    groupCard('По курсам', progressBy(words, D.state.progress, (w) => w.courseId, (k) => (D.getCourse(k)?.emoji || '') + ' ' + (D.getCourse(k)?.name || '?')))));
  const cats = progressBy(words, D.state.progress, (w) => w.categoryId, (k) => (D.getCategory(k)?.emoji || '') + ' ' + (D.getCategory(k)?.name || '?')).slice(0, 10);
  if (cats.length) root.append(groupCard('По категориям', cats));

  // достижения
  root.append(h('div.section', { style: 'margin-top:0' }, h('div.head', h('h3', `Достижения · ${unlocked.size} из ${ACHIEVEMENTS.length}`)),
    h('div.grid.auto-s', ACHIEVEMENTS.map((a) => { const [v, m] = a.prog(ctx); const got = unlocked.has(a.id) || v >= m; return h('div.card.stack.s', { style: got ? '' : 'opacity:.7' }, h('div.row', h('div.wthumb', { style: got ? 'background:var(--warn-soft);color:#a67700' : '' }, icon(got ? a.icon : 'circle-dot')), h('div.grow', h('b', a.title), h('div.tiny.muted', a.desc))), got ? h('div.tiny', { style: 'color:var(--good);font-weight:700' }, '✓ получено' + (unlocked.get(a.id) ? ' · ' + new Date(unlocked.get(a.id)).toLocaleDateString('ru-RU') : '')) : [bar(Math.min(1, v / m)), h('div.tiny.faint', `${Math.min(v, m)} / ${m}`)]); }))));

  // рекорды + история
  const sess = s.sessions.slice(-12).reverse();
  const best = s.sessions.slice().sort((a, b) => b.correct / Math.max(1, b.total) - a.correct / Math.max(1, a.total) || b.total - a.total)[0];
  root.append(h('div.grid.c2', { style: 'align-items:start' },
    h('div.card.stack', h('h3', 'Личные рекорды'), h('div.stack.s', [['🔥', 'Самая длинная серия', s.bestStreak + ' дн.'], ['⏱️', 'Быстрая игра', (S.speedHigh || 0) + ' очков'], ['🎯', 'Лучшая тренировка', best ? `${Math.round(best.correct / best.total * 100)}% из ${best.total}` : '—'], ['📅', 'Дней с занятиями', s.activeDays]].map(([e, l, v]) => h('div.row.between', h('span', e + ' ' + l), h('b', v))))),
    h('div.card.stack', h('h3', 'История занятий'), sess.length ? h('div', { style: 'overflow:auto' }, h('table.tbl', h('thead', h('tr', ['Когда', 'Режим', 'Итог', 'Время'].map((x) => h('th', x)))), h('tbody', sess.map((x) => h('tr', h('td.small', fmtDateTime(x.start)), h('td.small', x.title || getGame(x.mode)?.name || x.mode), h('td', h('b', x.correct + '/' + x.total)), h('td.small.muted', fmtDuration(x.durationMs))))))) : h('div.muted.small', 'Пока нет завершённых тренировок'))));
  return root;
}
