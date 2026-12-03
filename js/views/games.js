import { h, icon, clear } from '../core/dom.js';
import * as D from '../db/data.js';
import { navigate } from '../core/router.js';
import { S, setSetting } from '../core/settings.js';
import { allGames, GROUPS } from '../games/registry.js';
import { getScope, takePlan, scopeWords, buildPool, singlePlan, mixedPlan, itemsFrom, pickWords, startPlan, reviewPlan, modeAvailable } from '../games/launch.js';
import { runSession } from '../games/engine.js';
import { pageHead, categoryOptions } from './common.js';
import { selectEl, seg, toast, emptyState, field } from '../ui/ui.js';
import { nWords } from '../core/util.js';
import { countQueues, dirsOf } from '../domain/learning.js';
import { getLang } from '../domain/languages.js';

export function playView() {
  const plan = takePlan();
  if (!plan) { navigate('/games', { replace: true }); return h('div'); }
  document.body.classList.add('playing');
  return runSession(plan);
}

const DIR_OPTS = [['f', 'Слово → перевод'], ['r', 'Перевод → слово'], ['mixed', 'Вперемешку']];

export function gamesView() {
  const sc = { ...(getScope() || {}) };
  const root = h('div'); const body = h('div');
  const draw = () => {
    clear(body);
    const words = scopeWords(sc); const pool = buildPool(words);
    const scopeBar = h('div.card.stack',
      h('div.form-grid',
        field('Курс', selectEl([['', 'Все курсы'], ...D.courses().map((c) => [c.id, c.emoji + ' ' + c.name])], sc.courseId || '', (v) => { sc.courseId = v || undefined; sc.categoryId = undefined; delete sc.wordIds; draw(); })),
        field('Категория', sc.courseId ? selectEl(categoryOptions(sc.courseId, { root: 'Весь курс' }), sc.categoryId || '', (v) => { sc.categoryId = v || undefined; delete sc.wordIds; draw(); }) : h('div.muted.small', { style: 'padding:10px 0' }, 'Выберите курс, чтобы выбрать категорию')),
        field('Сколько слов', seg([[5, '5'], [10, '10'], [15, '15'], [20, '20'], [30, '30']].map(([v, l]) => [String(v), l]), String(S.sessionLength), (v) => setSetting('sessionLength', +v))),
        field('Направление', selectEl(DIR_OPTS, S.defaultDir, (v) => setSetting('defaultDir', v)))),
      h('div.row.wrap', h('label.row', { style: 'cursor:pointer' }, h('span.switch', h('input', { type: 'checkbox', checked: !!sc.favorites, onchange: (e) => { sc.favorites = e.target.checked; draw(); } }), h('i')), 'Только избранное'),
        sc.wordIds ? h('span.badge.primary', 'Выбранные слова: ' + sc.wordIds.length) : null,
        h('span.muted.small', { style: 'margin-left:auto' }, nWords(words.length) + ' в выборке')));
    body.append(scopeBar);
    if (!words.length) { body.append(emptyState('🎮', 'Нет слов для игры', 'Добавьте слова в курс — и здесь появятся все режимы.', [h('button.btn.primary', { onclick: () => navigate('/courses') }, 'К курсам')])); return; }
    // быстрые тренировки
    const q = countQueues({ words, progress: D.state.progress, dirs: dirsOf(S.defaultDir), cfg: S });
    const quick = h('div.grid.auto-s', { style: 'margin-top:16px' },
      tile({ icon: 'shuffle', name: 'Смешанная тренировка', desc: 'Режимы подбираются под каждое слово', primary: true, onClick: () => { const items = itemsFrom(pickWords(words, S.sessionLength), S.defaultDir); startPlan(mixedPlan(items, { pool })); } }),
      tile({ icon: 'rotate-ccw', name: 'Повторение ошибок', desc: q.mistakes ? `Слов с ошибками: ${q.mistakes}` : 'Ошибок пока нет', disabled: !q.mistakes, onClick: () => { const p = reviewPlan('mistakes', sc); if (p) startPlan(p); else toast('Ошибок нет — отлично!', { type: 'good' }); } }),
      tile({ icon: 'repeat', name: 'Повторить сегодня', desc: q.today ? `К повторению: ${q.today}` : 'На сегодня всё', disabled: !q.today, onClick: () => { const p = reviewPlan('today', sc); if (p) startPlan(p); } }));
    body.append(quick);
    // режимы
    const games = allGames();
    for (const g of GROUPS) {
      const list = games.filter((x) => x.group === g); if (!list.length) continue;
      body.append(h('div.section', h('div.head', h('h3', g)), h('div.grid.auto-s', list.map((m) => {
        const av = modeAvailable(m, words, pool);
        return tile({ g: GROUPS.indexOf(g), icon: m.icon, name: m.name, desc: av.ok ? m.desc : av.reason, disabled: !av.ok, onClick: () => { const p = singlePlan(m.id, words, { count: S.sessionLength, dir: S.defaultDir }); if (p) startPlan(p); else toast('Для этого режима не хватает подходящих слов', { type: 'bad' }); } });
      }))));
    }
  };
  root.append(pageHead('Игры', { sub: 'Выберите область слов и режим — или запустите смешанную тренировку' }), body);
  draw();
  return root;
}
function tile({ icon: ic, name, desc, onClick, disabled, primary, g }) {
  return h('button.card.link.game-tile' + (primary ? '.primary' : '') + (disabled ? '.off' : ''), { type: 'button', disabled, onclick: onClick, dataset: { g: g ?? 0 } }, h('div.gi', icon(ic)), h('div.gn', name), h('div.gd', desc));
}

export function reviewView() {
  const root = h('div'); const body = h('div');
  const sc = {};
  const draw = () => {
    clear(body); const words = scopeWords(sc); const dirs = dirsOf(S.defaultDir);
    const q = countQueues({ words, progress: D.state.progress, dirs, cfg: S });
    const start = (kind) => { const p = reviewPlan(kind, sc); if (p) startPlan(p); else toast('В этой очереди сейчас пусто', {}); };
    const big = h('div.card.pad-lg.today', h('div.row.between.wrap', h('div', h('div.muted', 'На сегодня'), h('div.stat', h('div.n', { style: 'font-size:3rem' }, q.today), h('div.l', `${q.due} повторить · ${q.newAvail} новых${q.learning ? ' · ' + q.learning + ' изучается' : ''}`))),
      h('button.btn.primary.lg', { disabled: !q.today, onclick: () => start('today') }, icon('play'), q.today ? 'Начать повторение' : 'Всё повторено')));
    const cards = h('div.grid.auto-s', [
      ['difficult', 'flame', 'Сложные слова', q.difficult], ['forgotten', 'brain', 'Забытые слова', q.forgotten], ['mistakes', 'rotate-ccw', 'Недавние ошибки', q.mistakes], ['favorites', 'star', 'Избранное', words.filter((w) => w.favorite).length], ['new', 'sparkles', 'Новые слова', q.fresh],
    ].map(([k, ic, name, n]) => tile({ icon: ic, name, desc: n ? nWords(n) : 'пусто', disabled: !n, onClick: () => start(k) })));
    const sched = h('div.card.stack', h('h3', 'Расписание повторения'),
      h('div.form-grid',
        field('Новых слов в день', numInput(S.newPerDay, 0, 200, (v) => { setSetting('newPerDay', v); draw(); })),
        field('Максимум повторений в день', numInput(S.maxReviewsPerDay, 10, 1000, (v) => setSetting('maxReviewsPerDay', v))),
        field('Шаг обучения (минут)', numInput(S.learnSteps, 1, 1440, (v) => setSetting('learnSteps', v))),
        field('Множитель интервалов', selectEl([['0.8', '0.8 — чаще'], ['1', '1.0 — стандарт'], ['1.2', '1.2 — реже'], ['1.5', '1.5 — реже всего']], String(S.intervalMod), (v) => setSetting('intervalMod', +v)))),
      h('div.muted.small', 'Алгоритм — SM-2: интервалы растут с каждым верным ответом и сбрасываются при ошибке. На качество ответа влияют скорость, подсказки и тип задания (ввод весит больше, чем выбор варианта).'));
    body.append(h('div.card.stack', h('div.form-grid', field('Курс', selectEl([['', 'Все курсы'], ...D.courses().map((c) => [c.id, c.emoji + ' ' + c.name])], sc.courseId || '', (v) => { sc.courseId = v || undefined; sc.categoryId = undefined; draw(); })),
      field('Категория', sc.courseId ? selectEl(categoryOptions(sc.courseId, { root: 'Весь курс' }), sc.categoryId || '', (v) => { sc.categoryId = v || undefined; draw(); }) : h('div.muted.small', { style: 'padding:10px 0' }, '—')), field('Направление', selectEl(DIR_OPTS, S.defaultDir, (v) => { setSetting('defaultDir', v); draw(); })))), h('div', { style: 'height:14px' }), big, h('div.section', h('div.head', h('h3', 'Другие очереди')), cards), h('div.section', sched));
  };
  root.append(pageHead('Повторение', { sub: 'Интервальное повторение: слова возвращаются тогда, когда вы вот-вот их забудете' }), body);
  draw();
  return root;
}
export function numInput(v, min, max, on) { return h('input.input', { type: 'number', value: v, min, max, inputmode: 'numeric', onchange: (e) => { const n = Math.max(min, Math.min(max, +e.target.value || min)); e.target.value = n; on(n); } }); }
