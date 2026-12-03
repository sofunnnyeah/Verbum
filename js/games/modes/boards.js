import { registerGame } from '../registry.js';
import { h, icon, shuffle, sample, pick, D, S, displayTerm, sayWord, promptBlock, optionGrid, distractors, firstTr, pr, stopwatch, speakBtn, getLang, sfx, parseSyl, fold, clear } from '../kit.js';
import { idkBtn, mcq } from './choice.js';
import { previewIntervals, schedule, newProgress } from '../../domain/srs.js';
import { setSetting } from '../../core/settings.js';
import { fmtDuration } from '../../core/util.js';

// ---------------- Карточки ----------------
registerGame({
  id: 'cards', name: 'Карточки', icon: 'layers', group: 'Основные', desc: 'Переверните карточку и оцените, насколько хорошо знаете слово', srs: 'full', cap: 5,
  play(ctx, item) {
    return new Promise((res) => {
      const w = item.word; const p = pr(item); const t = stopwatch(); let flipped = false;
      const front = h('div.face.front', promptBlock(item, { showImage: true, showSyl: false }), h('div.faint.small.tap', 'Нажмите, чтобы перевернуть'));
      const backInner = h('div.stack', { style: 'align-items:center;text-align:center' });
      if (item.dir === 'f') backInner.append(h('div.q-word', p.answers.join(', ')));
      else backInner.append(h('div.q-word', p.answerMain));
      const sylBox = parseSyl(w.syllables).length > 1 && S.showSyllables ? h('div.q-word.sm', h('span.syl' + (S.syllableDots ? '.dots' : ''), parseSyl(w.syllables).map((x) => h('span', x)))) : null;
      if (item.dir === 'f') { if (w.images?.length) { const im = h('img.q-img.sm', { alt: '' }); D.mediaURL(w.images[0]).then((u) => (im.src = u)); backInner.append(im); } if (sylBox) backInner.append(sylBox); }
      else { if (sylBox) backInner.append(sylBox); if (w.images?.length) { const im = h('img.q-img.sm', { alt: '' }); D.mediaURL(w.images[0]).then((u) => (im.src = u)); backInner.append(im); } }
      backInner.append(h('div.row', { style: 'justify-content:center' }, speakBtn(w, { cls: 'sm' }), speakBtn(w, { slow: true, cls: 'sm' })));
      if (w.examples?.[0]?.text) backInner.append(h('div.ex', h('div.word-font', w.examples[0].text), w.examples[0].translation ? h('div.muted.small', w.examples[0].translation) : null));
      if (w.notes) backInner.append(h('div.muted.small.note', '💡 ' + w.notes));
      const back = h('div.face.back', backInner);
      const inner = h('div.inner', front, back); const card = h('div.flip-card', { tabindex: 0, role: 'button', 'aria-label': 'Перевернуть карточку', onclick: flip, onkeydown: (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); } } }, inner);
      const prog = D.getProgress(w.id, item.dir) || newProgress(w.id, item.dir, S);
      const iv = previewIntervals(prog, S);
      const grades = h('div.grades.hidden', [['Снова', 1, 'bad'], ['Трудно', 3, 'warn'], ['Хорошо', 4, 'good'], ['Легко', 5, 'primary']].map(([l, q, c], i) => h('button.btn.grade.' + c, { type: 'button', onclick: () => grade(q) }, h('span.k', String(i + 1)), l, h('small', iv[i]))));
      function flip() { if (flipped) return; flipped = true; card.classList.add('flipped'); grades.classList.remove('hidden'); sfx('flip'); import('../../audio/speech.js').then((m) => { if (S.autoSpeak !== 'off' && item.dir === 'r') m.sayWord(w); }); }
      function grade(q) { ctx.hideActions(); res({ correct: q >= 3, q, ms: t(), hints: 0, noFeedback: true }); }
      ctx.onKey((e) => { if (!flipped && (e.key === ' ' || e.key === 'Enter')) { flip(); return true; } if (flipped) { const n = parseInt(e.key, 10); if (n >= 1 && n <= 4) { grade([1, 3, 4, 5][n - 1]); return true; } } return false; });
      ctx.stage.append(card, grades); card.focus();
    });
  },
});

// ---------------- Поиск соответствий ----------------
registerGame({
  id: 'match', name: 'Найди пары', icon: 'columns-2', group: 'Основные', desc: 'Соедините слова с переводами', kind: 'board', srs: 'light', cap: 4, boardSize: [4, 6], minItems: 3,
  playBoard(ctx, items) {
    return new Promise((res) => {
      const t = stopwatch(); const n = items.length; const miss = items.map(() => 0); let left = n, selL = null;
      const L = items.map((it, i) => ({ i, text: it.dir === 'f' ? displayTerm(it.word) : firstTr(it.word) })); const R = shuffle(items.map((it, i) => ({ i, text: it.dir === 'f' ? firstTr(it.word) : displayTerm(it.word) })));
      const colL = h('div.col'), colR = h('div.col'); const bl = {}, br = {};
      L.forEach((x) => { bl[x.i] = h('button.mt', { type: 'button', onclick: () => selectL(x.i) }, x.text); colL.append(bl[x.i]); });
      R.forEach((x) => { br[x.i] = h('button.mt', { type: 'button', onclick: () => selectR(x.i) }, x.text); colR.append(br[x.i]); });
      const selectL = (i) => { if (bl[i].classList.contains('done')) return; sfx('click'); if (selL !== null) bl[selL].classList.remove('sel'); selL = i; bl[i].classList.add('sel'); if (items[i].dir === 'f') sayWord(items[i].word); };
      const selectR = (j) => {
        if (br[j].classList.contains('done') || selL === null) { if (selL === null) { br[j].classList.add('nudge'); setTimeout(() => br[j].classList.remove('nudge'), 300); } return; }
        if (selL === j) { bl[j].classList.remove('sel'); bl[j].classList.add('done'); br[j].classList.add('done'); sfx('correct'); selL = null; if (--left === 0) setTimeout(() => res(items.map((it, i) => ({ correct: miss[i] === 0, ms: t() / n, hints: 0, light: true }))), 500); }
        else { miss[selL]++; miss[j]++; sfx('wrong'); const a = bl[selL], b = br[j]; a.classList.add('shake', 'bad'); b.classList.add('shake', 'bad'); setTimeout(() => { a.classList.remove('shake', 'bad', 'sel'); b.classList.remove('shake', 'bad'); }, 450); selL = null; }
      };
      ctx.stage.append(h('div.q-prompt', h('div.muted', 'Выберите слово слева, затем его пару справа')), h('div.match', colL, colR));
    });
  },
});

// ---------------- Мемори ----------------
registerGame({
  id: 'memory', name: 'Мемори', icon: 'grid-3x3', group: 'Основные', desc: 'Найдите пары: слово — перевод или слово — картинка', kind: 'board', srs: 'light', cap: 3, boardSize: [6, 8], minItems: 4,
  playBoard(ctx, items) {
    return new Promise((res) => {
      const t = stopwatch(); const n = items.length; const miss = items.map(() => 0);
      const useImg = items.every((it) => it.word.images?.length) && Math.random() < 0.6;
      const cards = shuffle(items.flatMap((it, i) => [{ i, side: 'a', it }, { i, side: 'b', it }]));
      let first = null, lock = false, found = 0, moves = 0; const els = [];
      const movesEl = h('span.badge', 'Ходы: 0');
      const faceFor = (c) => { if (c.side === 'a') return useImg ? (() => { const im = h('img', { alt: '' }); D.mediaURL(c.it.word.images[0], true).then((u) => (im.src = u)); return im; })() : h('span', c.it.dir === 'f' ? displayTerm(c.it.word) : firstTr(c.it.word)); return h('span', useImg ? displayTerm(c.it.word) : (c.it.dir === 'f' ? firstTr(c.it.word) : displayTerm(c.it.word))); };
      const grid = h('div.memory' + (cards.length > 12 ? '.big' : ''));
      cards.forEach((c, idx) => {
        const el = h('button.mcard', { type: 'button', 'aria-label': 'Карточка', onclick: () => flip(idx) }, h('div.inner', h('div.face.front', '?'), h('div.face.back', faceFor(c)))); els.push(el); grid.append(el);
      });
      function flip(idx) {
        const c = cards[idx], el = els[idx]; if (lock || el.classList.contains('flipped') || el.classList.contains('done')) return;
        el.classList.add('flipped'); sfx('flip'); if (c.side === 'b' || !useImg) { if (c.it.dir === 'f' ? (!useImg && c.side === 'a') : false) sayWord(c.it.word); }
        if (first === null) { first = idx; return; }
        moves++; movesEl.textContent = 'Ходы: ' + moves; const a = cards[first], b = c; const ea = els[first];
        if (a.i === b.i) { setTimeout(() => { ea.classList.add('done'); el.classList.add('done'); sfx('correct'); }, 250); first = null; if (++found === n) setTimeout(() => res(items.map((it, k) => ({ correct: miss[k] <= 1, ms: t() / n, hints: 0, light: true }))), 800); }
        else { miss[a.i]++; miss[b.i]++; lock = true; setTimeout(() => { ea.classList.remove('flipped'); el.classList.remove('flipped'); first = null; lock = false; }, 950); }
      }
      ctx.stage.append(h('div.row', { style: 'justify-content:center' }, movesEl), grid);
    });
  },
});

// ---------------- Сортировка по категориям ----------------
registerGame({
  id: 'sort', name: 'Сортировка', icon: 'folder-open', group: 'Головоломки', desc: 'Разложите слова по категориям', kind: 'board', srs: 'light', cap: 4, boardSize: [6, 9], minItems: 4, needs: 'categories',
  pickItems(pool, n) {
    const by = new Map(); pool.forEach((w) => { if (w.categoryId) { if (!by.has(w.categoryId)) by.set(w.categoryId, []); by.get(w.categoryId).push(w); } });
    const cats = shuffle([...by.entries()].filter(([, ws]) => ws.length >= 3)); if (cats.length < 2) return null;
    const chosen = cats.slice(0, n > 7 ? 3 : 2); const per = Math.ceil(n / chosen.length);
    return chosen.flatMap(([, ws]) => sample(ws, Math.min(per, ws.length))).map((word) => ({ word, dir: 'f' }));
  },
  playBoard(ctx, items) {
    return new Promise((res) => {
      const t = stopwatch(); const catIds = [...new Set(items.map((i) => i.word.categoryId))]; const miss = items.map(() => 0); let sel = null, left = items.length;
      const bucketEls = {}, chips = [];
      const chipBox = h('div.chip-pool');
      items.forEach((it, i) => { const c = h('button.wchip', { type: 'button', onclick: () => { if (c.classList.contains('placed')) return; sfx('click'); chips.forEach((x) => x.classList.remove('sel')); sel = i; c.classList.add('sel'); sayWord(it.word); } }, displayTerm(it.word), h('small', firstTr(it.word))); chips.push(c); chipBox.append(c); });
      const buckets = h('div.buckets', catIds.map((id) => { const cat = D.getCategory(id); const b = h('button.bucket', { type: 'button', onclick: () => drop(id) }, h('div.bh', cat?.emoji || '📁', ' ', cat?.name || '?'), h('div.bi')); bucketEls[id] = b; return b; }));
      function drop(id) {
        if (sel === null) return; const i = sel; const it = items[i];
        if (it.word.categoryId === id) { const chip = chips[i]; chip.classList.remove('sel'); chip.classList.add('placed'); bucketEls[id].querySelector('.bi').append(h('span.mini', displayTerm(it.word))); chip.remove(); sfx('correct'); sel = null; if (--left === 0) setTimeout(() => res(items.map((x, k) => ({ correct: miss[k] === 0, ms: t() / items.length, hints: 0, light: true }))), 500); }
        else { miss[i]++; sfx('wrong'); bucketEls[id].classList.add('shake', 'bad'); setTimeout(() => bucketEls[id].classList.remove('shake', 'bad'), 450); }
      }
      ctx.stage.append(h('div.q-prompt', h('div.muted', 'Выберите слово, затем категорию, к которой оно относится')), buckets, chipBox);
    });
  },
});

// ---------------- Поиск слов (головоломка) ----------------
registerGame({
  id: 'wordsearch', name: 'Поиск слов', icon: 'grid-3x3', group: 'Головоломки', desc: 'Найдите в сетке слова по их переводам', kind: 'board', srs: 'light', cap: 3, boardSize: [5, 7], minItems: 3,
  pickItems(pool, n) { const ok = pool.filter((w) => { const t = w.term.replace(/[\s\-]/g, ''); return t.length >= 3 && t.length <= 10 && /^\p{L}+$/u.test(t) && firstTr(w); }); if (ok.length < 3) return null; return sample(ok, n).map((word) => ({ word, dir: 'f' })); },
  playBoard(ctx, items) {
    return new Promise((res) => {
      const t = stopwatch(); const words = items.map((it) => it.word.term.replace(/[\s\-]/g, '').toUpperCase());
      const maxLen = Math.max(...words.map((w) => w.length)); const size = Math.min(12, Math.max(8, maxLen + 1, Math.ceil(Math.sqrt(words.join('').length * 3.2))));
      const grid = Array.from({ length: size }, () => Array(size).fill('')); const placedAt = [];
      const DIRS = [[0, 1], [1, 0], [1, 1], [-1, 1], [0, -1], [-1, 0]];
      const order = words.map((w, i) => i).sort((a, b) => words[b].length - words[a].length);
      for (const wi of order) {
        const w = [...words[wi]]; let ok = false;
        for (let tries = 0; tries < 200 && !ok; tries++) {
          const d = pick(DIRS); const r0 = Math.floor(Math.random() * size), c0 = Math.floor(Math.random() * size);
          const r1 = r0 + d[0] * (w.length - 1), c1 = c0 + d[1] * (w.length - 1); if (r1 < 0 || r1 >= size || c1 < 0 || c1 >= size) continue;
          let fits = true; for (let k = 0; k < w.length; k++) { const ch = grid[r0 + d[0] * k][c0 + d[1] * k]; if (ch && ch !== w[k]) { fits = false; break; } }
          if (!fits) continue; for (let k = 0; k < w.length; k++) grid[r0 + d[0] * k][c0 + d[1] * k] = w[k]; placedAt[wi] = { r0, c0, d, len: w.length }; ok = true;
        }
      }
      const alpha = [...new Set(words.join(''))]; const fillers = alpha.length > 6 ? alpha : [...(/[А-ЯЁІЇЄҐ]/.test(words[0]) ? 'АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЭЮЯ' : 'ABCDEFGHIKLMNOPRSTUVWZ')];
      for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (!grid[r][c]) grid[r][c] = pick(fillers);
      const found = new Set(); let hints = 0;
      const cells = []; const board = h('div.wsgrid', { style: { '--n': size } });
      for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) { const el = h('div.wc', { dataset: { r, c } }, grid[r][c]); cells.push(el); board.append(el); }
      const cellAt = (r, c) => cells[r * size + c];
      const clueEls = items.map((it, i) => h('li', { dataset: { i } }, firstTr(it.word) + ' ', h('span.faint.small', '· ' + words[i].length + ' букв')));
      const list = h('ul.clues-list', clueEls);
      let start = null, cur = [];
      const lineTo = (a, b) => { const dr = b.r - a.r, dc = b.c - a.c; const len = Math.max(Math.abs(dr), Math.abs(dc)); if (!(dr === 0 || dc === 0 || Math.abs(dr) === Math.abs(dc))) return [a]; const sr = Math.sign(dr), sc = Math.sign(dc); return Array.from({ length: len + 1 }, (_, k) => ({ r: a.r + sr * k, c: a.c + sc * k })); };
      const paint = (line) => { cells.forEach((e) => e.classList.remove('pick')); line.forEach(({ r, c }) => cellAt(r, c).classList.add('pick')); };
      const posOf = (e) => { const el = document.elementFromPoint(e.clientX, e.clientY); if (el?.classList.contains('wc')) return { r: +el.dataset.r, c: +el.dataset.c }; return null; };
      board.addEventListener('pointerdown', (e) => { const p = posOf(e); if (!p) return; e.preventDefault(); start = p; cur = [p]; paint(cur); board.setPointerCapture?.(e.pointerId); });
      board.addEventListener('pointermove', (e) => { if (!start) return; const p = posOf(e); if (p) { cur = lineTo(start, p); paint(cur); } });
      const end = () => { if (!start) return; const str = cur.map(({ r, c }) => grid[r][c]).join(''); const rev = [...str].reverse().join(''); const wi = words.findIndex((w, i) => !found.has(i) && (w === str || w === rev)); cells.forEach((e) => e.classList.remove('pick')); if (wi >= 0 && cur.length > 1) { found.add(wi); cur.forEach(({ r, c }) => cellAt(r, c).classList.add('found')); clueEls[wi].classList.add('done'); sfx('correct'); sayWord(items[wi].word); if (found.size === words.length) setTimeout(() => finish(), 700); } else if (cur.length > 1) sfx('tick'); start = null; cur = []; };
      board.addEventListener('pointerup', end); board.addEventListener('pointercancel', end);
      const finish = () => res(items.map((it, i) => ({ correct: found.has(i), ms: t() / items.length, hints: hints && !found.has(i) ? 0 : 0, light: true })));
      const hintBtn = h('button.btn.sm', { type: 'button', onclick: () => { const i = words.findIndex((w, k) => !found.has(k)); if (i < 0) return; const p = placedAt[i]; hints++; cellAt(p.r0, p.c0).classList.add('hint'); sfx('pop'); } }, icon('lightbulb'), 'Подсказка');
      const giveUp = h('button.btn.sm.ghost', { type: 'button', onclick: () => { words.forEach((w, i) => { if (!found.has(i)) { const p = placedAt[i]; for (let k = 0; k < p.len; k++) cellAt(p.r0 + p.d[0] * k, p.c0 + p.d[1] * k).classList.add('missed'); } }); setTimeout(finish, 1400); } }, 'Сдаться');
      ctx.stage.append(h('div.q-prompt', h('div.muted', 'Найдите слова в сетке. Подсказки — переводы. Проведите пальцем по буквам.')), h('div.ws', board, h('div.stack.s', list, h('div.row.wrap', hintBtn, giveUp))));
    });
  },
});

// ---------------- Быстрая игра ----------------
registerGame({
  id: 'speed', name: 'Быстрая игра', icon: 'timer', group: 'Основные', desc: '60 секунд, очки, комбо и рекорды', kind: 'board', srs: 'light', cap: 4, boardSize: [12, 40], minItems: 4, needsPool: 3,
  playBoard(ctx, items) {
    return new Promise((res) => {
      const DUR = (ctx.opts.seconds || 60) * 1000; const t0 = performance.now(); let score = 0, combo = 0, bestCombo = 0, qi = 0, over = false; const stats = items.map(() => ({ ok: 0, bad: 0, seen: false }));
      const bar = h('div.bar', h('i', { style: { width: '100%', transition: 'none' } })); const scoreEl = h('div.speed-score', '0'); const comboEl = h('div.combo', ''); const timeEl = h('span.badge', '60');
      const qBox = h('div.speed-q'); const order = shuffle(items.map((_, i) => i));
      const tick = setInterval(() => { const left = Math.max(0, DUR - (performance.now() - t0)); bar.firstChild.style.width = (left / DUR) * 100 + '%'; timeEl.textContent = Math.ceil(left / 1000); if (left < 8000) bar.classList.add('urgent'); if (left <= 0) end(); }, 100);
      ctx.onCleanup(() => clearInterval(tick));
      function next() {
        if (over) return; const i = order[qi++ % order.length]; if (qi % order.length === 0) order.sort(() => Math.random() - 0.5); const it = items[i]; stats[i].seen = true;
        const p = pr(it); const getText = (x) => (it.dir === 'f' ? firstTr(x) : displayTerm(x));
        const d = distractors(it, ctx.pool, 3, { text: getText }); const correct = it.dir === 'f' ? p.answers[0] : displayTerm(it.word); const options = shuffle([correct, ...d]);
        clear(qBox); const grid = optionGrid(options, (k) => {
          const ok = k === options.indexOf(correct); grid.mark(k, ok); if (!ok) grid.mark(options.indexOf(correct), true);
          if (ok) { combo++; bestCombo = Math.max(bestCombo, combo); score += 10 + Math.min(combo, 10) * 2; stats[i].ok++; sfx(combo > 0 && combo % 5 === 0 ? 'combo' : 'correct'); } else { combo = 0; score = Math.max(0, score - 5); stats[i].bad++; sfx('wrong'); }
          scoreEl.textContent = score; comboEl.textContent = combo >= 3 ? '🔥 ×' + combo : ''; scoreEl.classList.remove('bump'); void scoreEl.offsetWidth; scoreEl.classList.add('bump');
          setTimeout(next, ok ? 220 : 650);
        });
        qBox.append(h('div.q-word', p.display), grid.el); ctx.onKey((e) => grid.key(e));
      }
      function end() { if (over) return; over = true; clearInterval(tick); const rec = S.records?.speed || 0; const isRec = score > rec; if (isRec) setSetting({ records: { ...(S.records || {}), speed: score }, speedHigh: score }); res(Object.assign(items.map((it, i) => ({ correct: stats[i].ok > 0 && stats[i].bad === 0 ? true : stats[i].ok > stats[i].bad, ms: 3000, hints: 0, light: true, skip: !stats[i].seen })), { speedScore: score, record: isRec, bestCombo, prevRecord: rec })); }
      ctx.stage.append(h('div.row.between', timeEl, comboEl, scoreEl), bar, qBox, h('div.row', { style: 'justify-content:center' }, h('button.btn.sm.ghost', { type: 'button', onclick: end }, 'Закончить')));
      next();
    });
  },
});
