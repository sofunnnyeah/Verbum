import { registerGame } from '../registry.js';
import { h, icon, shuffle, sample, pick, D, S, fold, displayTerm, sayWord, promptBlock, optionGrid, firstTr, pr, stopwatch, typedAnswer, speakBtn, getLang, checkAnswer, sfx } from '../kit.js';
import { idkBtn, mcq } from './choice.js';
import { fieldsFor, posLabel } from '../../domain/languages.js';
import { stripParens, similarity } from '../../domain/text.js';
import { sttSupported, listenOnce } from '../../audio/recorder.js';
import { parseSyl } from '../../domain/syllables.js';

registerGame({
  id: 'typing', name: 'Ввод ответа', icon: 'keyboard', group: 'Письмо и сборка', desc: 'Напишите перевод или слово самостоятельно', cap: 5, slowMs: 9000,
  play(ctx, item) {
    return new Promise((res) => {
      const p = pr(item); const t = stopwatch();
      const prompt = promptBlock(item, { showImage: true });
      prompt.append(h('div.muted.small', item.dir === 'f' ? 'Введите перевод' : 'Введите слово на языке «' + getLang(item.word.lang).name + '»'));
      const ta = typedAnswer(ctx, { answers: p.answers, lang: p.answerLang, onSubmit: (r) => res({ correct: r.ok, near: r.near, ms: t(), hints: r.hints, input: r.input, typed: true, match: r.match }) });
      ctx.stage.append(prompt, ta.el); ta.focus();
      ctx.addAction(idkBtn(() => { ta.lock(); ctx.hideActions(); res({ correct: false, ms: t(), hints: ta.hints }); }));
    });
  },
});

registerGame({
  id: 'reveal', name: 'Угадай по подсказкам', icon: 'lightbulb', group: 'Головоломки', desc: 'Подсказки открываются по одной — чем раньше угадаете, тем лучше', cap: 5, slowMs: 14000,
  play(ctx, item) {
    return new Promise((res) => {
      const w = item.word; const t = stopwatch(); const target = w.term; const len = [...target].length;
      const clues = [];
      clues.push({ k: 'pattern', node: () => h('div.clue', h('b', 'Слово: '), h('span.word-font.pat', [...target].map((c) => (/[\s\-]/.test(c) ? c : '_')).join(' ')), w.pos ? h('span.pos-pill', { style: 'margin-left:8px' }, posLabel(w.pos)) : null, h('span.faint.small', ` · ${len} симв.`)) });
      if (w.definition) clues.push({ k: 'def', node: () => h('div.clue', h('b', 'Значение: '), w.definition) });
      const ex = (w.examples || []).find((e) => e.text && new RegExp(w.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(e.text));
      if (ex) clues.push({ k: 'ex', node: () => h('div.clue', h('b', 'Пример: '), ex.text.replace(new RegExp(w.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '_____')) });
      if (w.images?.length) clues.push({ k: 'img', node: () => { const im = h('img.q-img.blur', { alt: '' }); D.mediaURL(w.images[0]).then((u) => (im.src = u)); setTimeout(() => im.classList.add('clear'), 60); return h('div.clue', im); } });
      clues.push({ k: 'tr', node: () => h('div.clue', h('b', 'Перевод: '), (w.translations || []).join(', ')) });
      clues.push({ k: 'first', node: () => h('div.clue', h('b', 'Начало: '), h('span.word-font', [...target].slice(0, Math.max(1, Math.ceil(len / 3))).join('') + '…')) });
      let shown = 0; const box = h('div.clues');
      const reveal = () => { if (shown >= clues.length) return; box.append(clues[shown++].node()); sfx('pop'); moreBtn.disabled = shown >= clues.length; moreBtn.querySelector('span').textContent = `Ещё подсказка (${clues.length - shown})`; };
      const moreBtn = h('button.btn.sm', { type: 'button', onclick: reveal }, icon('lightbulb'), h('span', 'Ещё подсказка'));
      let wrongs = 0;
      const ta = typedAnswer(ctx, { answers: [w.term, displayTerm(w)], lang: w.lang, hintCount: 0,
        retry: () => { wrongs++; if (wrongs >= 3 || shown >= clues.length) return false; ta.input.placeholder = 'Не то. Попробуйте ещё раз'; reveal(); return true; },
        onSubmit: (r) => res({ correct: r.ok, near: r.near, ms: t(), hints: Math.max(0, shown - 1), input: r.input, typed: true }) });
      ctx.stage.append(h('div.q-prompt', h('div.muted', 'Угадайте слово по подсказкам')), box, ta.el, h('div.row', { style: 'justify-content:center' }, moreBtn));
      reveal(); ta.focus();
      ctx.addAction(idkBtn(() => { ta.lock(); ctx.hideActions(); res({ correct: false, ms: t(), hints: shown }); }));
    });
  },
});

registerGame({
  id: 'missing', name: 'Пропущенные буквы', icon: 'eraser', group: 'Письмо и сборка', desc: 'Восстановите слово с пробелами', cap: 4, slowMs: 9000,
  eligible: (w) => [...w.term.replace(/[\s\-]/g, '')].length >= 3 && [...w.term].length <= 20,
  play(ctx, item) {
    return new Promise((res) => {
      const w = item.word; const t = stopwatch(); const chars = [...w.term]; const idxs = chars.map((c, i) => i).filter((i) => /\p{L}/u.test(chars[i]));
      const k = Math.max(1, Math.min(4, Math.round(idxs.length * 0.3)));
      const vowelIdx = idxs.filter((i) => 'aeiouäöüаеёиоуыэюяіїє'.includes(chars[i].toLowerCase()) && i !== idxs[0]);
      const rest = idxs.filter((i) => !vowelIdx.includes(i) && i !== idxs[0]);
      const chosen = new Set([...sample(vowelIdx, Math.ceil(k / 2)), ...sample(rest, k)].slice(0, k).concat(vowelIdx.length + rest.length === 0 ? [idxs[0]] : []));
      if (!chosen.size) chosen.add(idxs[idxs.length - 1]);
      const blanks = [...chosen].sort((a, b) => a - b);
      const filled = new Map(); // blankIndex → {tileId}
      const alphabet = [...new Set(chars.filter((c) => /\p{L}/u.test(c)).map((c) => c.toLowerCase()))];
      const lat = 'abcdefghijklmnopqrstuvwxyz', cyr = 'абвгдежзийклмнопрстуфхцчшщыэюя'; const abc = /[а-яё]/i.test(w.term) ? cyr : lat;
      const extra = sample([...abc].filter((c) => !alphabet.includes(c)), 3);
      const letters = shuffle([...blanks.map((i) => chars[i]), ...extra]).map((c, i) => ({ id: i, c, used: false }));
      const word = h('div.slots.word-font'); const pool = h('div.tiles');
      let done = false;
      const draw = () => {
        word.replaceChildren(); pool.replaceChildren();
        chars.forEach((c, i) => {
          if (!blanks.includes(i)) return word.append(h('span.slot.fixed', c));
          const f = filled.get(i);
          word.append(h('button.slot' + (f ? '.full' : '') + (done ? (f && f.c.toLowerCase() === c.toLowerCase() ? '.ok' : '.bad') : ''), { type: 'button', onclick: () => { if (done || !f) return; f.used = false; filled.delete(i); sfx('tile'); draw(); } }, f ? f.c : ' '));
        });
        letters.forEach((l) => pool.append(h('button.tile' + (l.used ? '.used' : ''), { type: 'button', disabled: l.used || done, onclick: () => place(l) }, l.c)));
      };
      const place = (l) => {
        if (done || l.used) return; const next = blanks.find((i) => !filled.has(i)); if (next === undefined) return;
        l.used = true; filled.set(next, l); sfx('tile'); draw();
        if (blanks.every((i) => filled.has(i))) { done = true; const ok = blanks.every((i) => filled.get(i).c.toLowerCase() === chars[i].toLowerCase()); draw(); ctx.hideActions(); setTimeout(() => res({ correct: ok, ms: t(), hints: 0 }), 250); }
      };
      ctx.onKey((e) => { if (e.key === 'Backspace') { const last = [...blanks].reverse().find((i) => filled.has(i)); if (last !== undefined) { filled.get(last).used = false; filled.delete(last); draw(); } return true; } if (e.key.length === 1) { const l = letters.find((x) => !x.used && x.c.toLowerCase() === e.key.toLowerCase()); if (l) { place(l); return true; } } return false; });
      ctx.stage.append(promptBlock({ word: w, dir: 'r' }, { showImage: true }), h('div.muted.small', 'Вставьте пропущенные буквы'), word, pool, h('div.row', { style: 'justify-content:center' }, speakBtn(w, { cls: 'sm' })));
      ctx.addAction(idkBtn(() => { done = true; ctx.hideActions(); res({ correct: false, ms: t(), hints: 0 }); }));
      draw();
    });
  },
});

// ---------- Грамматика ----------
function grammarQuestion(w) {
  const fs = fieldsFor(w.lang, w.pos).filter((f) => f.drill && w.fields?.[f.key]);
  if (!fs.length) return null;
  const f = pick(fs); const val = w.fields[f.key];
  if (f.type === 'select' || f.drill === 'choice') {
    const opt = f.options || []; const label = (opt.find(([v]) => v === val) || [val, val])[1];
    return { f, kind: 'choice', options: opt, correctVal: val, correctLabel: label };
  }
  const plainVal = String(val); const variants = [plainVal, plainVal.replace(/^(der|die|das|des|dem|den|the|to)\s+/i, '')];
  return { f, kind: 'text', answers: [...new Set(variants)], correctLabel: plainVal };
}
registerGame({
  id: 'grammar', name: 'Грамматика', icon: 'sigma', group: 'Грамматика', desc: 'Артикли, множественное число, формы глаголов, склонения', cap: 5, slowMs: 9000,
  eligible: (w) => fieldsFor(w.lang, w.pos).some((f) => f.drill && w.fields?.[f.key]),
  async play(ctx, item) {
    const w = item.word; const q = grammarQuestion(w);
    const head = h('div.q-prompt', h('div.muted', q.f.label), h('div.q-word', displayTermForGrammar(w, q.f)), h('div.faint', (w.translations || []).join(', ')), h('div.row', { style: 'justify-content:center' }, speakBtn(w, { cls: 'sm ghost' })));
    if (q.kind === 'choice') {
      const options = q.options.map(([v, l]) => ({ v, l })); const r = await mcq(ctx, item, { prompt: head, options: options.map((o) => o.l), correct: options.findIndex((o) => o.v === q.correctVal) });
      r.answerText = q.f.label + ': ' + q.correctLabel; return r;
    }
    return new Promise((res) => {
      const t = stopwatch();
      const ta = typedAnswer(ctx, { answers: q.answers, lang: w.lang, placeholder: q.f.placeholder || 'Введите форму…', onSubmit: (r) => res({ correct: r.ok, near: r.near, ms: t(), hints: r.hints, input: r.input, typed: true, answerText: q.f.label + ': ' + q.correctLabel }) });
      ctx.stage.append(head, ta.el); ta.focus();
      ctx.addAction(idkBtn(() => { ta.lock(); ctx.hideActions(); res({ correct: false, ms: t(), hints: ta.hints, answerText: q.f.label + ': ' + q.correctLabel }); }));
    });
  },
});
function displayTermForGrammar(w, f) { // артикль не показываем, если спрашиваем артикль
  if (f.key === 'article') return w.term;
  return displayTerm(w);
}

// ---------- Произношение (распознавание речи) ----------
registerGame({
  id: 'speak', name: 'Произнеси слово', icon: 'mic', group: 'Звук и картинки', desc: 'Скажите слово вслух — приложение проверит', cap: 4, slowMs: 9000,
  eligible: (w) => sttSupported && !!getLang(w.lang).stt,
  play(ctx, item) {
    return new Promise((res) => {
      const w = item.word; const t = stopwatch(); let tries = 0;
      const status = h('div.muted.small.status', 'Нажмите на микрофон и произнесите слово');
      const heard = h('div.heard.word-font');
      const mic = h('button.btn.primary.lg.mic', { type: 'button', onclick: async () => {
        if (mic.classList.contains('rec')) return; mic.classList.add('rec'); status.textContent = 'Слушаю…'; heard.textContent = '';
        try {
          const r = await listenOnce(getLang(w.lang).stt, { timeout: 7000 }); tries++;
          const targets = [w.term, displayTerm(w)];
          const ok = r.transcripts.some((s) => checkAnswer(s, targets, { tolerance: 'lenient' }).ok || Math.max(...targets.map((x) => similarity(s.toLowerCase(), x.toLowerCase()))) >= 0.84);
          heard.textContent = '«' + r.best + '»';
          mic.classList.remove('rec');
          if (ok) { ctx.hideActions(); res({ correct: true, ms: t(), hints: 0, input: r.best }); }
          else if (tries >= 3) { ctx.hideActions(); res({ correct: false, ms: t(), hints: 0, input: r.best }); }
          else status.textContent = 'Не совсем. Попробуйте ещё раз (' + (3 - tries) + ')';
        } catch (e) { mic.classList.remove('rec'); status.textContent = e.message; }
      } }, icon('mic'), 'Говорить');
      ctx.stage.append(promptBlock({ word: w, dir: 'r' }, { showImage: true }), h('div.muted.small', 'Произнесите это слово на языке «' + getLang(w.lang).name + '»'), mic, heard, status, h('div.row', { style: 'justify-content:center' }, speakBtn(w, { cls: 'sm', label: ' Образец' })));
      ctx.addAction(idkBtn(() => { ctx.hideActions(); res({ correct: false, ms: t(), hints: 0 }); }));
    });
  },
});
