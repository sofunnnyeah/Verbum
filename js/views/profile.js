// «Мой языковой профиль»: 9 навыков, достоверность, тренд, история, удержание и рекомендации. Данные — только из журнала ответов.
import { h, icon, clear } from '../core/dom.js';
import * as D from '../db/data.js';
import { S } from '../core/settings.js';
import { getSummary } from '../games/meta.js';
import { pageHead } from './common.js';
import { seg, selectEl, emptyState, toast } from '../ui/ui.js';
import { computeSkills, weeklyHistory, delayedRetention, recommend, SKILLS } from '../domain/skills.js';
import { getGame } from '../games/registry.js';
import { scopeWords, singlePlan, startPlan, modeAvailable, buildPool } from '../games/launch.js';
import { levelCounts } from '../domain/learning.js';
import { LEVELS, LEVEL_COLORS } from '../domain/srs.js';
import { getLang } from '../domain/languages.js';
import { fmtDate } from '../core/util.js';

const DAY = 86400000; const pct = (x) => Math.round(x * 100) + '%';
const colorOf = (s) => (s == null ? 'var(--line2)' : s >= 0.85 ? 'var(--good)' : s >= 0.65 ? 'var(--primary)' : s >= 0.45 ? 'var(--warn)' : 'var(--bad, #e5484d)');

function radar(skills) {
  const R = 118, C = 150, n = skills.length; const pt = (i, r) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [C + Math.cos(a) * r, C + Math.sin(a) * r]; };
  let g = '';
  [0.25, 0.5, 0.75, 1].forEach((k) => { g += `<polygon points="${skills.map((_, i) => pt(i, R * k).join(',')).join(' ')}" fill="none" stroke="var(--line2)" stroke-width="1"/>`; });
  skills.forEach((s, i) => { const [x, y] = pt(i, R); g += `<line x1="${C}" y1="${C}" x2="${x}" y2="${y}" stroke="var(--line)"/>`; const [lx, ly] = pt(i, R + 20); g += `<text x="${lx}" y="${ly}" text-anchor="${Math.abs(lx - C) < 6 ? 'middle' : lx > C ? 'start' : 'end'}" dominant-baseline="middle" font-size="10.5" fill="var(--text2)" font-weight="${s.score == null ? 400 : 700}">${s.name}</text>`; });
  const have = skills.filter((s) => s.score != null);
  if (have.length >= 3) {
    const poly = skills.map((s, i) => (s.score == null ? null : pt(i, R * s.score).join(','))).filter(Boolean).join(' ');
    g += `<polygon points="${poly}" fill="var(--primary)" fill-opacity=".18" stroke="var(--primary)" stroke-width="2.2" stroke-linejoin="round"/>`;
  }
  skills.forEach((s, i) => { if (s.score == null) return; const [x, y] = pt(i, R * s.score); g += `<circle cx="${x}" cy="${y}" r="${s.rel.rank === 0 ? 3 : 5}" fill="${s.rel.rank === 0 ? 'var(--surface)' : colorOf(s.score)}" stroke="${colorOf(s.score)}" stroke-width="2"/>`; });
  const el = h('div.radar'); el.innerHTML = `<svg viewBox="-50 -5 400 310" role="img" aria-label="Радар навыков: ${skills.map((s) => s.name + ' ' + (s.score == null ? 'нет данных' : pct(s.score))).join(', ')}">${g}</svg>`; return el;
}
function history(weeks) {
  const W = 560, H = 140, px = 28, py = 14; const pts = weeks.map((w, i) => ({ x: px + (i * (W - px - 10)) / Math.max(1, weeks.length - 1), y: w.acc == null ? null : H - 22 - w.acc * (H - 22 - py), w }));
  let g = [0, 0.5, 1].map((k) => `<line x1="${px}" x2="${W - 6}" y1="${H - 22 - k * (H - 22 - py)}" y2="${H - 22 - k * (H - 22 - py)}" stroke="var(--line)"/><text x="${px - 4}" y="${H - 22 - k * (H - 22 - py)}" text-anchor="end" dominant-baseline="middle" font-size="9" fill="var(--text3)">${k * 100}%</text>`).join('');
  let d = ''; let pen = false; pts.forEach((p) => { if (p.y == null) { pen = false; return; } d += (pen ? 'L' : 'M') + p.x + ' ' + p.y + ' '; pen = true; });
  g += `<path d="${d}" fill="none" stroke="var(--primary)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`;
  pts.forEach((p) => { if (p.y != null) g += `<circle cx="${p.x}" cy="${p.y}" r="3.5" fill="var(--primary)"><title>${fmtDate(p.w.to)}: ${pct(p.w.acc)} (${p.w.n} ответов)</title></circle>`; });
  pts.forEach((p, i) => { if (i % 3 === 0 || i === pts.length - 1) g += `<text x="${p.x}" y="${H - 6}" text-anchor="middle" font-size="9" fill="var(--text3)">${new Date(p.w.to).toLocaleDateString('ru', { day: 'numeric', month: 'short' })}</text>`; });
  const el = h('div'); el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="Точность по неделям">${g}</svg>`; return el;
}
function train(skill, words) {
  const pool = buildPool(words);
  for (const id of skill.train) { const m = getGame(id); if (!m) continue; if (modeAvailable(m, words, pool).ok) { const p = singlePlan(id, words, { title: 'Тренировка навыка: ' + skill.name }); if (p) return startPlan(p); } }
  toast('Для этого навыка в выбранной области не хватает подходящих слов (например, картинок, примеров или озвучки)', { type: 'bad' });
}

export async function profileView() {
  const root = h('div.stack.l'); const sum = await getSummary(); const reviews = sum.reviews || [];
  const st = { scope: 'all', period: '90' };
  const courses = D.courses();
  const pairs = [...new Map(courses.map((c) => [c.learnLang + '>' + c.transLang, c])).values()];
  const scopeOpts = [['all', 'Все курсы'], ...pairs.map((c) => ['p:' + c.learnLang + '>' + c.transLang, `${getLang(c.learnLang).flag} ${getLang(c.learnLang).name} → ${getLang(c.transLang).name}`]), ...courses.map((c) => ['c:' + c.id, '📚 ' + c.name])];
  const body = h('div.stack.l');
  const draw = () => {
    clear(body); const now = Date.now();
    let ids = null; const words = D.words();
    if (st.scope.startsWith('c:')) ids = new Set([st.scope.slice(2)]);
    else if (st.scope.startsWith('p:')) { const [l, t] = st.scope.slice(2).split('>'); ids = new Set(courses.filter((c) => c.learnLang === l && c.transLang === t).map((c) => c.id)); }
    const from = st.period === 'all' ? 0 : now - +st.period * DAY;
    const filter = (r) => (!ids || ids.has(r.courseId)) && r.ts >= from;
    const slowOf = (m) => getGame(m)?.slowMs || 6000;
    const skills = computeSkills(reviews, { now, slowOf, filter });
    const scoped = ids ? words.filter((w) => ids.has(w.courseId)) : words; const scopeW = scopeWords(ids ? { wordIds: scoped.map((w) => w.id) } : {});
    const total = skills.reduce((s, x) => s + x.n, 0);
    if (!total) { body.append(emptyState('🧭', 'Профиль появится после первых ответов', 'Сыграйте несколько игр или пройдите повторение — приложение посчитает, как вы справляетесь с узнаванием, письмом, слушанием и другими навыками.')); return; }
    const rec = recommend(skills, (id) => getGame(id)?.name || id); const ret = delayedRetention(reviews, { now, filter: (r) => !ids || ids.has(r.courseId) });
    const hist = weeklyHistory(reviews, { now, weeks: 12, filter: (r) => !ids || ids.has(r.courseId) });
    const lc = levelCounts(scoped, D.state.progress);
    body.append(
      h('div.grid.c2', { style: 'align-items:start' },
        h('div.card.stack.s', h('h3', 'Карта навыков'), radar(skills), h('div.tiny.muted', 'Пустой кружок — мало данных (меньше 10 ответов): значение показано, но выводов из него делать рано.')),
        h('div.stack',
          h('div.card.stack.s', h('h3', 'Что делать дальше'), rec.note ? h('div.small.muted', rec.note) : h('div.stack.s', rec.items.map((it) => h('div.row.wrap.rec', { style: 'gap:10px' }, h('div.grow', { style: 'flex:1 1 200px' }, it.text), it.skill && it.type !== 'untried' || it.skill ? h('button.btn.sm', { type: 'button', onclick: () => train(it.skill, scopeW) }, icon('play'), 'Тренировать') : null)))),
          h('div.card.stack.s', h('h3', 'Удержание в памяти'), ret.n ? h('div', h('div.row', { style: 'gap:14px;align-items:baseline' }, h('div.stat', h('div.n', pct(ret.rate)), h('div.l', `верных ответов после паузы от 7 дней`)), h('span.chip' + (ret.rel.key === 'high' ? '.good' : ret.rel.key === 'mid' ? '.warn' : ''), ret.rel.label)), h('div.tiny.muted', `Основано на ${ret.n} повторениях слов, к которым вы вернулись после недели и дольше.`)) : h('div.small.muted', 'Пока нет повторений после паузы в 7+ дней — это ожидаемо для новых слов. Вернитесь к ним через неделю: приложение само предложит их в «Повторении».')),
          h('div.card.stack.s', h('h3', 'Знание слов'), h('div.row.wrap.tiny', { style: 'gap:12px' }, LEVELS.map((l, i) => h('span', h('i', { style: { display: 'inline-block', width: '9px', height: '9px', borderRadius: '3px', background: LEVEL_COLORS[i], marginRight: '5px' } }), `${l} ${lc[i]}`)))))),
      h('div.card.stack.s', h('h3', 'Навыки подробно'), h('div.skills', skills.map((s) => h('div.skill', h('div.skill-ic', icon(s.icon)), h('div.skill-main', h('div.row.between', h('b', s.name), h('span.skill-pct', { style: `color:${colorOf(s.score)}` }, s.score == null ? '—' : pct(s.score))),
        h('div.lesson-bar', h('i', { style: `width:${Math.round((s.score || 0) * 100)}%;background:${colorOf(s.score)}` })),
        h('div.tiny.muted.row.wrap', { style: 'gap:8px' }, h('span', s.n ? `${s.n} ответов · ${s.days} дн.` : s.desc), s.n ? h('span.chip' + (s.rel.key === 'high' ? '.good' : s.rel.key === 'mid' ? '.warn' : ''), s.rel.label) : null,
          s.trend ? h('span', { style: `color:${s.trend.dir > 0 ? 'var(--good)' : s.trend.dir < 0 ? 'var(--bad, #e5484d)' : 'var(--text3)'}` }, s.trend.dir > 0 ? '↑ растёт' : s.trend.dir < 0 ? '↓ снижается' : '→ стабильно') : null, s.last ? h('span', 'последний раз ' + fmtDate(s.last)) : null)),
        h('button.btn.sm.ghost', { type: 'button', title: s.desc, onclick: () => train(s, scopeW) }, icon('play'), 'Тренировать'))))),
      h('div.card.stack.s', h('h3', 'Точность по неделям'), history(hist), h('div.tiny.muted', 'Неделя показана, если в ней было хотя бы 5 ответов. Разрыв линии — не провал, а просто пауза.')));
  };
  root.append(pageHead('Мой языковой профиль', { sub: 'Как вы знаете слова — по навыкам, а не только «выучено / не выучено»' }),
    h('div.row.wrap', h('div', { style: 'min-width:240px;max-width:380px' }, selectEl(scopeOpts, st.scope, (v) => { st.scope = v; draw(); })), seg([['30', '30 дней'], ['90', '90 дней'], ['all', 'Всё время']], st.period, (v) => { st.period = v; draw(); })), body);
  draw(); return root;
}
