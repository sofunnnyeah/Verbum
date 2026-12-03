import { h, icon, clear } from '../core/dom.js';
import * as D from '../db/data.js';
import { navigate, goBack } from '../core/router.js';
import { courseDialog, categoryDialog, pageHead, confirmDelete, destinationDialog, wordLevelOf } from './common.js';
import { emptyState, ring, openMenu, toast, modal, confirmDialog, stackBar, download, seg } from '../ui/ui.js';
import { wordList } from '../components/wordList.js';
import { programSection, qualityDialog } from './program.js';
import { getLang } from '../domain/languages.js';
import { nWords } from '../core/util.js';
import { launchGame } from '../games/launch.js';
import { LEVEL_COLORS, LEVELS, isDue } from '../domain/srs.js';
import { buildBackup, parseBackup, importBackup } from '../db/backup.js';
import { levelCounts, countQueues, dirsOf } from '../domain/learning.js';
import { S } from '../core/settings.js';
import { on } from '../core/events.js';
import { themeOf, themeStyle } from '../ui/themes.js';
import { stagger } from '../ui/fx.js';

export const courseStats = (courseId) => {
  const ws = D.wordsOfCourse(courseId); const lc = levelCounts(ws, D.state.progress);
  const pct = ws.length ? (lc[2] * 0.3 + lc[3] * 0.7 + lc[4]) / ws.length : 0;
  const q = countQueues({ words: ws, progress: D.state.progress, dirs: dirsOf(S.defaultDir), cfg: S });
  return { count: ws.length, lc, pct, due: q.due, learned: lc[3] + lc[4] };
};

export function courseCard(c) {
  const s = courseStats(c.id);
  return h('div.card.link.course-card', { style: themeStyle(c), onclick: () => navigate('/course/' + c.id), tabindex: 0, onkeydown: (e) => e.key === 'Enter' && navigate('/course/' + c.id) },
        h('div.cover', h('div.emo', c.emoji), h('div.grow', h('h3', c.name), h('div.langs', getLang(c.learnLang).flag + ' ' + getLang(c.learnLang).name, icon('arrow-right'), getLang(c.transLang).flag + ' ' + getLang(c.transLang).name)),
          ring(s.pct, { size: 52, stroke: 6, color: '#fff', label: Math.round(s.pct * 100) + '%' })),
        h('div.body', c.description ? h('div.muted.small', { style: 'display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden' }, c.description) : null,
          stackBar(s.lc.map((v, i) => ({ v, color: LEVEL_COLORS[i], label: LEVELS[i] + ': ' + v }))),
          h('div.stats', c.level ? h('span.badge.primary', c.level) : null, h('span', h('b', s.count), ' слов'), h('span', h('b', s.learned), ' выучено'), s.due ? h('span', { style: 'color:var(--primary);font-weight:700' }, h('b', s.due), ' повторить') : null)));
}

export function coursesView() {
  const root = h('div');
  const draw = () => {
    clear(root);
    const cs = D.courses();
    root.append(pageHead('Курсы', { sub: 'Каждый курс — отдельный язык или тема со своими категориями', actions: [h('button.btn', { onclick: async () => { const { topicCourseDialog } = await import('./topicCourse.js'); const c = await topicCourseDialog(); if (c) navigate('/course/' + c.id); } }, icon('sparkles'), 'Курс по теме'), h('button.btn.primary', { onclick: async () => { const c = await courseDialog(); if (c) navigate('/course/' + c.id); } }, icon('plus'), 'Новый курс')] }));
    if (!cs.length) { root.append(emptyState('📚', 'Создайте первый курс', 'Курс — это набор слов на одном языке: например, «Немецкий A1» или «Латинские термины». Внутри — категории, слова, картинки и озвучка.', [h('button.btn.primary', { onclick: async () => { const c = await courseDialog(); if (c) navigate('/course/' + c.id); } }, icon('plus'), 'Создать курс'), h('button.btn', { onclick: async () => { const { loadDemo } = await import('../domain/demo.js'); await loadDemo(); toast('Демо-курсы добавлены', { type: 'good' }); draw(); } }, icon('sparkles'), 'Загрузить демо-курсы')])); return; }
    const grid = h('div.grid.auto');
    for (const c of cs) {
      grid.append(courseCard(c));
    }
    stagger(grid);
    root.append(grid);
  };
  draw();
  return { el: root, destroy: on('data', () => {}) };
}

function nodeEl(cat, { depth = 0, expanded = new Set(), redraw }) {
  const kids = D.childrenOf(cat.courseId, cat.id);
  const cnt = D.wordsOfCategory(cat.id, true).length;
  const open = expanded.has(cat.id);
  const wrap = h('div.stack.s');
  const menu = (e) => { e.stopPropagation(); openMenu(e.currentTarget, [
    { label: 'Играть', icon: 'play', onClick: () => launchGame({ categoryId: cat.id }) },
    { label: 'Добавить слово', icon: 'plus', onClick: () => navigate(`/word/new?course=${cat.courseId}&cat=${cat.id}`) },
    { label: 'Массовое добавление', icon: 'list', onClick: () => navigate(`/bulk?course=${cat.courseId}&cat=${cat.id}`) },
    { label: 'Подкатегория', icon: 'folder-plus', onClick: async () => { await categoryDialog(null, { courseId: cat.courseId, parentId: cat.id }); expanded.add(cat.id); redraw(); } },
    { sep: true },
    { label: 'Переименовать / изменить', icon: 'pencil', onClick: async () => { await categoryDialog(cat); redraw(); } },
    { label: 'Переместить в…', icon: 'move', onClick: async () => { const d = await destinationDialog('Переместить категорию', { courseId: cat.courseId, categoryId: cat.parentId || '', skipCategoryId: cat.id, okText: 'Переместить' }); if (d && d.courseId === cat.courseId) { try { await D.moveCategory(cat.id, d.categoryId); redraw(); } catch (er) { toast(er.message, { type: 'bad' }); } } else if (d) toast('Категорию можно переносить только внутри курса', { type: 'bad' }); } },
    { label: 'Удалить', icon: 'trash-2', danger: true, onClick: () => deleteCategoryFlow(cat, redraw) },
  ]); };
  wrap.append(h('div.node', { onclick: () => navigate('/category/' + cat.id), tabindex: 0, onkeydown: (e) => e.key === 'Enter' && navigate('/category/' + cat.id) },
    kids.length ? h('button.btn.ghost.icon.sm', { 'aria-label': open ? 'Свернуть' : 'Развернуть', onclick: (e) => { e.stopPropagation(); if (open) expanded.delete(cat.id); else expanded.add(cat.id); redraw(); } }, icon(open ? 'chevron-down' : 'chevron-right')) : h('span', { style: 'width:34px' }),
    h('span.emo', cat.emoji), h('div.grow', h('b', cat.name), cat.kind === 'lesson' ? h('span.badge', { style: 'margin-left:8px' }, 'урок') : null), h('span.muted.small', nWords(cnt)),
    h('button.btn.ghost.icon.sm', { 'aria-label': 'Действия', onclick: menu }, icon('ellipsis'))));
  if (kids.length && open) wrap.append(h('div.children', kids.map((k) => nodeEl(k, { depth: depth + 1, expanded, redraw }))));
  return wrap;
}

export async function deleteCategoryFlow(cat, after) {
  const ids = D.descendantIds(cat.id); const ws = D.words().filter((w) => ids.includes(w.categoryId));
  if (!ws.length && ids.length === 1) { if (await confirmDelete('категорию «' + cat.name + '»')) { await D.deleteCategory(cat.id); toast('Категория удалена'); after?.(true); } return; }
  const m = modal({ title: 'Удалить «' + cat.name + '»?', body: h('p.muted', `Внутри ${ids.length > 1 ? 'подкатегорий: ' + (ids.length - 1) + ', ' : ''}слов: ${ws.length}. Что с ними сделать?`),
    actions: [{ label: 'Отмена', ghost: true },
      { label: 'Перенести слова выше', onClick: async (close) => { await D.deleteCategory(cat.id, { moveTo: { courseId: cat.courseId, categoryId: cat.parentId || null } }); toast('Категория удалена, слова перенесены', { type: 'good' }); close(); after?.(true); return false; } },
      { label: 'Удалить вместе со словами', danger: true, solid: true, onClick: async (close) => { await D.deleteCategory(cat.id); toast('Удалено'); close(); after?.(true); return false; } }] });
}

export function courseView(params) {
  const course = D.getCourse(params.id);
  if (!course) return h('div.empty', h('h3', 'Курс не найден'), h('a.btn', { href: '#/courses' }, 'К курсам'));
  const root = h('div'); const expanded = new Set(D.childrenOf(course.id).map((c) => c.id));
  let wl = null;
  const draw = () => {
    clear(root);
    const c = D.getCourse(course.id); if (!c) return navigate('/courses');
    const s = courseStats(c.id);
    const menu = (e) => openMenu(e.currentTarget, [
      { label: 'Настройки курса', icon: 'settings', onClick: async () => { await courseDialog(c); draw(); } },
      { label: 'Проверка качества материала', icon: 'shield-check', onClick: () => qualityDialog(c.id, draw) },
      { label: 'Подобрать картинки для слов без картинок', icon: 'image', onClick: () => import('./tools.js').then((m) => m.autoImagesDialog(D.wordsOfCourse(c.id).filter((w) => !w.images.length), draw)) },
      { label: 'Экспорт курса (.verbum)', icon: 'download', onClick: async () => { const b = await buildBackup({ courseIds: [c.id], history: false, progress: false }); download(b, c.name.replace(/[\\/:*?"<>|]/g, '_') + '.verbum'); } },
      { label: 'Экспорт в таблицу (CSV)', icon: 'file-text', onClick: async () => { const { wordsToCSV } = await import('../db/backup.js'); download(wordsToCSV(D.wordsOfCourse(c.id)), c.name + '.csv'); } },
      { label: 'Дублировать курс', icon: 'copy', onClick: async () => { const b = await buildBackup({ courseIds: [c.id], history: false, progress: false }); await importBackup(await parseBackup(new File([b], 'x.verbum')), { newIds: true }); const nc = D.courses().sort((a, b) => b.createdAt - a.createdAt)[0]; nc.name = c.name + ' (копия)'; await D.saveCourse(nc); toast('Курс скопирован', { type: 'good' }); navigate('/course/' + nc.id); } },
      { sep: true },
      { label: 'Сбросить прогресс курса', icon: 'rotate-ccw', onClick: async () => { if (await confirmDialog('Сбросить прогресс повторения всех слов курса? Сами слова останутся.', { okText: 'Сбросить' })) { await D.resetProgress(D.wordsOfCourse(c.id).map((w) => w.id)); toast('Прогресс сброшен'); draw(); } } },
      { label: 'Удалить курс', icon: 'trash-2', danger: true, onClick: async () => { if (await confirmDelete('курс «' + c.name + '» вместе со всеми словами (' + s.count + ')')) { await D.deleteCourse(c.id); toast('Курс удалён'); navigate('/courses'); } } },
    ]);
    root.append(h('div.course-hero.themed', { style: themeStyle(c) }, pageHead(c.emoji + ' ' + c.name, { crumbs: [{ label: 'Курсы', href: '/courses' }, { label: c.name }], sub: `${getLang(c.learnLang).flag} ${getLang(c.learnLang).name} → ${getLang(c.transLang).flag} ${getLang(c.transLang).name}${c.description ? ' · ' + c.description : ''}`,
      actions: [h('button.btn.primary', { onclick: () => launchGame({ courseId: c.id }), disabled: !s.count }, icon('play'), 'Играть'), h('button.btn', { onclick: () => navigate('/word/new?course=' + c.id) }, icon('plus'), 'Слово'), h('button.btn', { onclick: () => navigate('/bulk?course=' + c.id) }, icon('list'), 'Списком'), h('button.btn.icon', { onclick: menu, 'aria-label': 'Ещё' }, icon('ellipsis'))] })));
    root.append(h('div.card', h('div.grid.c4', [['Слов', s.count], ['Выучено', s.learned], ['Повторить сегодня', s.due], ['Категорий', D.categoriesOf(c.id).length]].map(([l, n]) => h('div.stat', h('div.n', n), h('div.l', l)))), h('div', { style: 'margin-top:14px' }, stackBar(s.lc.map((v, i) => ({ v, color: LEVEL_COLORS[i], label: LEVELS[i] + ': ' + v })))),
      h('div.row.wrap.tiny.muted', { style: 'margin-top:8px;gap:14px' }, LEVELS.map((l, i) => h('span', h('i', { style: { display: 'inline-block', width: '9px', height: '9px', borderRadius: '3px', background: LEVEL_COLORS[i], marginRight: '5px' } }), l + ' ' + s.lc[i])))));
    root.append(programSection(c, draw));
    // категории
    const roots = D.childrenOf(c.id);
    const cats = h('div.section', h('div.head', h('h3', 'Категории'), h('button.btn.sm', { onclick: async () => { const k = await categoryDialog(null, { courseId: c.id }); if (k) draw(); } }, icon('folder-plus'), 'Категория')),
      roots.length ? h('div.tree', roots.map((k) => nodeEl(k, { expanded, redraw: draw }))) : h('div.empty', { style: 'padding:26px' }, h('div.muted', 'Категорий пока нет. Можно складывать слова прямо в курс или разложить по темам: «Еда», «Животные», «Глаголы»…')));
    root.append(cats);
    wl = wordList({ getWords: () => D.wordsOfCourse(c.id), onChange: draw, empty: emptyState('✍️', 'В курсе пока нет слов', 'Добавьте слово вручную или вставьте сразу много — по одному слову на строку.', [h('button.btn.primary', { onclick: () => navigate('/word/new?course=' + c.id) }, icon('plus'), 'Добавить слово'), h('button.btn', { onclick: () => navigate('/bulk?course=' + c.id) }, icon('list'), 'Добавить списком')]) });
    root.append(h('div.section', h('div.head', h('h3', 'Все слова курса')), wl.el));
  };
  draw();
  const off = on('data', (e) => { if (e?.store === 'progress') return; });
  return { el: root, destroy: off };
}

export function categoryView(params) {
  const cat = D.getCategory(params.id);
  if (!cat) return h('div.empty', h('h3', 'Категория не найдена'), h('a.btn', { href: '#/courses' }, 'К курсам'));
  const root = h('div'); let recursive = false; const expanded = new Set();
  const draw = () => {
    clear(root);
    const c = D.getCategory(cat.id); if (!c) return goBack('/course/' + cat.courseId);
    const course = D.getCourse(c.courseId); const path = D.categoryPath(c.id); const kids = D.childrenOf(c.courseId, c.id);
    const menu = (e) => openMenu(e.currentTarget, [
      { label: 'Изменить категорию', icon: 'pencil', onClick: async () => { await categoryDialog(c); draw(); } },
      { label: 'Подкатегория', icon: 'folder-plus', onClick: async () => { await categoryDialog(null, { courseId: c.courseId, parentId: c.id }); draw(); } },
      { label: 'Подобрать картинки', icon: 'image', onClick: () => import('./tools.js').then((m) => m.autoImagesDialog(D.wordsOfCategory(c.id, true).filter((w) => !w.images.length), draw)) },
      { sep: true }, { label: 'Удалить категорию', icon: 'trash-2', danger: true, onClick: () => deleteCategoryFlow(c, (gone) => { if (gone) goBack('/course/' + c.courseId); }) },
    ]);
    root.append(h('div.course-hero.themed', { style: themeStyle(course) }, pageHead(c.emoji + ' ' + c.name, { crumbs: [{ label: 'Курсы', href: '/courses' }, { label: course.name, href: '/course/' + course.id }, ...path.map((p, i) => (i === path.length - 1 ? { label: p.name } : { label: p.name, href: '/category/' + p.id }))],
      sub: nWords(D.wordsOfCategory(c.id, true).length) + (kids.length ? ' · подкатегорий: ' + kids.length : ''),
      actions: [h('button.btn.primary', { onclick: () => launchGame({ categoryId: c.id }), disabled: !D.wordsOfCategory(c.id, true).length }, icon('play'), 'Играть'), h('button.btn', { onclick: () => navigate(`/word/new?course=${c.courseId}&cat=${c.id}`) }, icon('plus'), 'Слово'), h('button.btn', { onclick: () => navigate(`/bulk?course=${c.courseId}&cat=${c.id}`) }, icon('list'), 'Списком'), h('button.btn.icon', { onclick: menu, 'aria-label': 'Ещё' }, icon('ellipsis'))] })));
    if (kids.length) root.append(h('div.section', { style: 'margin-top:0' }, h('div.head', h('h3', 'Подкатегории')), h('div.tree', kids.map((k) => nodeEl(k, { expanded, redraw: draw })))));
    const wl = wordList({ getWords: () => D.wordsOfCategory(c.id, recursive), onChange: draw, empty: emptyState('✍️', 'В этой категории пока нет слов', '', [h('button.btn.primary', { onclick: () => navigate(`/word/new?course=${c.courseId}&cat=${c.id}`) }, icon('plus'), 'Добавить слово'), h('button.btn', { onclick: () => navigate(`/bulk?course=${c.courseId}&cat=${c.id}`) }, icon('list'), 'Добавить списком')]) });
    root.append(h('div.section', h('div.head', h('h3', 'Слова'), kids.length ? seg([['0', 'Только здесь'], ['1', 'С подкатегориями']], recursive ? '1' : '0', (v) => { recursive = v === '1'; draw(); }) : null), wl.el));
  };
  draw();
  return root;
}
