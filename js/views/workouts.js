// Конструктор тренировок: список + визуальный редактор шагов.
import { h, icon, clear } from '../core/dom.js';
import * as D from '../db/data.js';
import { navigate } from '../core/router.js';
import { S } from '../core/settings.js';
import { allGames, getGame, GROUPS } from '../games/registry.js';
import { workoutPlan, startPlan } from '../games/launch.js';
import { pageHead, confirmDelete, EMOJIS } from './common.js';
import { selectEl, seg, toast, emptyState, field, switchEl, modal, btn } from '../ui/ui.js';
import { uid, nWords } from '../core/util.js';
import { hasTranslation } from '../domain/learning.js';
import { getLang } from '../domain/languages.js';

const DIFF = [['any', 'Любые слова'], ['new', 'Только новые'], ['weak', 'Слабые (уровни 0–2)'], ['strong', 'Хорошо знаю (3–4)']];
const DIR = [['f', 'Слово → перевод'], ['r', 'Перевод → слово'], ['mixed', 'Вперемешку']];

export const PRESETS = [
  { name: 'Разминка за 5 минут', emoji: '☕', wordCount: 10, steps: [{ mode: 'cards', count: 6 }, { mode: 'quiz', count: 6 }, { mode: 'typing', count: 4 }] },
  { name: 'Слова на слух', emoji: '🎧', wordCount: 12, steps: [{ mode: 'listening', count: 6 }, { mode: 'syllables', count: 4 }, { mode: 'typing', count: 4 }] },
  { name: 'Глубокая тренировка', emoji: '🏋️', wordCount: 20, steps: [{ mode: 'cards', count: 8 }, { mode: 'quiz', count: 10 }, { mode: 'letters', count: 6 }, { mode: 'match', count: 6 }, { mode: 'typing', count: 10 }, { mode: 'speed', count: 10, seconds: 60 }] },
  { name: 'Скоростной раунд', emoji: '⚡', wordCount: 15, timeLimit: 3, steps: [{ mode: 'quiz', count: 8 }, { mode: 'speed', count: 15, seconds: 45 }] },
];

function stepsSummary(wk) { return (wk.steps || []).map((s) => getGame(s.mode)?.name || s.mode).join(' → ') || 'нет шагов'; }
function scopeSummary(wk) {
  const sc = wk.scope || {}; const parts = [];
  if (sc.courseIds?.length) parts.push(sc.courseIds.map((id) => D.getCourse(id)?.name).filter(Boolean).join(', '));
  if (sc.categoryIds?.length) parts.push('категорий: ' + sc.categoryIds.length);
  if (sc.tags?.length) parts.push('#' + sc.tags.join(' #'));
  if (sc.favorites) parts.push('избранное');
  return parts.join(' · ') || 'все слова';
}
function start(wk) {
  const plan = workoutPlan(wk);
  if (!plan) { toast('Не удалось собрать тренировку: проверьте область слов и шаги — слов или подходящих режимов не хватает', { type: 'bad', ms: 5000 }); return; }
  startPlan(plan);
}

export function workoutsView() {
  const root = h('div'); const body = h('div');
  const draw = () => {
    clear(body);
    const list = D.workouts();
    if (!list.length) body.append(emptyState('🏋️', 'Своих тренировок пока нет', 'Соберите последовательность из игр, выберите слова и запускайте одним нажатием. Можно начать с готового шаблона.', [btn('Новая тренировка', { cls: 'primary', icon: 'plus', onClick: create })]));
    else body.append(h('div.grid.auto', list.map((wk) => h('div.card.stack',
      h('div.row', h('div.wthumb', { style: 'font-size:1.4rem' }, wk.emoji || '🏋️'), h('div.grow', h('b', wk.name), h('div.tiny.muted', `${nWords(wk.wordCount || 20)} · ${scopeSummary(wk)}`))),
      h('div.small.muted', stepsSummary(wk)),
      h('div.row', btn('Начать', { cls: 'primary', icon: 'play', onClick: () => start(wk) }), btn('Изменить', { icon: 'pencil', onClick: () => navigate('/workout/' + wk.id) }),
        btn('', { cls: 'ghost icon', icon: 'copy', title: 'Дублировать', onClick: async () => { await D.saveWorkout({ ...structuredClone(wk), id: uid(), name: wk.name + ' (копия)', createdAt: 0 }); draw(); } }),
        btn('', { cls: 'ghost icon danger', icon: 'trash-2', title: 'Удалить', onClick: async () => { if (await confirmDelete('тренировку «' + wk.name + '»')) { await D.deleteWorkout(wk.id); draw(); } } }))))));
    body.append(h('div.section', h('div.head', h('h3', 'Готовые шаблоны'), h('span.muted.small', 'Добавляются в ваш список, дальше их можно менять')),
      h('div.grid.auto-s', PRESETS.map((p) => h('button.card.link.game-tile', { type: 'button', onclick: async () => { const wk = await D.saveWorkout({ id: uid(), scope: {}, difficulty: 'any', hints: true, dir: S.defaultDir, ...structuredClone(p), steps: p.steps.map((s) => ({ ...s, id: uid() })) }); navigate('/workout/' + wk.id); } },
        h('div.gi', { style: 'font-size:1.4rem' }, p.emoji), h('div.gn', p.name), h('div.gd', p.steps.map((s) => getGame(s.mode)?.name).join(' → ')))))));
  };
  const create = async () => { const wk = await D.saveWorkout({ id: uid(), name: 'Моя тренировка', emoji: '🏋️', scope: {}, difficulty: 'any', wordCount: 20, timeLimit: 0, hints: true, dir: S.defaultDir, steps: [{ id: uid(), mode: 'quiz', count: 8 }, { id: uid(), mode: 'typing', count: 6 }] }); navigate('/workout/' + wk.id); };
  root.append(pageHead('Тренировки', { sub: 'Собственные программы из нескольких игр подряд', actions: [btn('Новая тренировка', { cls: 'primary', icon: 'plus', onClick: create })] }), body);
  draw();
  return root;
}

export function workoutView({ id }) {
  const wk = structuredClone(D.state.workouts.get(id) || null);
  if (!wk) return emptyState('🤷', 'Тренировка не найдена', '', [btn('К списку', { onClick: () => navigate('/workouts') })]);
  wk.scope = wk.scope || {}; wk.steps = wk.steps || [];
  let dirty = false; const touch = () => { dirty = true; saveBtn.disabled = false; };
  const save = async () => { await D.saveWorkout(wk); dirty = false; saveBtn.disabled = true; toast('Сохранено', { type: 'good' }); };
  const saveBtn = btn('Сохранить', { cls: 'primary', icon: 'check', onClick: save }); saveBtn.disabled = true;
  const root = h('div');
  const eligibleCount = () => { const probe = { ...wk, steps: [] }; const sc = wk.scope; let words = D.words().filter(hasTranslation);
    if (sc.courseIds?.length) words = words.filter((w) => sc.courseIds.includes(w.courseId));
    if (sc.categoryIds?.length) { const ids = new Set(sc.categoryIds.flatMap((c) => D.descendantIds(c))); words = words.filter((w) => ids.has(w.categoryId)); }
    if (sc.tags?.length) words = words.filter((w) => sc.tags.some((t) => (w.tags || []).includes(t)));
    if (sc.favorites) words = words.filter((w) => w.favorite); return words.length; };

  // --- основные настройки
  const info = h('div.muted.small');
  const updInfo = () => { info.textContent = `Под область подходит ${nWords(eligibleCount())}. Берётся до ${wk.wordCount || 20} слов.`; };
  const tagList = D.allTags().map((t) => t[0]);
  const courseChips = h('div.row.wrap');
  const drawCourses = () => { clear(courseChips); D.courses().forEach((c) => { const on = wk.scope.courseIds?.includes(c.id); courseChips.append(h('button.chip' + (on ? '.sel' : ''), { type: 'button', onclick: () => { const a = new Set(wk.scope.courseIds || []); on ? a.delete(c.id) : a.add(c.id); wk.scope.courseIds = [...a]; wk.scope.categoryIds = (wk.scope.categoryIds || []).filter((cid) => a.has(D.getCategory(cid)?.courseId)); touch(); drawCourses(); drawCats(); updInfo(); } }, c.emoji + ' ' + c.name)); }); };
  const catBox = h('div.row.wrap');
  const drawCats = () => { clear(catBox); const cids = wk.scope.courseIds || []; if (!cids.length) { catBox.append(h('span.muted.small', 'Выберите курс, чтобы ограничить категориями')); return; }
    cids.forEach((cid) => D.categoriesOf(cid).forEach((cat) => { const on = wk.scope.categoryIds?.includes(cat.id); catBox.append(h('button.chip' + (on ? '.sel' : ''), { type: 'button', onclick: () => { const a = new Set(wk.scope.categoryIds || []); on ? a.delete(cat.id) : a.add(cat.id); wk.scope.categoryIds = [...a]; touch(); drawCats(); updInfo(); } }, cat.emoji + ' ' + D.categoryPath(cat.id))); })); };
  const tagBox = h('div.row.wrap');
  const drawTags = () => { clear(tagBox); if (!tagList.length) { tagBox.append(h('span.muted.small', 'Тегов пока нет')); return; } tagList.slice(0, 40).forEach((t) => { const on = wk.scope.tags?.includes(t); tagBox.append(h('button.chip' + (on ? '.sel' : ''), { type: 'button', onclick: () => { const a = new Set(wk.scope.tags || []); on ? a.delete(t) : a.add(t); wk.scope.tags = [...a]; touch(); drawTags(); updInfo(); } }, '#' + t)); }); };

  const main = h('div.card.stack',
    h('div.form-grid', field('Название', h('input.input', { value: wk.name, oninput: (e) => { wk.name = e.target.value; touch(); } })),
      field('Значок', selectEl(EMOJIS.slice(0, 40).concat(['🏋️', '⚡', '☕', '🎧']).filter((v, i, a) => a.indexOf(v) === i).map((e) => [e, e]), wk.emoji || '🏋️', (v) => { wk.emoji = v; touch(); }))),
    h('div.stack.s', h('b', 'Какие слова'), h('div.muted.small', 'Курсы'), courseChips, h('div.muted.small', 'Категории'), catBox, h('div.muted.small', 'Теги'), tagBox,
      h('label.row', { style: 'cursor:pointer' }, switchEl(!!wk.scope.favorites, (v) => { wk.scope.favorites = v; touch(); updInfo(); }), 'Только избранные'), info),
    h('div.form-grid',
      field('Сколько слов', h('input.input', { type: 'number', min: 3, max: 200, value: wk.wordCount || 20, onchange: (e) => { wk.wordCount = Math.max(3, Math.min(200, +e.target.value || 20)); e.target.value = wk.wordCount; touch(); updInfo(); } })),
      field('Сложность', selectEl(DIFF, wk.difficulty || 'any', (v) => { wk.difficulty = v; touch(); })),
      field('Направление', selectEl(DIR, wk.dir || S.defaultDir, (v) => { wk.dir = v; touch(); })),
      field('Лимит времени, минут', h('input.input', { type: 'number', min: 0, max: 120, value: wk.timeLimit || 0, onchange: (e) => { wk.timeLimit = Math.max(0, +e.target.value || 0); touch(); } }), '0 — без лимита')),
    h('label.row', { style: 'cursor:pointer' }, switchEl(wk.hints !== false, (v) => { wk.hints = v; touch(); }), 'Разрешить подсказки'));

  // --- шаги
  const stepsBox = h('div.stack.s');
  const drawSteps = () => {
    clear(stepsBox);
    if (!wk.steps.length) stepsBox.append(h('div.muted.small', 'Добавьте хотя бы один шаг'));
    wk.steps.forEach((st, i) => {
      const g = getGame(st.mode);
      const move = (d) => { const j = i + d; if (j < 0 || j >= wk.steps.length) return; [wk.steps[i], wk.steps[j]] = [wk.steps[j], wk.steps[i]]; touch(); drawSteps(); };
      stepsBox.append(h('div.card.row.wrap.step-row', { style: 'padding:10px 12px' },
        h('div.gi', { style: 'width:38px;height:38px;flex:none' }, icon(g?.icon || 'gamepad-2')),
        h('div.grow', { style: 'min-width:140px' }, h('b', (i + 1) + '. ' + (g?.name || st.mode)), h('div.tiny.muted', g?.desc || '')),
        g?.kind === 'board' && st.mode !== 'speed' ? null : h('label.row.small', 'Вопросов', h('input.input', { type: 'number', min: 1, max: 50, style: 'width:70px', value: st.count || 5, onchange: (e) => { st.count = Math.max(1, Math.min(50, +e.target.value || 5)); touch(); } })),
        st.mode === 'speed' ? h('label.row.small', 'Секунд', h('input.input', { type: 'number', min: 15, max: 300, style: 'width:76px', value: st.seconds || 60, onchange: (e) => { st.seconds = Math.max(15, Math.min(300, +e.target.value || 60)); touch(); } })) : null,
        selectEl([['', 'Как в тренировке'], ...DIR], st.dir || '', (v) => { st.dir = v || undefined; touch(); }),
        h('div.row', { style: 'gap:2px' }, btn('', { cls: 'ghost icon sm', icon: 'chevron-up', title: 'Выше', onClick: () => move(-1) }), btn('', { cls: 'ghost icon sm', icon: 'chevron-down', title: 'Ниже', onClick: () => move(1) }), btn('', { cls: 'ghost icon sm danger', icon: 'x', title: 'Убрать шаг', onClick: () => { wk.steps.splice(i, 1); touch(); drawSteps(); } }))));
    });
  };
  const addStep = () => {
    const body = h('div.stack');
    const m = modal({ title: 'Добавить шаг', body, wide: true });
    for (const grp of GROUPS) { const list = allGames().filter((g) => g.group === grp); if (!list.length) continue;
      body.append(h('b', grp), h('div.grid.auto-s', list.map((g) => h('button.card.link.game-tile', { type: 'button', onclick: () => { wk.steps.push({ id: uid(), mode: g.id, count: g.kind === 'board' ? 6 : 5, ...(g.id === 'speed' ? { seconds: 60 } : {}) }); touch(); drawSteps(); m.close(); } }, h('div.gi', icon(g.icon)), h('div.gn', g.name), h('div.gd', g.desc))))); }
  };

  root.append(pageHead(wk.name, { crumbs: [{ label: 'Тренировки', href: '/workouts' }, { label: 'Редактор' }], actions: [saveBtn, btn('Сохранить и начать', { icon: 'play', onClick: async () => { await save(); start(wk); } })] }),
    h('div.grid.c2', { style: 'align-items:start' }, main,
      h('div.card.stack', h('div.row.between', h('h3', 'Шаги'), btn('Добавить шаг', { icon: 'plus', onClick: addStep })), h('div.muted.small', 'Шаги выполняются сверху вниз. Слова распределяются между шагами автоматически; ошибки учитываются в интервальном повторении.'), stepsBox)));
  drawCourses(); drawCats(); drawTags(); drawSteps(); updInfo();
  return { el: root, destroy() {} };
}
