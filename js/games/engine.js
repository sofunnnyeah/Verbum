// Раннер игровой сессии: показывает вопросы, записывает результаты, обновляет SRS, считает XP, показывает итоги.
import { h, icon, clear } from '../core/dom.js';
import * as D from '../db/data.js';
import { S, setSetting } from '../core/settings.js';
import { play as sfx } from '../audio/sfx.js';
import { sayWord, stopAll } from '../audio/speech.js';
import { getGame } from './registry.js';
import { navigate, goBack } from '../core/router.js';
import { gradeQuality, schedule, newProgress, levelOfProg } from '../domain/srs.js';
import { displayTerm, getLang } from '../domain/languages.js';
import { checkAchievements, invalidateStats } from './meta.js';
import { modal, confirmDialog, ring, toast } from '../ui/ui.js';
import { fmtDuration, uid, sleep, nWords } from '../core/util.js';
import { sylEl } from '../views/common.js';
import { scheduleAutoBackup } from '../db/backup.js';
import { answerText as defaultAnswer, firstTr } from './kit.js';
import { startPlan, reviewPlan, singlePlan, itemsFrom } from './launch.js';
import { diffEl } from './kit.js';
import { introEl, shouldShowIntro, markIntro } from './intro.js';
import { howtoOf } from './howto.js';
import { emit } from '../core/events.js';

export function runSession(plan) {
  const root = h('div.play');
  const st = { done: 0, total: plan.steps.reduce((a, s) => a + s.items.length, 0), ok: 0, bad: 0, streak: 0, best: 0, xp: 0, start: Date.now(), missed: new Map(), results: [], lives: S.lives || 0, ended: false, speed: null };
  const progressBar = h('div.bar', h('i', { style: { width: '0%' } }));
  const streakEl = h('div.pill.streak', icon('flame'), h('span', '0'));
  const xpEl = h('div.pill.xp', icon('zap'), h('span', '0'));
  const livesEl = st.lives ? h('div.pill.lives', '❤️'.repeat(st.lives)) : null;
  const timerEl = plan.timeLimit ? h('div.pill.timer', icon('clock'), h('span', fmtDuration(plan.timeLimit))) : null;
  const closeBtn = h('button.btn.ghost.icon', { 'aria-label': 'Выйти', onclick: () => exit() }, icon('x'));
  const head = h('div.play-head', closeBtn, h('div.grow', progressBar), streakEl, xpEl, livesEl, timerEl);
  const stageWrap = h('div.stage-wrap'); const actions = h('div.actions'); const fb = h('div.feedback.hidden');
  root.append(head, h('div.play-title', plan.title), stageWrap, actions, fb);

  const tipped = new Set(); let introResolve = null; let introStart = null;
  const modesIn = new Set(plan.steps.map((x) => x.mode)); const singleMode = plan.kind === 'game' && modesIn.size === 1;
  let cleanups = [], keyHandler = null, advance = null, taskId = 0, timerInt = null, destroyed = false;
  const onKey = (e) => {
    if (e.key === 'Escape') { exit(); return; }
    if (introStart && (e.key === 'Enter') && !/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName)) { e.preventDefault(); introStart(); return; }
    const inField = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
    if (!fb.classList.contains('hidden')) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); advance?.(); } return; }
    if (inField) return;
    if (keyHandler?.(e)) e.preventDefault();
  };
  document.addEventListener('keydown', onKey);
  if (plan.timeLimit) { const t0 = Date.now(); timerInt = setInterval(() => { const left = plan.timeLimit - (Date.now() - t0); timerEl.querySelector('span').textContent = fmtDuration(Math.max(0, left)); if (left <= 0) { clearInterval(timerInt); finish(true); } }, 500); }

  const setProgress = () => { progressBar.firstChild.style.width = Math.min(100, (st.done / st.total) * 100) + '%'; };
  const setPills = () => { streakEl.querySelector('span').textContent = st.streak; xpEl.querySelector('span').textContent = st.xp; if (livesEl) livesEl.textContent = '❤️'.repeat(Math.max(0, st.lives)) + '🖤'.repeat(Math.max(0, (S.lives || 0) - st.lives)); };

  async function record(item, mode, res) {
    const word = res.targetWord || item.word; const now = Date.now();
    const q = res.q ?? gradeQuality({ correct: res.correct, ms: res.ms, hints: res.hints, near: res.near, cap: mode.cap, slowMs: mode.slowMs });
    await D.logReview({ ts: now, wordId: word.id, dir: item.dir, mode: mode.id, correct: res.correct, ms: Math.round(res.ms || 0), hints: res.hints || 0, courseId: word.courseId, q, sid: st.sid });
    if (plan.srs !== false && S.gamesAffectSrs && !res.skip) {
      const light = mode.srs === 'light' || res.light;
      if (!(light && !res.correct) && mode.srs !== 'none') {
        const prev = D.getProgress(word.id, item.dir) || newProgress(word.id, item.dir, S);
        const next = schedule(prev, light ? Math.min(q, 3 + (q > 3 ? 1 : 0)) : q, S, now, res.ms || 0);
        await D.saveProgress(next);
      }
    }
    return q;
  }
  function xpFor(res, q) { if (res.correct) return Math.round((8 + Math.min(st.streak, 10)) * (q >= 5 ? 1.25 : q === 4 ? 1.1 : 1) * (res.light ? 0.5 : 1)); return res.light ? 0 : 1; }

  function showFeedback(item, res, mode, q) {
    return new Promise((resolve) => {
      const word = res.targetWord || item.word; const ok = res.correct;
      const ans = res.answerText ?? defaultAnswer(item);
      fb.className = 'feedback ' + (ok ? 'ok' : 'bad'); clear(fb);
      const detail = h('div.fb-detail');
      if (!ok) {
        if (res.typed && res.input && !res.mixed && ans) detail.append(h('div.small.muted', 'Вы ввели: ', h('b', res.input)), h('div.fb-ans', diffEl(res.input, String(ans))));
        else detail.append(h('div.fb-ans', ans));
      } else if (res.near && res.match) detail.append(h('div.small', 'Почти! Правильно: ', h('b', res.match)));
      const wc = h('div.fb-word', h('span.w1', displayTerm(word)), h('span.muted', ' — ' + (word.translations || []).join(', ')));
      const sylRow = word.syllables && S.showSyllables ? sylEl(word, { dots: S.syllableDots }) : null;
      const next = h('button.btn.primary.lg', { type: 'button', onclick: () => go() }, 'Далее', icon('arrow-right'));
      fb.append(h('div.fb-title', icon(ok ? 'circle-check' : 'circle-x'), ok ? (res.near ? 'Верно (с опечаткой)' : ['Верно!', 'Отлично!', 'Правильно!', 'Так держать!'][Math.floor(Math.random() * 4)]) : 'Неверно'), detail,
        h('div.fb-card', wc, sylRow, h('button.btn.sm.ghost', { type: 'button', onclick: () => sayWord(word) }, icon('volume-2'))), next);
      let timer = null; let moved = false;
      const go = () => { if (moved) return; moved = true; clearTimeout(timer); fb.classList.add('hidden'); advance = null; resolve(); };
      advance = go;
      if (ok && S.autoNext !== false) timer = setTimeout(go, res.near ? 1800 : 1000);
    });
  }

  function applyResult(item, mode, res, q, { feedback = true } = {}) {
    st.done++; if (res.correct) { st.ok++; st.streak++; st.best = Math.max(st.best, st.streak); } else { st.bad++; st.streak = 0; if (st.lives) st.lives--; }
    const gain = xpFor(res, q); st.xp += gain;
    const word = res.targetWord || item.word;
    st.results.push({ wordId: word.id, correct: res.correct, mode: mode.id, ms: res.ms });
    if (!res.correct && !res.light) st.missed.set(word.id, (st.missed.get(word.id) || 0) + 1);
    setProgress(); setPills();
  }

  async function playTask(task, queueRef) {
    const mode = getGame(task.mode); const id = ++taskId; emit('task', { mode: mode.id, kind: plan.kind, noMusic: !!task.opts?.noHints });
    cleanups.forEach((f) => { try { f(); } catch {} }); cleanups = []; keyHandler = null;
    const stage = h('div.stage.mode-' + mode.id); clear(stageWrap); if (!singleMode && !tipped.has(mode.id) && (S.gameIntro || 'always') !== 'never' && !(typeof (S.introSeen || {})[mode.id] === 'number' && S.introSeen[mode.id] >= 2) && (S.introSeen || {})[mode.id] !== 'hide') { tipped.add(mode.id); markIntro(mode.id, false); stageWrap.append(h('div.mode-tip', icon('lightbulb'), h('div', h('b', mode.name + '. '), howtoOf(mode.id).controls))); } stageWrap.append(stage); clear(actions); fb.classList.add('hidden'); window.scrollTo(0, 0);
    const ctx = { stage, plan, mode, opts: task.opts || {}, pool: plan.pool, all: plan.all, hints: task.opts?.noHints ? 0 : plan.hints,
      addAction: (el) => actions.append(el), hideActions: () => clear(actions), onKey: (fn) => { keyHandler = fn; }, onCleanup: (fn) => cleanups.push(fn) };
    if (mode.kind === 'board') {
      const results = await mode.playBoard(ctx, task.items);
      if (destroyed) return;
      const speed = results.speedScore !== undefined ? results : null;
      let okN = 0;
      for (let i = 0; i < task.items.length; i++) { const res = results[i]; if (res.skip) { st.total--; continue; } const q = await record(task.items[i], mode, res); applyResult(task.items[i], mode, res, q); if (res.correct) okN++; }
      if (speed) { st.speed = { score: speed.speedScore, record: speed.record, best: speed.bestCombo, prev: speed.prevRecord }; st.xp += Math.round(speed.speedScore / 4); setPills(); }
      sfx(okN === task.items.length ? 'done' : okN > 0 ? 'correct' : 'wrong');
      await boardSummary(task, results, okN, speed);
      return;
    }
    // item
    const item = task.items[0];
    if (!mode.noAutoSpeakQuestion && item.dir === 'f' && (S.autoSpeak === 'question' || S.autoSpeak === 'both') && mode.id !== 'cards') setTimeout(() => { if (id === taskId) sayWord(item.word); }, 250);
    let res;
    try { res = await mode.play(ctx, item); } catch (e) { console.error('[game]', mode.id, e); toast('Задание пропущено из-за ошибки: ' + e.message, { type: 'bad' }); st.total--; setProgress(); return; }
    if (destroyed) return;
    const q = await record(item, mode, res);
    applyResult(item, mode, res, q);
    if (res.noFeedback) { sfx(res.correct ? 'pop' : 'click'); return; }
    sfx(res.correct ? 'correct' : 'wrong'); stage.classList.add(res.correct ? 'flash-ok' : 'flash-bad');
    if (res.correct && st.streak > 0 && st.streak % 5 === 0) setTimeout(() => sfx('combo'), 250);
    if (!destroyed && (S.autoSpeak === 'answer' || S.autoSpeak === 'both') && !mode.noAutoSpeakAnswer) sayWord(res.targetWord || item.word);
    if (plan.requeue && !res.correct && !item.retried) queueRef.splice(Math.min(queueRef.length, 3), 0, { mode: task.mode, items: [{ ...item, retried: true }], opts: task.opts });
    await showFeedback(item, res, mode, q);
  }
  async function boardSummary(task, results, okN, speed) {
    clear(actions); fb.className = 'feedback ' + (okN === results.length || speed ? 'ok' : 'bad'); clear(fb);
    const missed = task.items.filter((_, i) => !results[i].correct);
    fb.append(h('div.fb-title', icon('circle-check'), speed ? `Очки: ${speed.speedScore}` : `Верно с первого раза: ${okN} из ${results.length}`),
      speed ? h('div.fb-detail', h('div.small', 'Лучшее комбо: ' + speed.bestCombo + (speed.record ? ' · 🏆 Новый рекорд!' : speed.prevRecord ? ' · Рекорд: ' + speed.prevRecord : ''))) : (missed.length ? h('div.fb-detail', h('div.small.muted', 'Стоит повторить: ', missed.map((m) => displayTerm(m.word)).join(', '))) : null),
      h('button.btn.primary.lg', { onclick: () => advance?.() }, 'Далее', icon('arrow-right')));
    await new Promise((r) => { advance = () => { advance = null; fb.classList.add('hidden'); r(); }; });
  }

  async function main() {
    st.sid = uid();
    const queue = []; plan.steps.forEach((s) => { if (getGame(s.mode)?.kind === 'board') queue.push(s); else s.items.forEach((it) => queue.push({ mode: s.mode, items: [it], opts: s.opts })); });
    st.total = queue.reduce((a, t) => a + t.items.length, 0); setProgress(); setPills();
    const g0 = getGame(plan.steps[0]?.mode);
    if (singleMode && g0 && shouldShowIntro(g0.id)) {
      await new Promise((resolve) => {
        introResolve = resolve; const it = introEl(g0, plan, { onStart: () => { introStart = null; resolve(); }, onExit: () => exit() });
        introStart = it.start; clear(stageWrap); clear(actions); stageWrap.append(it.el); root.classList.add('intro-on');
      });
      root.classList.remove('intro-on'); introResolve = null; introStart = null; clear(stageWrap);
      if (destroyed) return; st.start = Date.now();
    }
    while (queue.length && !st.ended && !destroyed) {
      if (st.lives === 0 && S.lives > 0 && st.bad > 0) break;
      const task = queue.shift(); await playTask(task, queue);
    }
    if (!destroyed && !st.ended) finish();
  }

  async function finish(timeUp) {
    if (st.ended || destroyed) return; st.ended = true; emit('task', null); clearInterval(timerInt); stopAll(); cleanups.forEach((f) => { try { f(); } catch {} }); keyHandler = null; advance = null;
    const total = st.ok + st.bad; const dur = Date.now() - st.start; const acc = total ? st.ok / total : 0;
    if (total >= 5 && acc >= 0.9) st.xp += 20;
    if (total > 0) {
      await D.saveSession({ id: st.sid, start: st.start, end: Date.now(), durationMs: dur, mode: plan.steps.length === 1 ? plan.steps[0].mode : 'mixed', kind: plan.kind, title: plan.title, total, correct: st.ok, wrong: st.bad, xp: st.xp, bestStreak: st.best, courseId: plan.steps[0]?.items[0]?.word?.courseId, meta: plan.meta || null });
      invalidateStats(); scheduleAutoBackup();
    }
    document.removeEventListener('keydown', onKey);
    let note = null; try { note = plan.onFinish && total > 0 ? await plan.onFinish({ total, acc, ok: st.ok, wrong: st.bad, timeUp }) : null; } catch (e) { console.error('[onFinish]', e); }
    clear(root); document.body.classList.remove('playing'); const sumEl = summary(total, acc, dur, timeUp); root.append(sumEl);
    if (note) (sumEl.querySelector('h1') || sumEl.firstChild).after(note);
    if (total > 0) { sfx(acc >= 0.6 ? 'done' : 'fail'); checkAchievements(); }
  }

  function summary(total, acc, dur, timeUp) {
    const missed = [...st.missed.keys()].map(D.getWord).filter(Boolean);
    const medal = acc >= 0.9 ? '🏆' : acc >= 0.7 ? '🎉' : acc >= 0.5 ? '👍' : '💪';
    const retry = () => startPlan(Object.assign({}, plan, { steps: plan.steps.map((s) => ({ ...s })) }));
    return h('div.summary', h('div.sum-medal', medal),
      h('h1', total ? (timeUp ? 'Время вышло!' : acc >= 0.9 ? 'Великолепно!' : acc >= 0.7 ? 'Хорошая работа!' : 'Неплохо, продолжайте!') : 'Тренировка завершена'),
      total ? h('div.sum-grid', ring(acc, { size: 110, stroke: 11, color: acc >= 0.7 ? 'var(--good)' : 'var(--warn)', label: Math.round(acc * 100) + '%', sub: 'точность' }),
        h('div.stack.s', h('div.sum-row', icon('circle-check'), h('b', st.ok), ' верно'), h('div.sum-row', icon('circle-x'), h('b', st.bad), ' ошибок'), h('div.sum-row', icon('clock'), fmtDuration(dur)), h('div.sum-row', icon('zap'), h('b', '+' + st.xp), ' очков опыта'), h('div.sum-row', icon('flame'), 'серия ' + st.best))) : null,
      st.speed ? h('div.card.flat', { style: 'text-align:center' }, h('div.stat', h('div.n', st.speed.score), h('div.l', st.speed.record ? '🏆 Новый рекорд!' : 'очков в быстрой игре'))) : null,
      missed.length ? h('div.card.stack.s', { style: 'text-align:left' }, h('h3', 'Над чем поработать'), h('div.list', missed.slice(0, 8).map((w) => h('div.li', h('div.grow', h('span.w1', displayTerm(w)), h('div.w2', (w.translations || []).join(', '))), h('button.btn.ghost.icon.sm', { onclick: () => sayWord(w) }, icon('volume-2')))))) : null,
      h('div.row.wrap', { style: 'justify-content:center;margin-top:18px' },
        missed.length ? h('button.btn.primary.lg', { onclick: () => { const p = singlePlan('typing', missed, { count: missed.length, title: 'Работа над ошибками', dir: S.defaultDir }) || null; if (p) { p.steps = [{ mode: missed.length >= 4 ? 'quiz' : 'typing', items: itemsFrom(missed, S.defaultDir), opts: {} }]; p.requeue = true; startPlan(p); } } }, icon('rotate-ccw'), 'Повторить ошибки') : null,
        h('button.btn.lg', { onclick: retry }, icon('refresh-cw'), 'Ещё раз'),
        h('button.btn.lg', { onclick: () => navigate('/') }, icon('house'), 'Домой')));
  }

  async function exit() {
    if (st.ended) return;
    if (st.done === 0) { destroyed = true; introResolve?.(); cleanups.forEach((f) => f()); stopAll(); document.removeEventListener('keydown', onKey); clearInterval(timerInt); return goBack('/games'); }
    const m = await confirmDialog('Завершить тренировку? Уже данные ответы сохранены.', { title: 'Выйти из тренировки', okText: 'Завершить', cancelText: 'Продолжить' });
    if (m) { st.ended = false; advance?.(); await finish(); }
  }

  main();
  return { el: root, destroy: () => { emit('task', null); destroyed = true; clearInterval(timerInt); document.removeEventListener('keydown', onKey); cleanups.forEach((f) => { try { f(); } catch {} }); stopAll(); document.body.classList.remove('playing'); } };
}
