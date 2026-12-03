import { h, icon, clear } from '../core/dom.js';
import * as D from '../db/data.js';
import { navigate, goBack } from '../core/router.js';
import { pageHead, categoryOptions, courseDialog, categoryDialog } from './common.js';
import { wordList } from '../components/wordList.js';
import { emptyState, selectEl, field, toast, seg, pickFile, chipInput } from '../ui/ui.js';
import { parseBulk, COLUMN_KEYS, COLUMN_LABELS, detectSeparator, parseTerm, splitTranslations } from '../domain/parser.js';
import { syllabify, sylString } from '../domain/syllables.js';
import { displayTerm, getLang, posShort } from '../domain/languages.js';
import { nWords } from '../core/util.js';
import { aiEnabled, generateSet } from '../core/ai.js';
import { sayWord } from '../audio/speech.js';

export function dictionaryView() {
  const root = h('div');
  const draw = () => {
    clear(root);
    root.append(pageHead('Словарь', { sub: 'Все слова из всех курсов в одном месте', actions: [h('button.btn.primary', { onclick: () => { if (!D.courses().length) return navigate('/courses'); navigate('/word/new?course=' + (D.courses()[0].id)); } }, icon('plus'), 'Новое слово'), h('button.btn', { onclick: () => navigate('/bulk') }, icon('list'), 'Списком')] }));
    const wl = wordList({ getWords: () => D.words(), showCourse: true, extraFilters: true, onChange: draw, empty: emptyState('📖', 'Словарь пуст', 'Создайте курс и добавьте первые слова.', [h('button.btn.primary', { onclick: () => navigate('/courses') }, 'К курсам')]) });
    root.append(wl.el);
  };
  draw();
  return root;
}

const SEP_OPTIONS = [['auto', 'Определить автоматически'], [' = ', ' = '], [' — ', ' — (длинное тире)'], [' - ', ' - (дефис с пробелами)'], ['\t', 'Табуляция (из Excel/Sheets)'], [';', ';'], ['|', '|'], [',', ', (CSV)']];

export function bulkView(params, query) {
  if (!D.courses().length) return h('div.empty', h('h3', 'Сначала создайте курс'), h('button.btn.primary', { onclick: async () => { const c = await courseDialog(); if (c) navigate('/bulk?course=' + c.id); } }, 'Создать курс'));
  let courseId = D.getCourse(query.course)?.id || D.courses()[0].id; let catId = query.cat || '';
  const st = { mode: 'quick', sep: 'auto', cols: null, guessPos: true, syl: true, skipDup: true, text: '', tags: [] };
  const root = h('div.stack.l'); const body = h('div.stack.l');
  const course = () => D.getCourse(courseId);

  // ---- место назначения ----
  const dest = h('div.card');
  function drawDest() {
    clear(dest);
    const catSel = selectEl([...categoryOptions(courseId), ['__new', '＋ Новая категория…']], catId, async (v) => { if (v === '__new') { const k = await categoryDialog(null, { courseId }); catId = k?.id || ''; drawDest(); } else catId = v; });
    dest.append(h('div.form-grid', field('Курс', selectEl(D.courses().map((c) => [c.id, c.emoji + ' ' + c.name]), courseId, (v) => { courseId = v; catId = ''; drawDest(); drawBody(); })), field('Категория', catSel)),
      h('div.muted.small', { style: 'margin-top:8px' }, `Язык слов: ${getLang(course().learnLang).flag} ${getLang(course().learnLang).name} · перевод: ${getLang(course().transLang).flag} ${getLang(course().transLang).name}`));
  }

  async function createWords(entries) {
    const c = course(); const existing = new Set(D.wordsOfCourse(c.id).map((w) => w.term.toLowerCase()));
    const out = []; let dup = 0;
    for (const e of entries) {
      if (st.skipDup && existing.has(e.term.toLowerCase())) { dup++; continue; }
      existing.add(e.term.toLowerCase());
      const w = D.newWord({ courseId: c.id, categoryId: catId || null, lang: c.learnLang, transLang: c.transLang, term: e.term, translations: e.translations, pos: e.pos || '', transcription: e.transcription || '', fields: e.fields || {}, examples: e.examples || [], notes: e.notes || '', definition: e.definition || '', tags: [...new Set([...(e.tags || []), ...st.tags])] });
      if (st.syl) w.syllables = sylString(await syllabify(w.term, w.lang));
      out.push(w);
    }
    await D.saveWords(out);
    return { added: out, dup };
  }

  // ---- быстрый ввод ----
  function drawQuick() {
    const term = h('input.input.big', { placeholder: 'Слово (например: der Hund)', autocapitalize: 'off', spellcheck: false, enterkeyhint: 'next' });
    const tr = h('input.input.big', { placeholder: 'Перевод (несколько — через запятую)', enterkeyhint: 'done' });
    const feed = h('div.list', { style: 'margin-top:10px' });
    const add = async () => {
      if (!term.value.trim()) { term.focus(); return; }
      const p = parseTerm(term.value, course().learnLang, { guessPos: st.guessPos });
      const e = { term: p.term, translations: splitTranslations(tr.value), pos: p.pos, fields: p.fields, tags: p.tags, transcription: p.transcription };
      const { added, dup } = await createWords([e]);
      if (!added.length) { toast('Такое слово уже есть в курсе', { type: 'bad' }); return; }
      const w = added[0];
      feed.prepend(h('div.li', h('span.badge.good', icon('check')), h('div.grow', h('span.w1', displayTerm(w)), h('div.w2', w.translations.join(', ') || '—')), h('button.btn.ghost.icon.sm', { onclick: () => sayWord(w) }, icon('volume-2')), h('button.btn.ghost.sm', { onclick: () => navigate('/word/' + w.id) }, 'Изменить')));
      while (feed.children.length > 8) feed.lastChild.remove();
      term.value = ''; tr.value = ''; term.focus();
    };
    term.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (term.value.includes('=') || term.value.includes('—')) { const [a, ...b] = term.value.split(/\s*[=—–]\s*/); term.value = a; tr.value = b.join(', '); add(); } else tr.focus(); } });
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    body.append(h('div.card.stack', h('div.muted.small', 'Введите слово, нажмите Enter, введите перевод и снова Enter — слово сохранено, курсор вернулся на ввод слова. Артикль и множественное число распознаются: «der Hund, -e», «rosa, rosae f.».'),
      term, tr, h('button.btn.primary', { onclick: add }, icon('plus'), 'Добавить слово'), feed));
    setTimeout(() => term.focus(), 50);
  }

  // ---- список текстом ----
  function drawList(initialText = '') {
    const ta = h('textarea.textarea', { style: 'min-height:200px;font-family:var(--font-word);font-size:1.02rem', placeholder: 'der Hund, -e = собака, пёс\ndie Katze, -n = кошка\nschnell = быстрый #прилагательные\n\nИли вставьте столбцы из Excel / Google Таблиц', spellcheck: false });
    ta.value = initialText || st.text;
    const preview = h('div'); const info = h('div.small.muted');
    const sepSel = selectEl(SEP_OPTIONS, st.sep, (v) => { st.sep = v; st.cols = null; refresh(); });
    const colBox = h('div.row.wrap');
    let parsed = null;
    const refresh = () => {
      st.text = ta.value;
      const sep = st.sep === 'auto' ? undefined : st.sep;
      parsed = parseBulk(ta.value, { lang: course().learnLang, sep, columns: st.cols || undefined, guessPos: st.guessPos });
      clear(colBox);
      if (parsed.maxCols > 2 || st.cols) {
        const cols = parsed.cols; colBox.append(h('span.small.muted', 'Столбцы:'));
        for (let i = 0; i < Math.max(parsed.maxCols, cols.length); i++) colBox.append(selectEl([...COLUMN_KEYS.map((k) => [k, COLUMN_LABELS[k]]), ['skip', COLUMN_LABELS.skip]], cols[i] || 'skip', (v) => { const next = [...(st.cols || parsed.cols)]; while (next.length <= i) next.push('skip'); next[i] = v; st.cols = next; refresh(); }));
      }
      info.textContent = ta.value.trim() ? `Распознано: ${nWords(parsed.entries.length)}${parsed.skipped ? ', пропущено строк: ' + parsed.skipped : ''}. Разделитель: ${parsed.sep === '\t' ? 'табуляция' : parsed.sep === null ? 'не найден' : '«' + parsed.sep.trim() + '»'}` : '';
      clear(preview);
      if (parsed.entries.length) {
        const t = h('table.tbl', h('thead', h('tr', ['Слово', 'Перевод', 'Часть', 'Доп.'].map((x) => h('th', x)))));
        const tb = h('tbody');
        parsed.entries.slice(0, 80).forEach((e) => tb.append(h('tr', { style: e.warn ? 'background:var(--warn-soft)' : '' }, h('td', h('b.word-font', (e.fields.article ? e.fields.article + ' ' : '') + e.term)), h('td', e.translations.join(', ') || h('span.badge.warn', e.warn || '')), h('td', e.pos ? posShort(e.pos) : ''), h('td.small.muted', [e.fields.plural && 'Pl. ' + e.fields.plural, e.fields.genitive && 'gen. ' + e.fields.genitive, e.fields.gender, e.transcription && '[' + e.transcription + ']', ...e.tags.map((t) => '#' + t)].filter(Boolean).join(' · ')))));
        t.append(tb); preview.append(h('div', { style: 'overflow:auto;max-height:340px;border:1px solid var(--line);border-radius:var(--r)' }, t), parsed.entries.length > 80 ? h('div.tiny.faint', 'Показаны первые 80 строк') : null);
      }
      go.disabled = !parsed.entries.length; go.replaceChildren(icon('check'), parsed.entries.length ? 'Добавить ' + nWords(parsed.entries.length) : 'Добавить');
    };
    const go = h('button.btn.primary.lg', { onclick: async () => {
      go.disabled = true; const { added, dup } = await createWords(parsed.entries);
      toast(`Добавлено: ${added.length}${dup ? ', дубликатов пропущено: ' + dup : ''}`, { type: 'good' }); st.text = ''; ta.value = '';
      if (added.length) { const back = catId ? '/category/' + catId : '/course/' + courseId; navigate(back); } else refresh();
    } });
    ta.oninput = refresh;
    const file = h('button.btn', { onclick: async () => { const [f] = await pickFile({ accept: '.txt,.csv,.tsv,text/plain,text/csv' }); if (f) { ta.value = await f.text(); st.sep = 'auto'; st.cols = null; refresh(); } } }, icon('upload'), 'Из файла (CSV, TXT)');
    const paste = h('button.btn', { onclick: async () => { try { ta.value = await navigator.clipboard.readText(); st.cols = null; refresh(); } catch { toast('Нажмите Ctrl+V в поле', { type: 'bad' }); } } }, icon('clipboard'), 'Вставить из буфера');
    const opts = h('div.card.flat.stack.s',
      h('div.form-grid', field('Разделитель', sepSel), field('Теги для всех слов', chipInput({ values: st.tags, placeholder: 'например: урок-3', onChange: (v) => (st.tags = v) }))),
      h('div.row.wrap', { style: 'gap:18px' },
        ...[['guessPos', 'Угадывать часть речи'], ['syl', 'Разбивать на слоги'], ['skipDup', 'Пропускать дубликаты']].map(([k, l]) => h('label.row', { style: 'cursor:pointer' }, h('span.switch', h('input', { type: 'checkbox', checked: st[k], onchange: (e) => { st[k] = e.target.checked; refresh(); } }), h('i')), l))));
    body.append(h('div.card.stack', h('div.muted.small', 'Одно слово на строку: «слово = перевод». Несколько переводов — через запятую. Можно вставлять таблицы из Excel и Google Таблиц (слово, перевод, пример, перевод примера).'), h('div.row.wrap', file, paste), ta, colBox, opts, info, preview, go));
    refresh();
  }

  // ---- ИИ ----
  function drawAI() {
    if (!aiEnabled()) { body.append(emptyState('✨', 'ИИ-помощник выключен', 'Чтобы создавать тематические наборы по теме, добавьте свой ключ Anthropic API в настройках. Это необязательно — остальное приложение работает без него.', [h('a.btn.primary', { href: '#/settings' }, 'Открыть настройки')])); return; }
    const topic = h('input.input', { placeholder: 'Тема: например «в аэропорту», «части тела», «бизнес-переписка»' }); const n = h('input.input', { type: 'number', value: 20, min: 5, max: 60 }); const level = h('input.input', { placeholder: 'Уровень (A1, B2…) — необязательно' });
    const out = h('div');
    const btn = h('button.btn.primary', { onclick: async () => { btn.disabled = true; btn.replaceChildren(h('span.spinner'), 'Генерирую…'); try { const r = await generateSet({ topic: topic.value, count: +n.value || 20, lang: course().learnLang, transLang: course().transLang, level: level.value }); const text = r.map((x) => `${x.term} = ${(x.translations || []).join(', ')}${x.example ? ' ' : ''}`).join('\n'); st.mode = 'list'; st.text = text; st._ai = r; drawBody(); toast('Набор готов — проверьте и добавьте', { type: 'good' }); } catch (e) { toast(e.message, { type: 'bad', ms: 6000 }); } btn.disabled = false; btn.replaceChildren(icon('sparkles'), 'Создать набор'); } }, icon('sparkles'), 'Создать набор');
    body.append(h('div.card.stack', h('div.muted.small', 'ИИ предложит слова по теме на языке курса. Вы увидите список и сможете поправить его перед добавлением.'), field('Тема', topic), h('div.form-grid', field('Сколько слов', n), field('Уровень', level)), btn, out));
  }

  const tabs = h('div');
  function drawBody() { clear(body); clear(tabs); tabs.append(seg([['quick', 'Быстрый ввод'], ['list', 'Списком / из таблицы'], ['ai', 'ИИ-набор']], st.mode, (v) => { st.mode = v; drawBody(); })); ({ quick: drawQuick, list: () => drawList(), ai: drawAI })[st.mode](); }
  drawDest(); drawBody();
  root.append(pageHead('Добавление слов', { crumbs: [{ label: 'Курсы', href: '/courses' }, { label: 'Массовое добавление' }], sub: 'Быстрый ввод по одному слову, вставка списка или таблицы целиком' }), dest, tabs, body);
  return root;
}
