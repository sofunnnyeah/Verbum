import { registerGame } from '../registry.js';
import { h, icon, shuffle, sample, pick, D, S, fold, displayTerm, sayWord, sayText, promptBlock, optionGrid, distractors, firstTr, pr, stopwatch, typedAnswer, misspell, speakBtn, getLang, parseSyl } from '../kit.js';
import { hasVoice } from '../../audio/tts.js';
import { stripParens } from '../../domain/text.js';

export function idkBtn(onClick) { return h('button.btn.ghost.sm.idk', { type: 'button', onclick: onClick }, icon('circle-help'), 'Не знаю'); }

/** Универсальный вопрос с вариантами. options: строки; correct: индекс */
export function mcq(ctx, item, { prompt, options, correct, onPickExtra, keys = true }) {
  return new Promise((res) => {
    const t = stopwatch(); let finished = false;
    const finish = (ok, picked) => { if (finished) return; finished = true; res({ correct: ok, ms: t(), picked }); };
    const grid = optionGrid(options, (i) => {
      const ok = i === correct; grid.mark(i, ok); if (!ok) grid.mark(correct, true);
      grid.btns.forEach((b, k) => { if (k !== i && k !== correct) b.classList.add('dim'); });
      ctx.hideActions?.(); finish(ok, options[i]);
    }, { keys });
    const skip = idkBtn(() => { grid.lock(); grid.mark(correct, true); ctx.hideActions?.(); finish(false, null); });
    ctx.stage.append(prompt, grid.el); ctx.addAction(skip);
    ctx.onKey((e) => grid.key(e));
  });
}

function buildOptions(item, pool, n, getCorrect, getText) {
  const d = distractors(item, pool, n - 1, { text: getText });
  const correct = getCorrect();
  const opts = shuffle([correct, ...d]);
  return { options: opts, correct: opts.indexOf(correct) };
}

registerGame({
  id: 'quiz', name: 'Выбор перевода', icon: 'list-checks', group: 'Основные', desc: 'Слово и 4 варианта ответа', cap: 4, slowMs: 5000, needsPool: 3,
  async play(ctx, item) {
    const p = pr(item); const w = item.word;
    const getText = (x) => (item.dir === 'f' ? firstTr(x) : displayTerm(x));
    const correct = () => (item.dir === 'f' ? p.answers[Math.floor(Math.random() * Math.min(2, p.answers.length))] : displayTerm(w));
    const { options, correct: ci } = buildOptions(item, ctx.pool, 4, correct, getText);
    return mcq(ctx, item, { prompt: promptBlock(item, { showImage: true, showSyl: false }), options, correct: ci });
  },
});

registerGame({
  id: 'picture', name: 'Угадай по картинке', icon: 'image', group: 'Звук и картинки', desc: 'Выберите или впишите слово по изображению', cap: 4, slowMs: 6000, needsPool: 3, needs: 'image',
  eligible: (w) => !!w.images?.length,
  async play(ctx, item) {
    const w = item.word; const variant = ctx.opts.variant === 'mixed' || !ctx.opts.variant ? (Math.random() < 0.5 ? 'choice' : 'write') : ctx.opts.variant;
    const img = h('img.q-img.big', { alt: '' }); D.mediaURL(w.images[Math.floor(Math.random() * w.images.length)]).then((u) => (img.src = u));
    const prompt = h('div.q-prompt', img, h('div.muted', variant === 'choice' ? 'Какое это слово?' : 'Напишите слово'), w.pos ? null : null);
    if (variant === 'choice' || ctx.pool.length < 4) {
      const asTerm = { word: w, dir: 'r' };
      const d = distractors(asTerm, ctx.pool, 3, { text: (x) => displayTerm(x) });
      const correct = displayTerm(w); const options = shuffle([correct, ...d]);
      if (options.length >= 2) return mcq(ctx, item, { prompt, options, correct: options.indexOf(correct) });
    }
    ctx.cap = 5;
    return new Promise((res) => {
      const t = stopwatch();
      const answers = [w.term, displayTerm(w)];
      const ta = typedAnswer(ctx, { answers, lang: w.lang, onSubmit: (r) => res({ correct: r.ok, near: r.near, ms: t(), hints: r.hints, input: r.input, typed: true }) });
      ctx.stage.append(prompt, ta.el); ta.focus();
      ctx.addAction(idkBtn(() => { ta.lock(); ctx.hideActions(); res({ correct: false, ms: t(), hints: ta.hints }); }));
    });
  },
});

registerGame({
  id: 'listening', name: 'Аудирование', icon: 'headphones', group: 'Звук и картинки', desc: 'Определите слово на слух', cap: 5, slowMs: 7000, needsPool: 3, noAutoSpeakQuestion: true,
  eligible: (w) => hasVoice(w.lang) || !!w.audio?.length,
  async play(ctx, item) {
    const w = item.word; const variant = ctx.opts.variant === 'mixed' || !ctx.opts.variant ? (Math.random() < 0.65 ? 'choice' : 'write') : ctx.opts.variant;
    const prompt = h('div.q-prompt', h('div.row', { style: 'justify-content:center;gap:14px' }, speakBtn(w, { cls: 'lg big-speak' }), speakBtn(w, { slow: true, cls: 'lg' })), h('div.muted', variant === 'choice' ? 'Прослушайте и выберите слово' : 'Прослушайте и впишите слово'));
    setTimeout(() => sayWord(w), 350);
    if (variant === 'choice' && ctx.pool.length >= 3) {
      const d = distractors({ word: w, dir: 'r' }, ctx.pool, 3, { text: (x) => displayTerm(x) });
      const correct = displayTerm(w); const options = shuffle([correct, ...d]);
      if (options.length >= 2) return mcq(ctx, item, { prompt, options, correct: options.indexOf(correct) });
    }
    return new Promise((res) => {
      const t = stopwatch();
      const ta = typedAnswer(ctx, { answers: [w.term, displayTerm(w)], lang: w.lang, onSubmit: (r) => res({ correct: r.ok, near: r.near, ms: t(), hints: r.hints, input: r.input, typed: true }) });
      ctx.stage.append(prompt, ta.el); ta.focus();
      ctx.addAction(idkBtn(() => { ta.lock(); ctx.hideActions(); res({ correct: false, ms: t(), hints: ta.hints }); }));
    });
  },
});

registerGame({
  id: 'spot', name: 'Найди ошибку', icon: 'spell-check', group: 'Головоломки', desc: 'Правильное написание или неверный перевод', cap: 4, slowMs: 7000, needsPool: 3,
  async play(ctx, item) {
    const w = item.word; const kind = Math.random() < 0.5 || ctx.pool.length < 4 ? 'spelling' : 'pair';
    if (kind === 'spelling') {
      const wrong = misspell(w.term, w.lang);
      if (wrong.length >= 2) {
        const correct = w.term; const options = shuffle([correct, ...wrong.slice(0, 3)]);
        const prompt = h('div.q-prompt', h('div.muted', 'Как правильно пишется?'), h('div.q-word.sm', firstTr(w)), w.images?.length ? promptBlock({ word: w, dir: 'r' }, { hideText: true }) : null);
        return mcq(ctx, item, { prompt, options, correct: options.indexOf(correct) });
      }
    }
    // неверная пара: три верных + одна подменённая
    const others = distractors({ word: w, dir: 'f' }, ctx.pool, 2, { text: (x) => displayTerm(x) });
    const otherWords = ctx.pool.filter((x) => x.id !== w.id && others.includes(displayTerm(x)));
    const group = [w, ...otherWords.slice(0, 2)];
    const victim = pick(group); const swapSrc = ctx.pool.filter((x) => x.id !== victim.id && !group.includes(x) && firstTr(x) && fold(firstTr(x)) !== fold(firstTr(victim)));
    if (swapSrc.length) {
      const fake = firstTr(pick(swapSrc));
      const lines = group.map((x) => ({ text: displayTerm(x) + '  —  ' + (x === victim ? fake : firstTr(x)), bad: x === victim }));
      const options = shuffle(lines); const idx = options.findIndex((o) => o.bad);
      const prompt = h('div.q-prompt', h('div.muted', 'В одной паре перевод неверный. Найдите её.'));
      const r = await mcq(ctx, { word: victim, dir: 'f' }, { prompt, options: options.map((o) => o.text), correct: idx });
      r.correct = r.correct && true; r.targetWord = victim; r.mixed = true; r.answerText = displayTerm(victim) + ' — ' + firstTr(victim);
      return r;
    }
    const wrong = misspell(w.term, w.lang); const correct = w.term; const options = shuffle([correct, ...wrong]);
    return mcq(ctx, item, { prompt: h('div.q-prompt', h('div.muted', 'Как правильно пишется?'), h('div.q-word.sm', firstTr(w))), options, correct: options.indexOf(correct) });
  },
});

registerGame({
  id: 'cloze', name: 'Вставь слово', icon: 'text-cursor-input', group: 'Письмо и сборка', desc: 'Пропуск в предложении', cap: 4, slowMs: 8000, needsPool: 3, needs: 'examples',
  eligible: (w) => (w.examples || []).some((e) => e.text && new RegExp(escapeRe(w.term), 'i').test(e.text)),
  async play(ctx, item) {
    const w = item.word; const ex = pick(w.examples.filter((e) => new RegExp(escapeRe(w.term), 'i').test(e.text)));
    const re = new RegExp(escapeRe(w.term), 'i'); const m = re.exec(ex.text); const shown = m[0];
    const before = ex.text.slice(0, m.index), after = ex.text.slice(m.index + shown.length);
    const blank = h('span.blank', '    ');
    const prompt = h('div.q-prompt', h('div.q-sentence', before, blank, after), ex.translation ? h('div.muted', ex.translation) : null);
    const asTerm = { word: w, dir: 'r' };
    const d = distractors(asTerm, ctx.pool, 3, { text: (x) => x.term });
    const options = shuffle([shown, ...d]);
    if (options.length >= 3) { const r = await mcq(ctx, item, { prompt, options, correct: options.indexOf(shown) }); r.answerText = shown; return r; }
    return new Promise((res) => {
      const t = stopwatch(); const ta = typedAnswer(ctx, { answers: [shown, w.term], lang: w.lang, onSubmit: (r) => res({ correct: r.ok, near: r.near, ms: t(), hints: r.hints, input: r.input, answerText: shown }) });
      ctx.stage.append(prompt, ta.el); ta.focus();
    });
  },
});
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

registerGame({
  id: 'odd', name: 'Лишнее слово', icon: 'shapes', group: 'Головоломки', desc: 'Найдите слово из другой категории', cap: 4, slowMs: 9000,
  eligible: (w, ctx) => !!w.categoryId && ctx.pool.filter((x) => x.categoryId === w.categoryId).length >= 4 && ctx.pool.some((x) => x.categoryId && x.categoryId !== w.categoryId && x.courseId === w.courseId),
  async play(ctx, item) {
    const w = item.word; const same = sample(ctx.pool.filter((x) => x.categoryId === w.categoryId && x.id !== w.id), 3);
    const oddCands = ctx.pool.filter((x) => x.categoryId && x.categoryId !== w.categoryId && x.courseId === w.courseId);
    const odd = pick(oddCands); const label = (x) => (item.dir === 'f' ? displayTerm(x) : firstTr(x) || displayTerm(x));
    const options = shuffle([...same, w, odd]); const oi = options.indexOf(odd);
    const prompt = h('div.q-prompt', h('div.muted', 'Какое слово лишнее?'));
    const r = await mcq(ctx, item, { prompt, options: options.map(label), correct: oi });
    r.answerText = label(odd) + ' (' + (D.getCategory(odd.categoryId)?.name || '?') + ')'; r.targetWord = w;
    return r;
  },
});
