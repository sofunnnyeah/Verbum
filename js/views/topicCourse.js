// Создание курса «по теме»: готовые наборы / черновик от ИИ с обязательной проверкой / пустой каркас из уроков.
import { h, icon, clear } from '../core/dom.js';
import * as D from '../db/data.js';
import { modal, toast, field, selectEl, seg } from '../ui/ui.js';
import { langSelect } from './common.js';
import { starterFor } from '../domain/starter.js';
import { parseBulk, parseTerm } from '../domain/parser.js';
import { syllabify, sylString } from '../domain/syllables.js';
import { aiEnabled, generateCourseOutline } from '../core/ai.js';
import { getLang } from '../domain/languages.js';
import { THEME_KEYS } from '../ui/themes.js';

const LEVELS = [['', 'Не указан'], ['A1', 'A1'], ['A2', 'A2'], ['B1', 'B1'], ['B2', 'B2'], ['C1', 'C1']];

/** Сборка курса из описания уроков. rows: готовые поля слова. */
export async function buildCourse({ name, description, learn, trans, level, emoji = '📚', lessons, source }) {
  const last = D.courses().length;
  const course = await D.saveCourse(D.newCourse({ name, description, learnLang: learn, transLang: trans, level, emoji, theme: THEME_KEYS[last % THEME_KEYS.length], topics: lessons.map((l) => l.name), meta: { source, createdAt: Date.now() } }));
  const words = []; let order = 0;
  for (const l of lessons) {
    const cat = await D.saveCategory(D.newCategory({ courseId: course.id, name: l.name, emoji: l.emoji || '📁', order: order++ }));
    for (const r of l.rows || []) {
      const w = D.newWord({ courseId: course.id, categoryId: cat.id, lang: learn, transLang: trans, term: r.term, translations: r.translations, pos: r.pos || '', transcription: r.transcription || '', fields: r.fields || {}, examples: r.examples || [], tags: r.tags || [], meta: r.meta });
      try { w.syllables = sylString(await syllabify(w.term, w.lang)); } catch {}
      words.push(w);
    }
  }
  if (words.length) await D.saveWords(words);
  return course;
}
const fromStarter = (pack, lang) => parseBulk(pack.lines.join('\n'), { lang }).entries.map((e) => ({ term: e.term, translations: e.translations, pos: e.pos, fields: e.fields, tags: e.tags, examples: e.examples, meta: { source: 'starter', verified: true, pack: pack.key } }));

export function topicCourseDialog() {
  return new Promise((res) => {
    const last = D.courses().at(-1);
    const st = { mode: 'starter', learn: last?.learnLang || 'de', trans: last?.transLang || 'ru', level: 'A1', name: '', topic: '', lessons: 4, per: 8, picked: new Set(), blank: '', stage: 'form', outline: null, keepUnverified: false };
    const body = h('div.stack'); let closeFn = null; let busy = false;
    const packs = () => starterFor(st.learn, st.trans);
    const finish = (c) => { res(c); closeFn?.(); };

    const form = () => {
      const ps = packs();
      const modes = [['starter', 'Готовые наборы'], ['ai', 'Черновик от ИИ'], ['blank', 'Пустые уроки']];
      body.append(
        h('div.small.muted', 'Курс — это программа: уроки (категории), практика, тесты и итоговое повторение. Приложение не придумывает слова само: готовые наборы написаны вручную, а всё от ИИ вы просматриваете и подтверждаете до создания.'),
        h('div.form-grid', field('Изучаю', langSelect(st.learn, (v) => { st.learn = v; st.picked.clear(); redraw(); })), field('Мои переводы на', langSelect(st.trans, (v) => { st.trans = v; st.picked.clear(); redraw(); }))),
        field('Уровень', selectEl(LEVELS, st.level, (v) => { st.level = v; })),
        seg(modes, st.mode, (v) => { st.mode = v; redraw(); }),
        st.mode === 'starter' ? (ps.length ? h('div.stack.s', h('div.small', 'Выберите темы — каждая станет уроком:'),
          h('div.chips', ps.map((p) => h('button.chip' + (st.picked.has(p.key) ? '.sel' : ''), { type: 'button', onclick: () => { st.picked.has(p.key) ? st.picked.delete(p.key) : st.picked.add(p.key); redraw(); } }, p.emoji + ' ' + p.name + ' · ' + p.lines.length))),
          h('div.tiny.muted', 'Базовая лексика уровня A1. Составлено вручную; ошибки возможны — после создания запустите «Проверка качества».'))
          : h('div.card.flat.muted', `Для пары «${getLang(st.learn).name} → ${getLang(st.trans).name}» готовых наборов пока нет. Выберите «Пустые уроки» или «Черновик от ИИ».`)) : null,
        st.mode === 'ai' ? (aiEnabled() ? h('div.stack.s', field('Тема курса', h('input.input', { value: st.topic, placeholder: 'Например: В ресторане, Путешествия, Работа в офисе', oninput: (e) => { st.topic = e.target.value; } })),
          h('div.form-grid', field('Уроков', selectEl([[2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6']].map(([a, b]) => [String(a), b]), String(st.lessons), (v) => { st.lessons = +v; })), field('Слов в уроке', selectEl([['5', '5'], ['8', '8'], ['10', '10'], ['12', '12']], String(st.per), (v) => { st.per = +v; }))),
          h('div.tiny.muted', 'ИИ составит черновик. Слова с низкой уверенностью будут отмечены и выключены — окончательное решение за вами.'))
          : h('div.card.flat', h('b', 'Нужен ключ ИИ'), h('div.small.muted', 'Добавьте ключ в Настройки → ИИ-помощник. Без него доступны готовые наборы и пустые уроки.'))) : null,
        st.mode === 'blank' ? h('div.stack.s', field('Названия уроков', h('textarea.textarea', { style: 'min-height:90px', value: st.blank, placeholder: 'По одному на строку:\nЕда\nСемья\nПутешествия', oninput: (e) => { st.blank = e.target.value; } }), 'Слова добавите сами — по одному или списком.')) : null,
        field('Название курса', h('input.input', { value: st.name, placeholder: 'Если пусто — подберём автоматически', oninput: (e) => { st.name = e.target.value; } })));
    };

    const review = () => {
      const o = st.outline; let total = 0;
      body.append(h('div.card.flat', h('b', 'Проверьте черновик от ИИ'), h('div.small.muted', 'Исправьте слова и переводы, снимите галочки с сомнительных. Создадутся только отмеченные слова. Слова с низкой уверенностью отключены по умолчанию.')));
      if (o.description) body.append(h('div.small', h('b', 'Описание: '), o.description));
      const counter = h('b'); const upd = () => { total = o.lessons.reduce((s, l) => s + l.words.filter((w) => w.on).length, 0); counter.textContent = total; };
      o.lessons.forEach((l) => body.append(h('div.stack.s', h('h4', (l.emoji || '📁') + ' ' + l.name),
        ...l.words.map((w) => h('div.row.wrap.review-row', { style: 'gap:8px' },
          h('input', { type: 'checkbox', checked: w.on, 'aria-label': 'Включить слово', onchange: (e) => { w.on = e.target.checked; upd(); } }),
          h('input.input', { style: 'flex:1 1 150px', value: w.term, 'aria-label': 'Слово', oninput: (e) => { w.term = e.target.value; } }),
          h('input.input', { style: 'flex:1 1 150px', value: (w.translations || []).join(', '), 'aria-label': 'Перевод', oninput: (e) => { w.translations = e.target.value.split(/[,;]/).map((x) => x.trim()).filter(Boolean); } }),
          h('span.chip' + (w.confidence === 'low' ? '.bad' : w.confidence === 'medium' ? '.warn' : '.good'), { title: 'Уверенность модели' }, { high: 'уверенно', medium: 'проверить', low: 'сомнительно' }[w.confidence] || 'проверить'))))));
      body.append(h('label.row', h('input', { type: 'checkbox', checked: st.keepUnverified, onchange: (e) => { st.keepUnverified = e.target.checked; } }), h('span.small', 'Оставить слова неподтверждёнными — проверю позже (они появятся в «Проверке качества»)')));
      upd(); st.counter = counter;
    };

    function actions() {
      if (st.stage === 'review') return [{ label: 'Назад', ghost: true, keep: true, onClick: () => { st.stage = 'form'; redraw(); return false; } },
        { label: 'Создать курс', primary: true, keep: true, onClick: async () => { await createAI(); return false; } }];
      return [{ label: 'Отмена', ghost: true }, { label: st.mode === 'ai' ? 'Составить черновик' : 'Создать курс', primary: true, keep: true, onClick: async () => { await go(); return false; } }];
    }
    let mdl = null;
    const redraw = () => { clear(body); (st.stage === 'review' ? review : form)(); const f = mdl?.querySelector('.mf'); if (f) f.replaceChildren(...actionsEls()); };
    const actionsEls = () => actions().map((a) => h('button.btn' + (a.primary ? '.primary' : '') + (a.ghost ? '.ghost' : ''), { type: 'button', onclick: async (e) => { if (busy) return; if (!a.keep) closeFn(); else await a.onClick(e); } }, a.label));

    async function go() {
      if (busy) return;
      const nm = (d) => st.name.trim() || d;
      const lv = st.level; const L = getLang(st.learn).name;
      try {
        if (st.mode === 'starter') {
          const sel = packs().filter((p) => st.picked.has(p.key)); if (!sel.length) return toast('Выберите хотя бы одну тему', { type: 'bad' });
          busy = true; const c = await buildCourse({ name: nm(`${L} ${lv || ''}: ${sel.map((p) => p.name).join(', ')}`.replace(/\s+:/, ':').slice(0, 70)), description: `Курс из готовых тем: ${sel.map((p) => p.name).join(', ')}.`, learn: st.learn, trans: st.trans, level: lv, emoji: getLang(st.learn).flag || '📚', source: 'starter', lessons: sel.map((p) => ({ name: p.name, emoji: p.emoji, rows: fromStarter(p, st.learn) })) });
          toast('Курс создан: ' + c.name, { type: 'good' }); return finish(c);
        }
        if (st.mode === 'blank') {
          const names = st.blank.split('\n').map((x) => x.trim()).filter(Boolean); if (!names.length) return toast('Введите хотя бы один урок', { type: 'bad' });
          busy = true; const c = await buildCourse({ name: nm(`${L} ${lv}`.trim()), description: '', learn: st.learn, trans: st.trans, level: lv, emoji: getLang(st.learn).flag || '📚', source: 'blank', lessons: names.map((n) => ({ name: n, emoji: '📁', rows: [] })) });
          toast('Курс создан — добавьте слова в уроки', { type: 'good' }); return finish(c);
        }
        if (!st.topic.trim()) return toast('Введите тему курса', { type: 'bad' });
        if (!aiEnabled()) return toast('Нужен ключ ИИ в настройках', { type: 'bad' });
        busy = true; toast('ИИ составляет черновик…'); mdl?.querySelectorAll('.mf button').forEach((b) => { b.disabled = true; });
        const o = await generateCourseOutline({ topic: st.topic.trim(), lang: st.learn, transLang: st.trans, level: lv, lessons: st.lessons, perLesson: st.per });
        const lessons = (o.lessons || []).filter((l) => l?.name && Array.isArray(l.words)).map((l) => ({ name: String(l.name), emoji: l.emoji, words: l.words.filter((w) => w?.term && w.translations?.length).map((w) => ({ ...w, translations: [].concat(w.translations).map(String), on: w.confidence !== 'low' })) }));
        if (!lessons.length) throw new Error('ИИ не вернул уроков — попробуйте переформулировать тему');
        st.outline = { description: o.description || '', lessons }; st.stage = 'review'; busy = false; redraw();
      } catch (e) { busy = false; mdl?.querySelectorAll('.mf button').forEach((b) => { b.disabled = false; }); toast(e.message || String(e), { type: 'bad' }); }
    }
    async function createAI() {
      if (busy) return; const o = st.outline; busy = true;
      try {
        const verified = !st.keepUnverified;
        const lessons = o.lessons.map((l) => ({ name: l.name, emoji: l.emoji, rows: l.words.filter((w) => w.on && w.term.trim() && w.translations.length).map((w) => {
          const p = parseTerm(w.term.trim(), st.learn, { guessPos: false }); const fields = { ...p.fields }; if (w.plural && !fields.plural) fields.plural = String(w.plural);
          return { term: p.term, translations: w.translations, pos: w.pos && w.pos !== 'other' ? w.pos : p.pos, fields, transcription: p.transcription, examples: w.example ? [{ text: String(w.example), translation: String(w.exampleTr || '') }] : [], meta: { source: 'ai', verified, confidence: w.confidence || 'medium', confirmedAt: verified ? Date.now() : undefined } };
        }) })).filter((l) => l.rows.length);
        if (!lessons.length) { busy = false; return toast('Не выбрано ни одного слова', { type: 'bad' }); }
        const c = await buildCourse({ name: st.name.trim() || st.topic.trim(), description: o.description, learn: st.learn, trans: st.trans, level: st.level, emoji: '✨', source: 'ai', lessons });
        toast('Курс создан: ' + c.name, { type: 'good' }); finish(c);
      } catch (e) { busy = false; toast(e.message || String(e), { type: 'bad' }); }
    }

    const m = modal({ title: 'Курс по теме', wide: true, body, actions: [], onClose: () => res(null) });
    closeFn = () => m.close(); const footer = h('div.mf'); m.el.querySelector('.modal').append(footer); mdl = m.el;
    redraw();
  });
}
