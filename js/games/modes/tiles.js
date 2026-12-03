import { registerGame } from '../registry.js';
import { h, icon, shuffle, sample, pick, D, S, displayTerm, sayWord, sayText, promptBlock, firstTr, pr, stopwatch, speakBtn, getLang, sfx, parseSyl, tileSyl, cleanTarget } from '../kit.js';
import { idkBtn } from './choice.js';

/**
 * Универсальная сборка из плиток. tokens: [{c, i}] (c — подпись, i — исходный индекс/цвет).
 * target: массив строк в правильном порядке (по подписям). gaps: множество позиций, после которых показывать пробел.
 */
function assemble(ctx, item, { prompt, tokens, target, gaps = new Set(), joiner = '', colored = false, hintsMax = ctx.hints ?? S.hintsPerQuestion, speakTile = false, answerText, keyboard = false }) {
  return new Promise((res) => {
    const t = stopwatch(); const n = target.length;
    const pool = shuffle(tokens.map((x, id) => ({ ...x, id }))); let placed = []; let done = false, hints = 0;
    const slots = h('div.slots.word-font' + (joiner === ' ' ? '.wide' : '')); const tiles = h('div.tiles');
    const draw = (state) => {
      slots.replaceChildren(); tiles.replaceChildren();
      for (let k = 0; k < n; k++) {
        const p = placed[k];
        const cls = 'slot' + (p ? '.full' : '') + (state ? (p && p.c === target[k] ? '.ok' : '.bad') : '') + (p && colored ? '.' + tileSyl(p.i) : '');
        slots.append(h('button.' + cls.split('.').join('.'), { type: 'button', 'aria-label': p ? 'Убрать ' + p.c : 'Пусто', onclick: () => { if (done || !p) return; placed.splice(k, 1); sfx('tile'); draw(); } }, p ? p.c : ' '));
        if (gaps.has(k)) slots.append(h('span.gap'));
      }
      pool.forEach((tk) => tiles.append(h('button.tile' + (placed.includes(tk) ? '.used' : '') + (colored ? '.' + tileSyl(tk.i) : ''), { type: 'button', disabled: placed.includes(tk) || done, onclick: () => add(tk) }, tk.c)));
    };
    const check = () => {
      done = true; const ok = placed.every((p, k) => p.c === target[k]); draw(true); ctx.hideActions();
      setTimeout(() => res({ correct: ok, ms: t(), hints, answerText }), ok ? 380 : 120);
    };
    const add = (tk) => { if (done || placed.includes(tk) || placed.length >= n) return; placed.push(tk); sfx('tile'); if (speakTile) sayText(tk.c, item.word.lang, { slow: true }); draw(); if (placed.length === n) check(); };
    ctx.onKey((e) => {
      if (e.key === 'Backspace') { if (!done) { placed.pop(); draw(); } return true; }
      if (keyboard && e.key.length === 1) { const tk = pool.find((x) => !placed.includes(x) && x.c.toLowerCase() === e.key.toLowerCase()); if (tk) { add(tk); return true; } }
      return false;
    });
    const hintBtn = hintsMax > 0 ? h('button.btn.sm.ghost', { type: 'button', onclick: () => {
      if (done || hints >= hintsMax) return; let pref = 0; while (pref < placed.length && placed[pref].c === target[pref]) pref++;
      placed = placed.slice(0, pref); const need = target[pref]; const tk = pool.find((x) => !placed.includes(x) && x.c === need);
      if (!tk) return; hints++; placed.push(tk); sfx('pop'); hintBtn.querySelector('span').textContent = `Подсказка (${hintsMax - hints})`; if (hints >= hintsMax) hintBtn.disabled = true; draw(); if (placed.length === n) check();
    } }, icon('lightbulb'), h('span', `Подсказка (${hintsMax})`)) : null;
    ctx.stage.append(prompt, slots, tiles, h('div.row.wrap', { style: 'justify-content:center' }, hintBtn));
    ctx.addAction(idkBtn(() => { done = true; ctx.hideActions(); res({ correct: false, ms: t(), hints, answerText }); }));
    draw();
  });
}

registerGame({
  id: 'letters', name: 'Сборка из букв', icon: 'type', group: 'Письмо и сборка', desc: 'Соберите слово из рассыпанных букв', cap: 4, slowMs: 10000,
  eligible: (w) => { const l = [...w.term.replace(/\s/g, '')].length; return l >= 2 && l <= 16 && w.term.split(/\s+/).length <= 3; },
  play(ctx, item) {
    const w = item.word; const text = item.dir === 'r' || true ? w.term : cleanTarget(firstTr(w));
    const chars = []; const gaps = new Set(); [...text].forEach((c) => { if (/\s/.test(c)) { gaps.add(chars.length - 1); } else chars.push(c); });
    const prompt = promptBlock({ word: w, dir: 'r' }, { showImage: true }); prompt.append(h('div.row', { style: 'justify-content:center' }, speakBtn(w, { cls: 'sm' })));
    return assemble(ctx, item, { prompt, tokens: chars.map((c, i) => ({ c, i })), target: chars, gaps, keyboard: true, answerText: w.term });
  },
});

registerGame({
  id: 'syllables', name: 'Сборка из слогов', icon: 'puzzle', group: 'Письмо и сборка', desc: 'Расставьте слоги в правильном порядке', cap: 4, slowMs: 12000,
  eligible: (w) => { const p = parseSyl(w.syllables); return p.length >= 2 && p.length <= 8; },
  play(ctx, item) {
    const w = item.word; const parts = parseSyl(w.syllables);
    const prompt = promptBlock({ word: w, dir: 'r' }, { showImage: true }); prompt.append(h('div.row', { style: 'justify-content:center' }, speakBtn(w, { cls: 'sm' })));
    return assemble(ctx, item, { prompt, tokens: parts.map((c, i) => ({ c: c.trim(), i })), target: parts.map((c) => c.trim()), colored: true, speakTile: true, answerText: parts.join('·') });
  },
});

registerGame({
  id: 'sentence', name: 'Составь предложение', icon: 'rows-3', group: 'Письмо и сборка', desc: 'Соберите предложение из слов', cap: 4, slowMs: 20000, needs: 'examples',
  eligible: (w) => (w.examples || []).some((e) => { const n = e.text?.trim().split(/\s+/).length; return n >= 3 && n <= 12; }),
  play(ctx, item) {
    const w = item.word; const ex = pick(w.examples.filter((e) => { const n = e.text?.trim().split(/\s+/).length; return n >= 3 && n <= 12; }));
    const words = ex.text.trim().split(/\s+/);
    const prompt = h('div.q-prompt', h('div.muted', 'Составьте предложение'), ex.translation ? h('div.q-sentence', ex.translation) : h('div.q-sentence', displayTerm(w)), h('div.row', { style: 'justify-content:center' }, h('button.btn.sm.ghost', { type: 'button', onclick: () => sayText(ex.text, w.lang) }, icon('volume-2'), 'Прослушать')));
    return assemble(ctx, item, { prompt, tokens: words.map((c, i) => ({ c, i })), target: words, joiner: ' ', hintsMax: 2, answerText: ex.text });
  },
});
