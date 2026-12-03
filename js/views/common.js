import { h, icon, clear } from '../core/dom.js';
import { THEMES, THEME_KEYS, themeStyleKey } from '../ui/themes.js';
import * as D from '../db/data.js';
import { allLanguages, getLang, displayTerm, termMeta, posShort, langFlag } from '../domain/languages.js';
import { modal, field, selectEl, toast, openMenu, lvlEl, confirmDialog } from '../ui/ui.js';
import { wordLevel } from '../domain/srs.js';
import { sayWord } from '../audio/speech.js';
import { navigate } from '../core/router.js';
import { parseSyl } from '../domain/syllables.js';
import { S } from '../core/settings.js';

export const COLORS = ['#4153e8', '#e2434b', '#17a371', '#e08a00', '#8b5cf6', '#0f9bbf', '#d6409f', '#5b6b8c'];
export const EMOJIS = ['📚', '🇩🇪', '🇷🇺', '🇺🇦', '🇬🇧', '🏛️', '🌍', '🍎', '🐶', '🌳', '🏠', '🎓', '💼', '🧠', '🔬', '⚖️', '🎵', '🚗', '✈️', '🍽️', '👕', '💬', '❤️', '⭐', '🔤', '📖', '🧪', '🏥', '💻', '⚽'];

export const langOptions = () => allLanguages().map((l) => [l.code, `${l.flag} ${l.name}`]);
export function langSelect(value, onChange) { return selectEl(langOptions(), value, onChange); }

export function wordLevelOf(w) { return wordLevel(D.getProgress(w.id, 'f'), D.getProgress(w.id, 'r')); }

/** Миниатюра слова: картинка либо первая буква */
export function wordThumb(w, size = 46) {
  const el = h('div.wthumb', { style: { width: size + 'px', height: size + 'px' } }, (w.term || '?')[0]);
  if (w.images?.length) D.mediaURL(w.images[0], true).then((u) => { if (u) { clear(el); el.append(h('img', { src: u, alt: '', loading: 'lazy' })); } });
  return el;
}

export function sylEl(w, { dots = false, plain = false } = {}) {
  const parts = parseSyl(w.syllables);
  const el = h('span.syl' + (dots ? '.dots' : '') + (plain ? '.plain' : ''), parts.map((p) => h('span', p)));
  return el;
}

export function wordRow(w, { onOpen, selectable, selected, onToggle, showCourse, onChange } = {}) {
  const lvl = wordLevelOf(w);
  const course = showCourse ? D.getCourse(w.courseId) : null;
  const star = h('button.btn.ghost.icon.sm' + (w.favorite ? '.on' : ''), { title: 'Избранное', 'aria-label': 'Избранное', onclick: async (e) => { e.stopPropagation(); w.favorite = !w.favorite; await D.saveWord(w); star.classList.toggle('on', w.favorite); onChange?.(); } }, icon('star'));
  if (w.favorite) star.style.color = 'var(--warn)';
  const row = h('div.li' + (selected ? '.sel' : ''), { style: 'cursor:pointer', onclick: (e) => { if (selectable) onToggle?.(); else (onOpen || (() => navigate('/word/' + w.id)))(); } },
    selectable ? h('span.check' + (selected ? '.on' : ''), selected ? icon('check') : null) : null,
    wordThumb(w),
    h('div.grow',
      h('div.row', { style: 'gap:8px;flex-wrap:wrap' },
        h('span.w1', displayTerm(w)),
        w.pos ? h('span.pos-pill', posShort(w.pos)) : null,
        w.transcription ? h('span.faint.small', '[' + w.transcription + ']') : null),
      h('div.w2.truncate', (w.translations || []).join(', ') || h('span.faint', 'нет перевода')),
      h('div.meta',
        h('span.tiny.faint', termMeta(w)),
        course ? h('span.badge', course.emoji + ' ' + course.name) : null,
        ...(w.tags || []).slice(0, 3).map((t) => h('span.badge', '#' + t)))),
    lvlEl(lvl),
    h('div.acts',
      star,
      h('button.btn.ghost.icon.sm', { title: 'Озвучить', 'aria-label': 'Озвучить', onclick: (e) => { e.stopPropagation(); sayWord(w); } }, icon('volume-2'))));
  return row;
}

// ---------- Курс ----------
export function courseDialog(course) {
  const isNew = !course;
  const c = course ? JSON.parse(JSON.stringify(course)) : D.newCourse({ learnLang: D.courses().at(-1)?.learnLang || 'de', transLang: D.courses().at(-1)?.transLang || 'ru' });
  return new Promise((res) => {
    const name = h('input.input', { value: c.name, placeholder: 'Например: Немецкий A1' });
    const desc = h('textarea.textarea', { value: c.description, placeholder: 'Необязательно', style: 'min-height:60px' });
    const emo = h('input.input', { value: c.emoji, style: 'width:70px;text-align:center;font-size:1.3rem', maxlength: 4 });
    const colorRow = h('div.theme-picker');
    const drawColors = () => { clear(colorRow); THEME_KEYS.forEach((k) => { const t = THEMES[k]; const on = (c.theme || 'aurora') === k; colorRow.append(h('button.theme-opt' + (on ? '.sel' : ''), { type: 'button', title: t.name, 'aria-label': 'Мир: ' + t.name, 'aria-pressed': on, style: themeStyleKey(k), onclick: () => { c.theme = k; c.color = t.c[0]; drawColors(); } }, h('span', t.emoji + ' ' + t.name))); }); };
    drawColors();
    const lvlSel = selectEl([['', 'Не указан'], ['A1', 'A1 — начальный'], ['A2', 'A2 — элементарный'], ['B1', 'B1 — средний'], ['B2', 'B2 — выше среднего'], ['C1', 'C1 — продвинутый'], ['C2', 'C2 — свободный']], c.level || '', (v) => { c.level = v; });
    const emoRow = h('div.chips', EMOJIS.map((e) => h('button.chip', { type: 'button', style: 'font-size:1.1rem;padding:2px 8px', onclick: () => { emo.value = e; } }, e)));
    const learn = langSelect(c.learnLang, (v) => (c.learnLang = v));
    const trans = langSelect(c.transLang, (v) => (c.transLang = v));
    // свои поля слова
    const cfBox = h('div.stack.s');
    const drawCF = () => {
      clear(cfBox);
      c.customFields.forEach((f, i) => cfBox.append(h('div.row', h('input.input', { value: f.label, placeholder: 'Название поля', oninput: (e) => { f.label = e.target.value; f.key = f.key || 'cf_' + Math.random().toString(36).slice(2, 7); } }), h('button.btn.ghost.icon.sm', { type: 'button', onclick: () => { c.customFields.splice(i, 1); drawCF(); } }, icon('x')))));
    };
    drawCF();
    const m = modal({ title: isNew ? 'Новый курс' : 'Настройки курса', wide: false, onClose: () => res(null),
      body: h('div.stack',
        field('Название', name),
        h('div.form-grid', field('Изучаю', learn), field('Мои переводы на', trans)),
        field('Описание', desc),
        h('div.form-grid', field('Уровень', lvlSel), field('Значок', emo)), emoRow,
        field('Мир курса', colorRow, 'Цвет и иллюстрация курса на карточках, в играх и на странице курса'),
        h('div.field', h('label', 'Свои поля для слов'), h('div.hint', 'Например: «Этимология», «Мнемоника», «Уровень». Появятся в редакторе каждого слова курса.'), cfBox, h('button.btn.sm', { type: 'button', style: 'align-self:flex-start', onclick: () => { c.customFields.push({ key: 'cf_' + Math.random().toString(36).slice(2, 7), label: '' }); drawCF(); } }, icon('plus'), 'Добавить поле'))),
      actions: [{ label: 'Отмена', ghost: true }, { label: isNew ? 'Создать' : 'Сохранить', primary: true, onClick: async (close) => {
        if (!name.value.trim()) { toast('Введите название курса', { type: 'bad' }); name.focus(); return false; }
        c.name = name.value.trim(); c.description = desc.value.trim(); c.emoji = emo.value.trim() || '📚';
        c.customFields = c.customFields.filter((f) => f.label.trim()).map((f) => ({ ...f, label: f.label.trim() }));
        await D.saveCourse(c); res(c); close(); return false;
      } }] });
  });
}

// ---------- Категория ----------
export function categoryDialog(cat, { courseId, parentId = null } = {}) {
  const isNew = !cat;
  const c = cat ? { ...cat } : D.newCategory({ courseId, parentId });
  return new Promise((res) => {
    const name = h('input.input', { value: c.name, placeholder: 'Например: Еда' });
    const emo = h('input.input', { value: c.emoji, style: 'width:70px;text-align:center;font-size:1.3rem', maxlength: 4 });
    const emoRow = h('div.chips', ['📁', '🍎', '🐶', '🌳', '🏠', '🏫', '💼', '🏃', '🎨', '🧳', '🛒', '👪', '🕒', '🔤', '💬', '🧩'].map((e) => h('button.chip', { type: 'button', style: 'font-size:1.1rem;padding:2px 8px', onclick: () => { emo.value = e; } }, e)));
    const kind = selectEl([['category', 'Категория'], ['lesson', 'Урок']], c.kind, (v) => (c.kind = v));
    modal({ title: isNew ? (parentId ? 'Новая подкатегория' : 'Новая категория') : 'Категория', onClose: () => res(null),
      body: h('div.stack', field('Название', name), h('div.row', field('Значок', emo), field('Тип', kind)), emoRow),
      actions: [{ label: 'Отмена', ghost: true }, { label: isNew ? 'Создать' : 'Сохранить', primary: true, onClick: async (close) => {
        if (!name.value.trim()) { toast('Введите название', { type: 'bad' }); return false; }
        c.name = name.value.trim(); c.emoji = emo.value.trim() || '📁';
        if (isNew) c.order = D.childrenOf(c.courseId, c.parentId).length;
        await D.saveCategory(c); res(c); close(); return false;
      } }] });
  });
}

export function categoryOptions(courseId, { root = '— без категории —', skipId } = {}) {
  const out = [['', root]];
  const walk = (parent, depth) => {
    for (const c of D.childrenOf(courseId, parent)) {
      if (c.id === skipId) continue;
      out.push([c.id, '  '.repeat(depth) + (depth ? '└ ' : '') + c.emoji + ' ' + c.name]); walk(c.id, depth + 1);
    }
  };
  walk(null, 0); return out;
}

/** Диалог выбора места назначения (курс + категория) */
export function destinationDialog(title, { courseId, categoryId = '', okText = 'Переместить', skipCategoryId } = {}) {
  return new Promise((res) => {
    let cid = courseId || D.courses()[0]?.id; let catId = categoryId || '';
    const courseSel = selectEl(D.courses().map((c) => [c.id, c.emoji + ' ' + c.name]), cid, (v) => { cid = v; catId = ''; drawCat(); });
    const catBox = h('div');
    const drawCat = () => { clear(catBox); catBox.append(selectEl(categoryOptions(cid, { skipId: skipCategoryId }), catId, (v) => (catId = v))); };
    drawCat();
    modal({ title, onClose: () => res(null), body: h('div.stack', field('Курс', courseSel), field('Категория', catBox)),
      actions: [{ label: 'Отмена', ghost: true }, { label: okText, primary: true, onClick: (close) => { close(); res({ courseId: cid, categoryId: catId || null }); return false; } }] });
  });
}

export function pageHead(title, { sub, crumbs, actions } = {}) {
  return h('div',
    crumbs ? h('div.crumbs', crumbs.flatMap((c, i) => [i ? icon('chevron-right') : null, c.href ? h('a', { href: '#' + c.href }, c.label) : h('span', c.label)])) : null,
    h('div.page-head', h('div', h('h1', title), sub ? h('div.sub', sub) : null), actions ? h('div.actions', actions) : null));
}
export const confirmDelete = (what) => confirmDialog(`Удалить ${what}? Это действие нельзя отменить.`, { title: 'Удаление', okText: 'Удалить', danger: true });
