// Общие «кирпичики» для игровых режимов.
import { h, icon, clear } from '../core/dom.js';
import * as D from '../db/data.js';
import { shuffle, sample, pick, uniq } from '../core/util.js';
import { displayTerm, getLang, posLabel } from '../domain/languages.js';
import { promptFor } from '../domain/learning.js';
import { checkAnswer, fold, stripParens } from '../domain/text.js';
import { parseSyl } from '../domain/syllables.js';
import { S } from '../core/settings.js';
import { play as sfx } from '../audio/sfx.js';
import { sayWord, sayText } from '../audio/speech.js';

export const pr = (item) => promptFor(item.word, item.dir);
/** Основной ответ для показа */
export function answerText(item) { const p = pr(item); return p.answerMain; }
export const firstTr = (w) => (w.translations || []).filter(Boolean)[0] || '';
export const cleanTarget = (s) => stripParens(s).trim();

/** Выбор неправильных вариантов ответа из пула */
export function distractors(item, pool, n = 3, { text } = {}) {
  const w = item.word;
  const dir = item.dir;
  const getText = text || ((x) => (dir === 'f' ? firstTr(x) : displayTerm(x)));
  const correct = new Set([...(dir === 'f' ? w.translations : [w.term, displayTerm(w)])].map((s) => fold(s)));
  const seen = new Set(correct);
  const cands = pool.filter((x) => x.id !== w.id && getText(x));
  // сначала похожие: тот же язык, часть речи, категория
  const score = (x) => (x.pos && x.pos === w.pos ? 2 : 0) + (x.categoryId && x.categoryId === w.categoryId ? 1 : 0) + (x.lang === w.lang ? 1 : 0) + Math.random() * 2.2;
  const out = [];
  for (const x of cands.sort((a, b) => score(b) - score(a))) {
    const t = getText(x); const k = fold(t);
    if (seen.has(k)) continue;
    // исключаем слова с общими переводами
    if (dir === 'f' && x.translations.some((s) => correct.has(fold(s)))) continue;
    seen.add(k); out.push(t); if (out.length >= n) break;
  }
  return out;
}

/** Кнопка озвучки */
export function speakBtn(item_or_word, { slow = false, cls = '', label = '', text, lang } = {}) {
  const b = h('button.btn.icon' + (cls ? '.' + cls.trim().split(/\s+/).join('.') : ''), { type: 'button', title: slow ? 'Медленно' : 'Озвучить', 'aria-label': slow ? 'Произнести медленно' : 'Озвучить', onclick: async (e) => { e.stopPropagation(); b.classList.add('on'); if (text) await sayText(text, lang, { slow }); else await sayWord(item_or_word.word || item_or_word, { slow }); b.classList.remove('on'); } }, icon(slow ? 'ear' : 'volume-2'), label || null);
  return b;
}

/** Блок вопроса: основной текст + транскрипция + слоги + картинка */
export function promptBlock(item, { showImage = true, showSyl = false, big = true, hideText = false } = {}) {
  const p = pr(item); const w = item.word;
  const box = h('div.q-prompt');
  if (showImage && w.images?.length) { const img = h('img.q-img', { alt: '' }); D.mediaURL(w.images[0]).then((u) => { img.src = u; }); box.append(img); }
  if (!hideText) {
    const t = h('div.q-word' + (big ? '' : '.sm'));
    if (showSyl && item.dir === 'f' && S.showSyllables && parseSyl(w.syllables).length > 1) t.append(h('span.syl' + (S.syllableDots ? '.dots' : ''), parseSyl(w.syllables).map((x) => h('span', x)))); else t.append(p.display);
    box.append(h('div.row', { style: 'justify-content:center;gap:10px' }, t, item.dir === 'f' ? speakBtn(w, { cls: 'sm ghost' }) : null));
    if (item.dir === 'f' && S.showTranscription && w.transcription) box.append(h('div.faint.small', '[' + w.transcription + ']'));
    if (w.pos) box.append(h('div.row', { style: 'justify-content:center' }, h('span.pos-pill', posLabel(w.pos))));
  }
  return box;
}

/** Сетка вариантов ответа */
export function optionGrid(options, onPick, { cols = 2, keys = true } = {}) {
  let locked = false;
  const grid = h('div.options' + (options.length > 4 || options.some((o) => String(o.text ?? o).length > 28) ? '.one' : ''));
  const btns = options.map((o, i) => {
    const text = o.text ?? o;
    const b = h('button.opt', { type: 'button', onclick: () => pick(i) }, h('span.k', String(i + 1)), h('span.t', text));
    grid.append(b); return b;
  });
  function pick(i) { if (locked) return; locked = true; sfx('click'); onPick(i, ctl); }
  const ctl = {
    el: grid, btns, lock: () => (locked = true), unlock: () => (locked = false),
    mark(i, ok) { btns[i].classList.add(ok ? 'ok' : 'bad'); },
    dim(i) { btns[i].classList.add('dim'); },
    key(e) { if (!keys) return false; const n = parseInt(e.key, 10); if (n >= 1 && n <= btns.length) { pick(n - 1); return true; } return false; },
    disable(i) { btns[i].disabled = true; btns[i].classList.add('dim'); },
  };
  return ctl;
}

// ---- символы для ввода ----
const CHARS = { de: ['ä', 'ö', 'ü', 'ß'], la: ['ā', 'ē', 'ī', 'ō', 'ū'], uk: ['і', 'ї', 'є', 'ґ', 'ʼ'], ru: ['ё', 'ъ', 'ы', 'э'], fr: ['é', 'è', 'ê', 'à', 'ç', 'œ'], es: ['á', 'é', 'í', 'ó', 'ú', 'ñ', '¿', '¡'], pl: ['ą', 'ć', 'ę', 'ł', 'ń', 'ó', 'ś', 'ź', 'ż'], it: ['à', 'è', 'é', 'ì', 'ò', 'ù'], pt: ['ã', 'õ', 'ç', 'á', 'é', 'ê'], cs: ['á', 'č', 'ď', 'é', 'ě', 'í', 'ň', 'ó', 'ř', 'š', 'ť', 'ú', 'ů', 'ý', 'ž'], tr: ['ç', 'ğ', 'ı', 'ö', 'ş', 'ü'] };
export const charsFor = (lang) => CHARS[lang] || [];

/** Поле ввода ответа с кнопками спецсимволов, подсказками и проверкой */
export function typedAnswer(ctx, { answers, lang, placeholder = 'Введите ответ…', onSubmit, hintCount = ctx.hints ?? S.hintsPerQuestion, caseSens = false, wide = false, retry }) {
  const inp = h('input.input.big.typed', { placeholder, autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', spellcheck: false, enterkeyhint: 'done', lang: getLang(lang).tts?.slice(0, 2) || undefined });
  let hints = 0, done = false;
  const main = answers[0] || '';
  const chars = charsFor(lang);
  const charRow = chars.length ? h('div.chars', chars.map((c) => h('button.chr', { type: 'button', tabindex: -1, onmousedown: (e) => e.preventDefault(), onclick: () => { const s = inp.selectionStart ?? inp.value.length, e2 = inp.selectionEnd ?? s; inp.value = inp.value.slice(0, s) + c + inp.value.slice(e2); inp.focus(); inp.setSelectionRange(s + 1, s + 1); } }, c))) : null;
  const hintEl = h('div.hint-line.word-font');
  const submit = () => {
    if (done) return; const v = inp.value.trim(); if (!v) { inp.focus(); return; }
    const r = checkAnswer(v, answers, { tolerance: S.typingTolerance, ignoreDiacritics: S.ignoreDiacritics, caseSensitive: caseSens });
    if (!r.ok && retry && retry({ ...r, input: v, hints }) !== false) { inp.value = ''; inp.classList.add('shake'); setTimeout(() => inp.classList.remove('shake'), 450); inp.focus(); return; }
    done = true; inp.disabled = true; inp.classList.add(r.ok ? 'ok' : 'bad');
    ctx.hideActions?.();
    onSubmit({ ...r, input: v, hints });
  };
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); submit(); } });
  const hintBtn = hintCount > 0 ? h('button.btn.sm.ghost', { type: 'button', onclick: () => {
    if (done || hints >= hintCount) return; hints++;
    const reveal = Math.min(main.length - 1, hints === 1 ? 1 : Math.ceil(main.length * 0.5));
    hintEl.textContent = [...main].map((ch, i) => (i < reveal ? ch : /[\s\-'’]/.test(ch) ? ch : '_')).join(' ');
    hintBtn.querySelector('span').textContent = `Подсказка (${hintCount - hints})`; if (hints >= hintCount) hintBtn.disabled = true; sfx('pop'); inp.focus();
  } }, icon('lightbulb'), h('span', `Подсказка (${hintCount})`)) : null;
  const okBtn = h('button.btn.primary.lg', { type: 'button', onclick: submit }, icon('check'), 'Проверить');
  const el = h('div.typed-wrap', h('div.row', { style: 'width:100%' }, inp), charRow, hintEl, h('div.row.wrap', { style: 'justify-content:center' }, okBtn, hintBtn));
  return { el, input: inp, submit, focus: () => setTimeout(() => inp.focus(), 40), get hints() { return hints; }, lock: () => { done = true; inp.disabled = true; } };
}

/** Подсветка расхождений: что ввёл пользователь vs правильный ответ */
export function diffEl(input, correct) {
  const a = [...input], b = [...correct]; const out = h('span.diff');
  b.forEach((ch, i) => out.append(h('span' + (a[i] && a[i].toLowerCase() === ch.toLowerCase() ? '' : '.miss'), ch)));
  return out;
}

/** Генерация «ошибочных» написаний слова */
export function misspell(term, lang, rnd = Math.random) {
  const t = [...term]; const out = new Set(); const vowels = 'aeiouäöüаеёиоуыэюяіїє'; const tries = 40;
  const cands = [];
  const L = t.length;
  for (let i = 0; i < L - 1; i++) if (t[i] !== t[i + 1] && /\p{L}/u.test(t[i]) && /\p{L}/u.test(t[i + 1])) { const c = t.slice(); [c[i], c[i + 1]] = [c[i + 1], c[i]]; cands.push(c.join('')); }
  for (let i = 1; i < L; i++) { const c = t.slice(); c.splice(i, 1); cands.push(c.join('')); }
  for (let i = 0; i < L; i++) if (/\p{L}/u.test(t[i])) { const c = t.slice(); c.splice(i, 0, t[i]); cands.push(c.join('')); }
  for (let i = 0; i < L; i++) if (vowels.includes(t[i].toLowerCase())) { const pool = [...'aeiou'].filter((v) => v !== t[i].toLowerCase()); if (lang === 'ru' || lang === 'uk') { const p2 = [...'аеиоуы'].filter((v) => v !== t[i].toLowerCase()); const c = t.slice(); c[i] = p2[Math.floor(rnd() * p2.length)]; cands.push(c.join('')); } else { const c = t.slice(); c[i] = pool[Math.floor(rnd() * pool.length)]; cands.push(c.join('')); } }
  if (lang === 'de') { cands.push(term.replace(/ie/g, 'ei'), term.replace(/ei/g, 'ie'), term.replace(/ä/g, 'e'), term.replace(/ü/g, 'u'), term.replace(/ö/g, 'o'), term.replace(/ss/g, 'ß'), term.replace(/tz/g, 'zz')); }
  for (const c of shuffle(cands)) { if (c && c !== term && c.toLowerCase() !== term.toLowerCase()) out.add(c); if (out.size >= 3) break; }
  return [...out];
}

export const tileSyl = (i) => 'syl-c' + ((i % 8) + 1);

/** Таймер вопроса */
export function stopwatch() { const t0 = performance.now(); return () => Math.round(performance.now() - t0); }
export { h, icon, clear, shuffle, sample, pick, uniq, sfx, D, S, fold, parseSyl, displayTerm, sayWord, sayText, checkAnswer, getLang };
