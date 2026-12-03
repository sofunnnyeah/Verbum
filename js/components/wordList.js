import { h, icon, clear } from '../core/dom.js';
import * as D from '../db/data.js';
import { wordRow, wordLevelOf, destinationDialog, langOptions } from '../views/common.js';
import { selectEl, toast, confirmDialog, promptDialog, emptyState, openMenu } from '../ui/ui.js';
import { POS, displayTerm, allLanguages } from '../domain/languages.js';
import { debounce, nWords } from '../core/util.js';
import { navigate } from '../core/router.js';
import { launchGame } from '../games/launch.js';
import { isDue } from '../domain/srs.js';

const SORTS = [['new', 'Сначала новые'], ['old', 'Сначала старые'], ['az', 'По алфавиту (слово)'], ['tr', 'По алфавиту (перевод)'], ['level', 'По уровню (слабые сначала)'], ['hard', 'Сложные сначала'], ['due', 'Скоро на повтор'], ['upd', 'Недавно изменённые']];
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/**
 * Список слов с поиском, фильтрами, сортировкой, выбором и массовыми действиями.
 * opts: {getWords:()=>Word[], showCourse, extraFilters:bool (курс/язык), empty:Node, addHref}
 */
export function wordList(opts) {
  const st = { q: '', sort: opts.sort || 'new', pos: '', tag: '', level: '', fav: false, img: '', lang: '', course: '', shown: 60, sel: new Set(), selecting: false };
  const root = h('div');
  const listBox = h('div');
  const bar = h('div');
  const countEl = h('span.muted.small');
  let filtersOpen = false;
  const filtersBox = h('div.card.flat', { style: 'display:none;margin-bottom:12px' });

  const q = h('input.input', { placeholder: 'Поиск по слову, переводу, тегам, заметкам…', type: 'search', oninput: debounce((e) => { st.q = e.target.value; st.shown = 60; draw(); }, 150) });
  const sortSel = selectEl(SORTS, st.sort, (v) => { st.sort = v; draw(); });
  sortSel.style.maxWidth = '230px';

  function filtered() {
    let ws = opts.getWords();
    if (st.course) ws = ws.filter((w) => w.courseId === st.course);
    if (st.lang) ws = ws.filter((w) => w.lang === st.lang);
    if (st.pos) ws = ws.filter((w) => w.pos === st.pos);
    if (st.tag) ws = ws.filter((w) => (w.tags || []).includes(st.tag));
    if (st.fav) ws = ws.filter((w) => w.favorite);
    if (st.img === 'with') ws = ws.filter((w) => w.images?.length); else if (st.img === 'without') ws = ws.filter((w) => !w.images?.length);
    else if (st.img === 'noaudio') ws = ws.filter((w) => !w.audio?.length);
    if (st.level !== '') ws = ws.filter((w) => (st.level === 'due' ? (isDue(D.getProgress(w.id, 'f')) || isDue(D.getProgress(w.id, 'r'))) : wordLevelOf(w) === +st.level));
    if (st.q.trim()) {
      const s = norm(st.q.trim());
      ws = ws.filter((w) => norm([w.term, (w.translations || []).join(' '), (w.tags || []).join(' '), w.notes, w.definition, w.transcription, w.fields?.plural, w.fields?.genitive].join(' ')).includes(s));
    }
    const lv = (w) => wordLevelOf(w);
    const ease = (w) => Math.min(D.getProgress(w.id, 'f')?.ease ?? 9, D.getProgress(w.id, 'r')?.ease ?? 9);
    const due = (w) => Math.min(D.getProgress(w.id, 'f')?.due || 9e15, D.getProgress(w.id, 'r')?.due || 9e15);
    const cmp = { new: (a, b) => b.createdAt - a.createdAt, old: (a, b) => a.createdAt - b.createdAt, az: (a, b) => a.term.localeCompare(b.term, undefined, { sensitivity: 'base' }), tr: (a, b) => (a.translations[0] || '').localeCompare(b.translations[0] || '', 'ru'), level: (a, b) => lv(a) - lv(b), hard: (a, b) => ease(a) - ease(b), due: (a, b) => due(a) - due(b), upd: (a, b) => b.updatedAt - a.updatedAt }[st.sort];
    return ws.slice().sort(cmp);
  }

  function drawFilters() {
    clear(filtersBox);
    const all = opts.getWords();
    const tags = [...new Set(all.flatMap((w) => w.tags || []))].sort();
    const row = h('div.form-grid');
    if (opts.extraFilters) {
      row.append(h('div.field', h('label', 'Курс'), selectEl([['', 'Все курсы'], ...D.courses().map((c) => [c.id, c.emoji + ' ' + c.name])], st.course, (v) => { st.course = v; draw(); })));
      row.append(h('div.field', h('label', 'Язык'), selectEl([['', 'Все языки'], ...langOptions()], st.lang, (v) => { st.lang = v; draw(); })));
    }
    row.append(h('div.field', h('label', 'Часть речи'), selectEl([['', 'Любая'], ...POS.map((p) => [p.key, p.label])], st.pos, (v) => { st.pos = v; draw(); })));
    row.append(h('div.field', h('label', 'Тег'), selectEl([['', 'Любой'], ...tags.map((t) => [t, '#' + t])], st.tag, (v) => { st.tag = v; draw(); })));
    row.append(h('div.field', h('label', 'Освоение'), selectEl([['', 'Любое'], ['due', 'Пора повторять'], ['0', 'Новые'], ['1', 'Изучаются'], ['2', 'Знакомые'], ['3', 'Хорошо знаю'], ['4', 'Выучены']], st.level, (v) => { st.level = v; draw(); })));
    row.append(h('div.field', h('label', 'Медиа'), selectEl([['', 'Любое'], ['with', 'С картинкой'], ['without', 'Без картинки'], ['noaudio', 'Без своей озвучки']], st.img, (v) => { st.img = v; draw(); })));
    filtersBox.append(row, h('div.row', { style: 'margin-top:12px' }, h('label.row', { style: 'cursor:pointer' }, h('span.switch', h('input', { type: 'checkbox', checked: st.fav, onchange: (e) => { st.fav = e.target.checked; draw(); } }), h('i')), 'Только избранное'),
      h('button.btn.ghost.sm', { onclick: () => { Object.assign(st, { pos: '', tag: '', level: '', fav: false, img: '', lang: '', course: '' }); drawFilters(); draw(); } }, 'Сбросить')));
  }
  const filterBtn = h('button.btn', { onclick: () => { filtersOpen = !filtersOpen; filtersBox.style.display = filtersOpen ? '' : 'none'; filterBtn.classList.toggle('on', filtersOpen); if (filtersOpen) drawFilters(); } }, icon('funnel'), 'Фильтры');
  const selBtn = h('button.btn', { onclick: () => { st.selecting = !st.selecting; if (!st.selecting) st.sel.clear(); selBtn.classList.toggle('on', st.selecting); draw(); } }, icon('square-check'), 'Выбрать');

  function drawBar(ws) {
    clear(bar); if (!st.selecting) return;
    const ids = [...st.sel];
    const ex = (fn) => async () => { if (!ids.length) return toast('Сначала отметьте слова', { type: 'bad' }); await fn(ids); };
    bar.append(h('div.selbar',
      h('b', 'Выбрано: ' + ids.length),
      h('button.btn.sm', { onclick: () => { if (st.sel.size === ws.length) st.sel.clear(); else ws.forEach((w) => st.sel.add(w.id)); draw(); } }, st.sel.size === ws.length && ws.length ? 'Снять выбор' : 'Выбрать все (' + ws.length + ')'),
      h('button.btn.sm', { onclick: ex(async (ids) => { const first = D.getWord(ids[0]); const d = await destinationDialog('Переместить ' + nWords(ids.length), { courseId: first.courseId, categoryId: first.categoryId }); if (d) { await D.moveWords(ids, d.courseId, d.categoryId); toast('Перемещено', { type: 'good' }); st.sel.clear(); opts.onChange?.(); } }) }, icon('move'), 'Переместить'),
      h('button.btn.sm', { onclick: ex(async (ids) => { await D.duplicateWords(ids); toast('Копии созданы', { type: 'good' }); st.sel.clear(); opts.onChange?.(); }) }, icon('copy'), 'Дублировать'),
      h('button.btn.sm', { onclick: ex(async (ids) => { const t = await promptDialog('Добавить тег ко всем выбранным', { placeholder: 'например: еда', okText: 'Добавить' }); if (t) { const tag = t.replace(/^#/, ''); const ws2 = ids.map(D.getWord); ws2.forEach((w) => { if (!w.tags.includes(tag)) w.tags.push(tag); }); await D.saveWords(ws2); toast('Тег добавлен', { type: 'good' }); opts.onChange?.(); } }) }, icon('tag'), 'Тег'),
      h('button.btn.sm', { onclick: ex(async (ids) => { const ws2 = ids.map(D.getWord); const on = !ws2.every((w) => w.favorite); ws2.forEach((w) => (w.favorite = on)); await D.saveWords(ws2); opts.onChange?.(); }) }, icon('star'), 'Избранное'),
      h('button.btn.sm', { onclick: ex((ids) => launchGame({ wordIds: ids })) }, icon('play'), 'Тренировать'),
      h('button.btn.sm', { onclick: ex(async (ids) => { if (await confirmDialog('Сбросить прогресс повторения у ' + nWords(ids.length) + '?', { okText: 'Сбросить' })) { await D.resetProgress(ids); toast('Прогресс сброшен'); opts.onChange?.(); } }) }, icon('rotate-ccw'), 'Сбросить прогресс'),
      h('button.btn.sm', { onclick: ex(async (ids) => { if (await confirmDialog('Удалить ' + nWords(ids.length) + '? Это действие нельзя отменить.', { danger: true, okText: 'Удалить', title: 'Удаление' })) { await D.removeWords(ids); st.sel.clear(); toast('Удалено'); opts.onChange?.(); } }) }, icon('trash-2'), 'Удалить')));
  }

  function draw() {
    const ws = filtered();
    countEl.textContent = ws.length === opts.getWords().length ? nWords(ws.length) : `${ws.length} из ${opts.getWords().length}`;
    drawBar(ws);
    clear(listBox);
    if (!ws.length) { listBox.append(opts.getWords().length ? emptyState('🔍', 'Ничего не найдено', 'Измените запрос или сбросьте фильтры.') : (opts.empty || emptyState('📝', 'Здесь пока нет слов', ''))); return; }
    const list = h('div.list');
    ws.slice(0, st.shown).forEach((w) => list.append(wordRow(w, { showCourse: opts.showCourse, selectable: st.selecting, selected: st.sel.has(w.id), onToggle: () => { if (st.sel.has(w.id)) st.sel.delete(w.id); else st.sel.add(w.id); draw(); }, onChange: () => {} })));
    listBox.append(list);
    if (ws.length > st.shown) listBox.append(h('div', { style: 'text-align:center;margin-top:14px' }, h('button.btn', { onclick: () => { st.shown += 100; draw(); } }, 'Показать ещё (' + (ws.length - st.shown) + ')')));
  }
  root.append(h('div.toolbar', h('div.search', icon('search'), q), sortSel, filterBtn, selBtn), filtersBox, h('div', { style: 'margin:-4px 0 10px' }, countEl), bar, listBox);
  draw();
  return { el: root, refresh: draw, state: st, words: filtered };
}
