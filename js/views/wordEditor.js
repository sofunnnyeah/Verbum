import { h, icon, clear } from '../core/dom.js';
import * as D from '../db/data.js';
import { navigate, goBack } from '../core/router.js';
import { field, selectEl, chipInput, toast, confirmDialog, switchEl } from '../ui/ui.js';
import { POS, fieldsFor, getLang, displayTerm } from '../domain/languages.js';
import { syllabify, joinSyl, parseSyl, sylValid, sylString } from '../domain/syllables.js';
import { langSelect, categoryOptions, pageHead, sylEl } from './common.js';
import { imagePicker, audioDialog, wordPicker, addImageBlob } from './pickers.js';
import { sayWord, saySyllables, stopAll } from '../audio/speech.js';
import { parseTerm } from '../domain/parser.js';
import { aiEnabled, suggestWord, makeSentences, explainWord } from '../core/ai.js';
import { S, setSetting } from '../core/settings.js';
import { modal } from '../ui/ui.js';

export async function wordEditorView(params, query) {
  const isNew = params.id === 'new';
  let w;
  if (isNew) {
    const course = D.getCourse(query.course) || D.courses()[0];
    if (!course) { navigate('/courses'); return h('div'); }
    w = D.newWord({ courseId: course.id, categoryId: query.cat || null, lang: course.learnLang, transLang: course.transLang, pos: query.pos || '' });
  } else {
    const src = D.getWord(params.id);
    if (!src) return h('div.empty', h('h3', 'Слово не найдено'), h('a.btn', { href: '#/dictionary' }, 'К словарю'));
    w = JSON.parse(JSON.stringify(src));
  }
  const newMedia = new Set(); let saved = false;
  const course = () => D.getCourse(w.courseId);
  const root = h('div.stack.l');
  const sections = {};

  // ---------- Основное ----------
  const termInp = h('input.input.big', { value: w.term, placeholder: 'Слово или выражение', autocapitalize: 'off', spellcheck: false, oninput: (e) => { w.term = e.target.value; }, onchange: onTermCommit, onblur: onTermCommit });
  function onTermCommit() {
    if (w.lang === 'de' || w.lang === 'la') {
      const p = parseTerm(w.term, w.lang, { guessPos: !w.pos });
      if (p.fields.article || p.fields.plural || p.fields.genitive || p.fields.principal || p.fields.adjForms) {
        w.term = p.term; Object.assign(w.fields, p.fields); if (!w.pos && p.pos) w.pos = p.pos; termInp.value = w.term; posSel.value = w.pos; drawLangFields(); updParsed();
      }
    }
    maybeAutoSyl();
  }
  const posSel = selectEl([['', '— часть речи —'], ...POS.map((p) => [p.key, p.label])], w.pos, (v) => { w.pos = v; drawLangFields(); updParsed(); });
  const langSel = langSelect(w.lang, (v) => { w.lang = v; drawLangFields(); maybeAutoSyl(true); });
  const transLangSel = langSelect(w.transLang, (v) => { w.transLang = v; });
  const trChips = chipInput({ values: w.translations, placeholder: 'Перевод, Enter — добавить ещё вариант', onChange: (v) => { w.translations = v; } });
  const trInp = h('input.input', { value: w.transcription, placeholder: 'Транскрипция, например: ˈʃoːkoˌlaːdə', oninput: (e) => { w.transcription = e.target.value; } });
  const courseSel = selectEl(D.courses().map((c) => [c.id, c.emoji + ' ' + c.name]), w.courseId, (v) => { w.courseId = v; w.categoryId = null; const c = course(); if (isNew && c) { w.lang = c.learnLang; w.transLang = c.transLang; langSel.value = w.lang; transLangSel.value = w.transLang; } drawCat(); drawLangFields(); drawCustom(); });
  const catBox = h('div');
  const drawCat = () => { clear(catBox); catBox.append(selectEl(categoryOptions(w.courseId), w.categoryId || '', (v) => { w.categoryId = v || null; })); };
  drawCat();
  const speakBtn = h('button.btn.icon', { type: 'button', title: 'Озвучить', 'aria-label': 'Озвучить', onclick: () => sayWord({ ...w, audio: [] }, { forceTTS: true }) }, icon('volume-2'));
  const aiBtn = h('button.btn.soft.sm', { type: 'button', onclick: runAI }, icon('wand-sparkles'), 'Заполнить с ИИ');
  const mainCard = () => h('div.card.stack',
    h('div.form-grid', field('Курс', courseSel), field('Категория', catBox)),
    h('div.field', h('label', 'Слово'), h('div.row', termInp, speakBtn)),
    h('div.form-grid', field('Язык слова', langSel), field('Часть речи', posSel)),
    h('div.form-grid', field('Перевод (можно несколько вариантов)', trChips), field('Язык перевода', transLangSel)),
    field('Транскрипция', trInp),
    aiEnabled() ? h('div', aiBtn) : null);
  // «Новичок»: только главное; всё остальное — в режиме «Профессионал», данные при переключении не теряются
  const parsedInfo = h('div.small.muted', { style: 'min-height:1.3em' });
  const updParsed = () => {
    const f = w.fields || {}; const bits = [];
    if (w.pos) bits.push(POS.find((p) => p.key === w.pos)?.label?.toLowerCase());
    if (f.article) bits.push('артикль ' + f.article); if (f.plural) bits.push('мн. ч. ' + f.plural); if (f.genitive) bits.push('род. п. ' + f.genitive); if (f.gender) bits.push('род: ' + f.gender);
    parsedInfo.textContent = bits.filter(Boolean).length ? 'Распознано: ' + bits.filter(Boolean).join(' · ') : '';
  };
  const simpleCard = () => h('div.card.stack.pad-lg',
    h('div.field', h('label', 'Слово или выражение'), h('div.row', termInp, speakBtn)), parsedInfo,
    field('Перевод', trChips, 'Несколько вариантов — через Enter'),
    h('div.form-grid3', field('Язык слова', langSel), field('Курс', courseSel), field('Категория', catBox)),
    isNew ? h('a.small', { href: `#/bulk?course=${w.courseId}` }, icon('list'), ' Нужно добавить много слов? Вставьте список') : null);
  const nudge = () => h('div.card.row.wrap', { style: 'background:var(--primary-soft);border-color:transparent' }, h('div.grow', { style: 'flex:1 1 220px' }, h('b', 'Можно заполнить позже'), h('div.small.muted', 'Транскрипция, артикль, формы, слоги, примеры, синонимы и заметки — в режиме «Профессионал». Введённое сейчас не потеряется.')), h('button.btn.sm', { type: 'button', onclick: () => setMode('pro') }, 'Открыть подробности'));

  // ---------- Языковые поля ----------
  const langBox = h('div.card.stack');
  function drawLangFields() {
    clear(langBox);
    const fs = fieldsFor(w.lang, w.pos);
    const l = getLang(w.lang);
    langBox.append(h('div.row.between', h('h3', 'Особенности: ' + l.name), h('span.tiny.faint', 'все поля необязательны')));
    if (!fs.length) { langBox.append(h('div.muted.small', w.pos ? 'Для этого языка и части речи дополнительных полей нет.' : 'Выберите часть речи, чтобы увидеть специальные поля (артикль, род, формы глагола…).')); return; }
    const grid = h('div.form-grid');
    for (const f of fs) {
      const val = w.fields[f.key] || '';
      const ctl = f.type === 'select'
        ? selectEl([['', '—'], ...f.options], val, (v) => { if (v) w.fields[f.key] = v; else delete w.fields[f.key]; })
        : h('input.input', { value: val, placeholder: f.placeholder || '', oninput: (e) => { if (e.target.value) w.fields[f.key] = e.target.value; else delete w.fields[f.key]; } });
      grid.append(field(f.label, ctl));
    }
    langBox.append(grid);
  }
  drawLangFields();
  sections.lang = langBox;

  // ---------- Свои поля курса ----------
  const customBox = h('div');
  function drawCustom() {
    clear(customBox); const cf = course()?.customFields || [];
    if (!cf.length) return;
    customBox.append(h('div.card.stack', h('h3', 'Поля курса'), h('div.form-grid', cf.map((f) => field(f.label, h('input.input', { value: w.custom[f.key] || '', oninput: (e) => { w.custom[f.key] = e.target.value; } }))))));
  }
  drawCustom();

  // ---------- Слоги ----------
  const sylInp = h('input.input', { value: w.syllables, placeholder: 'Scho-ko-la-de', spellcheck: false, oninput: () => { w.syllables = sylInp.value; sylAuto = false; drawSylPreview(); } });
  const sylPrev = h('div', { style: 'font-size:2rem;min-height:2.6rem' });
  const sylWarn = h('div.small', { style: 'color:var(--bad)' });
  let sylAuto = !w.syllables;
  let sylToken = { cancelled: false };
  function drawSylPreview() {
    clear(sylPrev); const parts = parseSyl(w.syllables);
    if (parts.length) sylPrev.append(sylEl(w, { dots: S.syllableDots })); else sylPrev.append(h('span.faint.small', 'Здесь появится цветная раскладка слова'));
    sylWarn.textContent = w.syllables && w.term && !sylValid(w.term, w.syllables) ? 'Буквы слогов не совпадают со словом — проверьте написание.' : '';
  }
  async function autoSyl() { if (!w.term.trim()) return; const parts = await syllabify(w.term.trim(), w.lang); w.syllables = sylString(parts); sylInp.value = w.syllables; sylAuto = true; drawSylPreview(); }
  async function maybeAutoSyl(force) { if ((sylAuto || force) && w.term.trim()) await autoSyl(); }
  drawSylPreview();
  sections.syl = h('div.card.stack',
    h('div.row.between', h('h3', 'Слоги'), h('div.row', h('button.btn.sm', { type: 'button', onclick: autoSyl }, icon('wand-sparkles'), 'Разбить автоматически'),
      h('button.btn.sm', { type: 'button', onclick: async () => { sylToken.cancelled = true; sylToken = { cancelled: false }; const parts = parseSyl(w.syllables); const els = [...sylPrev.querySelectorAll('.syl span')]; await saySyllables(parts, w.lang, { token: sylToken, onPart: (i) => els.forEach((e, k) => e.classList.toggle('hl', k === i)) }); await sayWord({ ...w, audio: [] }, { forceTTS: true }); } }, icon('play'), 'Прослушать по слогам'))),
    sylPrev, field('Разделение (слоги через «-»)', sylInp, 'Если автоматическое разбиение ошиблось — поправьте вручную, оно сохранится.'), sylWarn);

  // ---------- Картинки ----------
  const imgBox = h('div.imgs');
  async function drawImages() {
    clear(imgBox);
    for (const [i, id] of w.images.entries()) {
      const url = await D.mediaURL(id, true);
      imgBox.append(h('div.im', { title: i === 0 ? 'Главная картинка' : 'Нажмите, чтобы сделать главной', style: i === 0 ? 'outline:3px solid var(--primary)' : '', onclick: () => { if (i > 0) { w.images.unshift(w.images.splice(i, 1)[0]); drawImages(); } } },
        h('img', { src: url, alt: '' }), h('button.rm', { type: 'button', 'aria-label': 'Удалить', onclick: (e) => { e.stopPropagation(); w.images.splice(i, 1); drawImages(); } }, icon('x'))));
    }
    imgBox.append(h('div.add', { role: 'button', tabindex: 0, onclick: addImages, onkeydown: (e) => e.key === 'Enter' && addImages() }, icon('image-plus'), 'Добавить'));
  }
  async function addImages() {
    const ids = await imagePicker({ query: w.translations[0] && w.lang !== 'en' ? w.translations[0] : w.term, langs: [w.transLang, w.lang, 'en'] });
    ids.forEach((id) => { newMedia.add(id); w.images.push(id); }); drawImages();
  }
  drawImages();
  sections.img = h('div.card.stack', h('h3', 'Картинки'), imgBox, h('div.hint.small.faint', 'Первая картинка — главная: она показывается на карточке и в играх «по картинкам».'));

  // ---------- Аудио ----------
  const audBox = h('div.stack.s');
  function drawAudio() {
    clear(audBox);
    w.audio.forEach((a, i) => audBox.append(h('div.row', h('span.badge.primary', a.source === 'record' ? 'моя запись' : a.source === 'commons' ? 'Wikimedia' : 'файл'), h('span.grow.small.truncate', a.label), h('button.btn.sm', { type: 'button', onclick: () => D.mediaURL(a.id).then((u) => { stopAll(); new Audio(u).play(); }) }, icon('play')), h('button.btn.sm.ghost', { type: 'button', onclick: () => { w.audio.splice(i, 1); drawAudio(); } }, icon('trash-2')))));
    if (!w.audio.length) audBox.append(h('div.muted.small', 'Своих записей нет — слово читает голос устройства.'));
  }
  drawAudio();
  sections.audio = h('div.card.stack', h('div.row.between', h('h3', 'Аудио'), h('button.btn.sm', { type: 'button', onclick: async () => { if (!w.term.trim()) return toast('Сначала введите слово', { type: 'bad' }); const r = await audioDialog(w); r.forEach((a) => { newMedia.add(a.id); w.audio.push(a); }); drawAudio(); } }, icon('mic'), 'Записать / добавить')), audBox);

  // ---------- Примеры ----------
  const exBox = h('div.stack');
  function drawEx() {
    clear(exBox);
    w.examples.forEach((ex, i) => exBox.append(h('div.row', { style: 'align-items:flex-start' }, h('div.grow.stack.s', h('input.input', { value: ex.text, placeholder: 'Предложение', oninput: (e) => { ex.text = e.target.value; } }), h('input.input', { value: ex.translation, placeholder: 'Перевод предложения', oninput: (e) => { ex.translation = e.target.value; } })),
      h('button.btn.ghost.icon.sm', { type: 'button', title: 'Озвучить', onclick: () => import('../audio/tts.js').then((m) => m.speak(ex.text, { lang: w.lang })) }, icon('volume-2')),
      h('button.btn.ghost.icon.sm', { type: 'button', onclick: () => { w.examples.splice(i, 1); drawEx(); } }, icon('x')))));
  }
  drawEx();
  sections.ex = h('div.card.stack', h('div.row.between', h('h3', 'Примеры предложений'), h('div.row', aiEnabled() ? h('button.btn.sm.soft', { type: 'button', onclick: async (e) => { if (!w.term.trim()) return; const b = e.currentTarget; b.disabled = true; try { const r = await makeSentences({ term: w.term, lang: w.lang, transLang: w.transLang }); w.examples.push(...r); drawEx(); } catch (er) { toast(er.message, { type: 'bad' }); } b.disabled = false; } }, icon('sparkles'), 'Придумать') : null, h('button.btn.sm', { type: 'button', onclick: () => { w.examples.push({ text: '', translation: '' }); drawEx(); } }, icon('plus'), 'Добавить'))), exBox);

  // ---------- Значение, теги, заметки, связи ----------
  const tagInp = chipInput({ values: w.tags, suggestions: D.allTags().map((t) => t[0]), placeholder: 'Теги (через запятую)', transform: (s) => s.trim().replace(/^#/, ''), onChange: (v) => { w.tags = v; } });
  const linkBox = (key, label) => {
    const box = h('div.chips');
    const draw = () => { clear(box); w[key].forEach((id, i) => { const x = D.getWord(id); box.append(h('span.chip', x ? displayTerm(x) : '(удалено)', h('button.x', { type: 'button', onclick: () => { w[key].splice(i, 1); draw(); } }, icon('x')))); }); box.append(h('button.chip', { type: 'button', onclick: async () => { const p = await wordPicker({ exclude: [w.id, ...w[key]], courseId: w.courseId }); if (p) { w[key].push(p.id); draw(); } } }, icon('plus'), 'Добавить')); };
    draw(); return field(label, box);
  };
  sections.more = h('div.card.stack',
    h('h3', 'Значение и заметки'),
    field('Объяснение значения', h('textarea.textarea', { value: w.definition, placeholder: 'Что это слово значит своими словами', oninput: (e) => { w.definition = e.target.value; }, style: 'min-height:70px' })),
    field('Личные заметки', h('textarea.textarea', { value: w.notes, placeholder: 'Ассоциации, мнемоника, где встретилось', oninput: (e) => { w.notes = e.target.value; }, style: 'min-height:70px' })),
    field('Теги', tagInp),
    h('div.form-grid', linkBox('synonyms', 'Синонимы'), linkBox('antonyms', 'Антонимы')),
    linkBox('related', 'Связанные слова'));

  // ---------- ИИ ----------
  async function runAI() {
    if (!w.term.trim()) return toast('Введите слово', { type: 'bad' });
    aiBtn.disabled = true; aiBtn.replaceChildren(h('span.spinner'), 'Думаю…');
    try {
      const keys = fieldsFor(w.lang, w.pos).map((f) => f.key);
      const r = await suggestWord({ term: w.term, lang: w.lang, transLang: w.transLang, pos: w.pos, fieldKeys: keys });
      if (r.translations?.length && !w.translations.length) { w.translations = r.translations; trChips.setValues(w.translations); }
      if (r.pos && !w.pos) { w.pos = r.pos; posSel.value = r.pos; }
      if (r.transcription && !w.transcription) { w.transcription = r.transcription; trInp.value = r.transcription; }
      if (r.definition && !w.definition) w.definition = r.definition;
      if (r.notes && !w.notes) w.notes = r.notes;
      if (r.examples?.length && !w.examples.length) w.examples = r.examples;
      for (const [k, v] of Object.entries(r.fields || {})) if (v && !w.fields[k]) w.fields[k] = v;
      toast('Карточка заполнена — проверьте и сохраните', { type: 'good' });
      drawLangFields(); drawEx(); render();
    } catch (e) { toast(e.message, { type: 'bad', ms: 5000 }); }
    aiBtn.disabled = false; aiBtn.replaceChildren(icon('wand-sparkles'), 'Заполнить с ИИ');
  }

  // ---------- Сохранение ----------
  async function save(andNext) {
    onTermCommit();
    w.term = w.term.trim();
    if (!w.term) { toast('Введите слово', { type: 'bad' }); termInp.focus(); return; }
    w.translations = trChips.getValues().filter(Boolean); w.tags = tagInp.getValues();
    w.examples = w.examples.filter((e) => e.text.trim()); w.transcription = w.transcription.trim();
    if (!w.syllables) { w.syllables = sylString(await syllabify(w.term, w.lang)); }
    if (!isNew) { /* сохранить прежние связи */ }
    await D.saveWord(w); saved = true;
    // двусторонняя связь синонимов/антонимов
    for (const [k, back] of [['synonyms', 'synonyms'], ['antonyms', 'antonyms'], ['related', 'related']]) for (const id of w[k]) { const o = D.getWord(id); if (o && !o[back].includes(w.id)) { o[back].push(w.id); await D.saveWord(o); } }
    D.gcMedia();
    if (andNext) { toast('Слово «' + w.term + '» сохранено', { type: 'good' }); saved = true; navigate(`/word/new?course=${w.courseId}${w.categoryId ? '&cat=' + w.categoryId : ''}&pos=${w.pos || ''}&_=${Date.now()}`, { replace: true }); }
    else { toast('Сохранено', { type: 'good' }); goBack(w.categoryId ? '/category/' + w.categoryId : '/course/' + w.courseId); }
  }
  const onKey = (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); save(false); } };
  document.addEventListener('keydown', onKey);

  const actions = [
    !isNew ? h('button.btn.danger', { onclick: async () => { if (await confirmDialog('Удалить слово «' + w.term + '»?', { danger: true, okText: 'Удалить' })) { await D.removeWords([w.id]); saved = true; toast('Слово удалено'); goBack('/course/' + w.courseId); } } }, icon('trash-2')) : null,
    !isNew ? h('button.btn', { onclick: async () => { const c = await D.duplicateWords([w.id]); toast('Создана копия', { type: 'good' }); navigate('/word/' + c[0].id); } }, icon('copy'), 'Дублировать') : null,
    isNew ? h('button.btn', { title: 'Ctrl+Enter', onclick: () => save(true) }, icon('plus'), 'Сохранить и добавить ещё') : null,
    h('button.btn.primary', { onclick: () => save(false) }, icon('check'), 'Сохранить'),
  ];
  let mode = S.editorMode === 'pro' ? 'pro' : 'simple';
  function render() {
    clear(root); updParsed();
    if (mode === 'simple') root.append(simpleCard(), sections.img, sections.audio, nudge());
    else root.append(mainCard(), sections.lang, customBox, sections.syl, sections.img, sections.audio, sections.ex, sections.more);
  }
  function setMode(m) { mode = m; setSetting('editorMode', m); modeSeg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === m)); render(); window.scrollTo({ top: 0 }); }
  const modeSeg = h('div.seg', { role: 'group', 'aria-label': 'Режим редактора' }, [['simple', 'Новичок'], ['pro', 'Профессионал']].map(([v, l]) => h('button' + (v === mode ? '.on' : ''), { type: 'button', dataset: { v }, onclick: () => setMode(v) }, l)));
  root.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); save(true); } });
  render();
  if (isNew) setTimeout(() => termInp.focus(), 60);
  const favBtn = h('button.btn' + (w.favorite ? '.on' : ''), { onclick: () => { w.favorite = !w.favorite; favBtn.classList.toggle('on', w.favorite); } }, icon('star'), 'Избранное');
  const el = h('div', pageHead(isNew ? 'Новое слово' : w.term, { crumbs: [{ label: 'Курсы', href: '/courses' }, { label: course()?.name || '', href: '/course/' + w.courseId }, { label: isNew ? 'Новое слово' : 'Редактирование' }], actions: [modeSeg, favBtn, ...actions] }), root);
  if (isNew) setTimeout(() => termInp.focus(), 60);
  return { el, destroy: () => { document.removeEventListener('keydown', onKey); stopAll(); sylToken.cancelled = true; if (!saved) newMedia.forEach((id) => D.deleteMedia(id)); } };
}
