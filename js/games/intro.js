// Экран «как играть» перед игрой.
import { h, icon } from '../core/dom.js';
import { S, setSetting } from '../core/settings.js';
import { howtoOf } from './howto.js';
import { displayTerm } from '../domain/languages.js';

const SAMPLE = { w: 'der Hund', t: 'собака', wrong: ['кошка', 'дом'], letters: ['H', 'u', 'n', 'd'], syl: ['Hun', 'de'] };

/** Анимированная мини-демонстрация (CSS). При «Анимации: выключены» показывается итоговое состояние. */
export function demoEl(kind, word) {
  const S_ = word ? { ...SAMPLE, w: displayTerm(word), t: (word.translations || [])[0] || SAMPLE.t, letters: [...String(word.term).replace(/^(der|die|das)\s+/i, '')].slice(0, 7), syl: (word.syllables || '').split(/[·\-\s]+/).filter(Boolean).slice(0, 3) } : SAMPLE;
  if (S_.syl.length < 2) S_.syl = SAMPLE.syl;
  const wrap = (cls, ...c) => h('div.demo.d-' + cls, { 'aria-hidden': 'true' }, ...c);
  switch (kind) {
    case 'flip': return wrap('flip', h('div.d-card', h('div.d-face.front', S_.w), h('div.d-face.back', S_.t)), h('div.d-btns', h('i.bad', 'Забыл'), h('i', 'Трудно'), h('i.ok', 'Легко')));
    case 'type': return wrap('type', h('div.d-q', S_.w), h('div.d-input', h('span.d-typed', S_.t)), h('div.d-ok', icon('check'), 'Верно!'));
    case 'tiles': return wrap('tiles', h('div.d-slots', S_.letters.map((c, i) => h('span.d-slot', { style: `--i:${i}` }, h('b', c)))), h('div.d-pool', [...S_.letters].reverse().map((c) => h('span.d-tile', c))));
    case 'order': return wrap('tiles', h('div.d-slots', S_.syl.map((c, i) => h('span.d-slot.wide', { style: `--i:${i}` }, h('b', c)))), h('div.d-pool', [...S_.syl].reverse().map((c) => h('span.d-tile.wide', c))));
    case 'pairs': return wrap('pairs', h('div.d-col', h('span.d-i.a', S_.w), h('span.d-i', 'die Katze'), h('span.d-i', 'das Haus')), h('div.d-col', h('span.d-i', 'дом'), h('span.d-i.b', S_.t), h('span.d-i', 'кошка')));
    case 'grid': return wrap('grid', ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => h('span.d-g' + ([1, 6].includes(i) ? '.pair' : ''), { style: `--i:${i}` }, [1, 6].includes(i) ? (i === 1 ? S_.w : S_.t) : '?')));
    case 'sort': return wrap('sort', h('span.d-chip', S_.w), h('div.d-bins', h('span.d-bin.on', '🐶 Животные'), h('span.d-bin', '🍎 Еда')));
    case 'speak': return wrap('speak', h('div.d-q', S_.w), h('div.d-mic', icon('mic')), h('div.d-wave', ...[0, 1, 2, 3, 4].map((i) => h('i', { style: `--i:${i}` }))), h('div.d-ok', icon('check'), 'Принято'));
    case 'listen': return wrap('listen', h('div.d-spk', icon('volume-2')), h('div.d-opts', h('span.d-o', 'дом'), h('span.d-o.on', S_.t), h('span.d-o', S_.wrong[0])));
    case 'speed': return wrap('speed', h('div.d-timebar', h('i')), h('div.d-q', S_.w), h('div.d-opts', h('span.d-o', S_.wrong[0]), h('span.d-o.on', S_.t)), h('div.d-combo', '🔥 ×5'));
    case 'odd': return wrap('odd', h('div.d-opts', h('span.d-o', 'Apfel'), h('span.d-o', 'Brot'), h('span.d-o.on', 'Hund'), h('span.d-o', 'Käse')));
    case 'reveal': return wrap('reveal', h('div.d-hint', 'Это животное. Оно лает.'), h('div.d-hint.h2', 'H _ _ _'), h('div.d-ok', icon('check'), S_.w));
    default: return wrap('choice', h('div.d-q', S_.w), h('div.d-opts', h('span.d-o', S_.wrong[0]), h('span.d-o.on', S_.t), h('span.d-o', S_.wrong[1])));
  }
}

export function shouldShowIntro(modeId) {
  const m = S.gameIntro || 'always'; if (m === 'never') return false;
  const seen = (S.introSeen || {})[modeId];
  if (seen === 'hide') return false;
  if (m === 'new') return !(typeof seen === 'number' && seen >= 2);
  return true;
}
export function markIntro(modeId, hide) { const cur = { ...(S.introSeen || {}) }; cur[modeId] = hide ? 'hide' : (typeof cur[modeId] === 'number' ? cur[modeId] + 1 : 1); setSetting('introSeen', cur); }

/** Полный экран вступления. onStart() вызывается по кнопке «Начать»; onExit — «Назад». */
export function introEl(game, plan, { onStart, onExit }) {
  const info = howtoOf(game.id); const first = plan.steps?.[0]?.items?.[0]?.word; const n = plan.steps.reduce((a, s) => a + s.items.length, 0);
  let hide = false;
  const start = () => { markIntro(game.id, hide); onStart(); };
  const el = h('div.intro', { role: 'dialog', 'aria-label': 'Как играть: ' + game.name },
    h('div.intro-hero', h('div.intro-ic', icon(game.icon || 'gamepad-2')), h('div', h('h1', game.name), h('div.muted', game.desc)), h('div.intro-n', n + ' ' + (game.kind === 'board' ? 'слов в раунде' : n === 1 ? 'задание' : 'заданий'))),
    demoEl(info.demo, first),
    h('div.intro-grid',
      h('div.intro-item', icon('target'), h('div', h('b', 'Цель'), h('p', info.goal))),
      h('div.intro-item', icon('hand'), h('div', h('b', 'Управление'), h('p', info.controls))),
      h('div.intro-item', icon('zap'), h('div', h('b', 'Очки'), h('p', info.scoring))),
      h('div.intro-item', icon('flag'), h('div', h('b', 'Конец игры'), h('p', info.finish)))),
    h('div.intro-foot', h('label.row.small', { style: 'cursor:pointer' }, h('input', { type: 'checkbox', onchange: (e) => { hide = e.target.checked; } }), 'Больше не показывать для этой игры'),
      h('div.row', h('button.btn.ghost', { type: 'button', onclick: onExit }, 'Назад'), h('button.btn.primary.lg', { type: 'button', onclick: start }, icon('play'), 'Начать'))));
  return { el, start };
}
