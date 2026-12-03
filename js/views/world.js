// «Мой мир»: задания дня, растущий остров, локации, коллекция и оформление карточек. Награды ничего не отнимают.
import { h, icon, clear } from '../core/dom.js';
import * as D from '../db/data.js';
import { S, setSetting } from '../core/settings.js';
import { getSummary } from '../games/meta.js';
import { pageHead } from './common.js';
import { toast } from '../ui/ui.js';
import { levelOf } from '../games/launch.js';
import { skillOfMode } from '../domain/skills.js';
import { dayKey } from '../core/util.js';
import { LOCATIONS, locationFor, WORLD_ITEMS, worldUnlocked, nextWorldItem, questsFor, questProgress, todayStats, COLLECTIBLES, RARITY_NAME, CHEST_PRICE, CARD_STYLES } from '../domain/rewards.js';
import { wallet, claimQuest, isClaimed, buyChest, buyStyle, useStyle, syncLevel } from '../core/wallet.js';
import { confetti } from '../ui/fx.js';

const gemPill = () => h('span.gem-pill', '💎 ', h('b', wallet().gems));

function scene(loc, learned, animateFrom) {
  const un = new Set(worldUnlocked(learned).map((i) => i.id));
  const items = WORLD_ITEMS.map((it, k) => { const on_ = un.has(it.id); return h('span.w-item' + (on_ ? '' : '.locked') + (on_ && k >= animateFrom ? '.fresh' : ''), { style: `left:${it.x}%;top:${it.y}%`, title: on_ ? it.name : `${it.name} — откроется при ${it.need} усвоенных словах` }, it.emoji); });
  return h('div.w-scene', { style: `--sky1:${loc.sky[0]};--sky2:${loc.sky[1]};--ground:${loc.ground}` }, h('div.w-sun', loc.key === 'space' ? '🪐' : '☀️'), h('div.w-ground'), ...items, h('div.w-name', loc.emoji + ' ' + loc.name));
}

export async function worldView() {
  const root = h('div.stack.l'); const sum = await getSummary(); const level = sum.level; syncLevel(level);
  const words = D.words(); const learned = words.filter((w) => levelOf(w) >= 2).length;
  const body = h('div.stack.l');
  const draw = async () => {
    clear(body);
    const loc = locationFor(level); const next = nextWorldItem(learned); const seen = S.worldSeen || 0; const unlockedN = worldUnlocked(learned).length;
    if (seen !== unlockedN) setTimeout(() => setSetting('worldSeen', unlockedN), 1500);
    const keyToday = dayKey(Date.now()); const quests = questsFor(keyToday, level);
    const st = todayStats({ reviews: sum.reviews || [], sessions: sum.sessions || [], progress: D.state.progress, skillOfMode });
    const w = wallet();
    body.append(
      h('div.card.stack.s.w-card', scene(loc, learned, seen),
        h('div.row.wrap.between', h('div.small', h('b', `Усвоено слов: ${learned}`), next ? ` · следующее: ${next.emoji} ${next.name} — ещё ${next.need - learned}` : ' · весь остров открыт 🎉'), h('div.tiny.muted', 'Слово считается усвоенным с уровня «Знакомое». Мир только растёт — ничего не исчезает.'))),
      h('div.grid.c2', { style: 'align-items:start' },
        h('div.card.stack.s', h('div.row.between', h('h3', 'Задания на сегодня'), h('span.tiny.muted', 'обновятся завтра')),
          ...quests.map((q) => { const p = questProgress(q, st); const done = p >= q.target; const got = isClaimed(q.key);
            return h('div.quest' + (got ? '.got' : ''), h('div.grow', h('b', q.title), h('div.lesson-bar', h('i', { style: `width:${(p / q.target) * 100}%` })), h('div.tiny.muted', `${p} из ${q.target}`)),
              got ? h('span.chip.good', icon('check'), 'получено') : h('button.btn.sm' + (done ? '.primary' : ''), { type: 'button', disabled: !done, onclick: () => { if (claimQuest(q)) { try { confetti(40); } catch {} toast(`+${q.gems} 💎`, { type: 'good' }); draw(); } } }, `${q.gems} 💎`)); }),
          h('div.tiny.muted', 'Задания — приятный бонус, а не обязанность. Пропущенное просто не засчитывается — штрафов нет.')),
        h('div.card.stack.s', h('h3', 'Регулярность'),
          h('div.row.wrap', { style: 'gap:18px' }, h('div.stat', h('div.n', sum.streak), h('div.l', 'дней в серии')), h('div.stat', h('div.n', sum.activeDays30), h('div.l', 'активных дней за 30')), h('div.stat', h('div.n', sum.bestStreak), h('div.l', 'лучшая серия'))),
          h('div.small.muted', 'Один пропущенный день серию не прерывает. А если пауза была дольше — просто возвращайтесь: всё, что вы выучили и получили, сохраняется.'))),
      h('div.card.stack.s', h('h3', 'Локации'), h('div.row.wrap', { style: 'gap:8px' }, LOCATIONS.map((l) => h('div.loc-chip' + (level >= l.level ? '.on' : ''), { title: level >= l.level ? l.name : `Откроется на уровне ${l.level}` }, l.emoji, ' ', l.name, level >= l.level ? null : h('span.tiny.muted', ` · ур. ${l.level}`)))), h('div.tiny.muted', `Ваш уровень: ${level}. Локация меняется сама, когда вы растёте.`)),
      h('div.card.stack.s', h('div.row.between.wrap', h('h3', `Коллекция ${w.collectibles.length}/${COLLECTIBLES.length}`), h('div.row', gemPill(), h('button.btn.sm.primary', { type: 'button', disabled: w.gems < CHEST_PRICE || w.collectibles.length >= COLLECTIBLES.length, onclick: () => { const r = buyChest(); if (r.error) return toast(r.error, { type: 'bad' }); try { confetti(50); } catch {} toast(`Новый друг: ${r.item.emoji} ${r.item.name} (${RARITY_NAME[r.item.rarity].toLowerCase()})`, { type: 'good' }); draw(); } }, icon('gift'), `Сундук — ${CHEST_PRICE} 💎`))),
        h('div.collect', COLLECTIBLES.map((c) => { const own = w.collectibles.includes(c.id); return h('div.col-item.' + c.rarity + (own ? '.own' : ''), { title: own ? `${c.name} — ${RARITY_NAME[c.rarity]}` : 'Ещё не найден' }, h('span.col-e', own ? c.emoji : '❔'), h('span.tiny', own ? c.name : '???')); })),
        h('div.tiny.muted', 'Кристаллы: за задания дня и новые уровни. Повторов в сундуках не бывает.')),
      h('div.card.stack.s', h('div.row.between.wrap', h('h3', 'Оформление карточек'), gemPill()),
        h('div.styles', CARD_STYLES.map((cs) => { const own = w.styles.includes(cs.key); const on_ = (S.cardStyle || 'plain') === cs.key;
          return h('div.style-tile' + (on_ ? '.on' : ''), h('div.style-prev', { 'data-cs': cs.key }, h('b', 'der Hund'), h('span', 'собака')), h('b.small', cs.name), h('div.tiny.muted', cs.hint),
            h('button.btn.sm' + (on_ ? '' : own ? '.primary' : ''), { type: 'button', disabled: on_, onclick: () => { if (!own) { const r = buyStyle(cs.key); if (r.error) return toast(r.error, { type: 'bad' }); } useStyle(cs.key); toast('Оформление применено', { type: 'good' }); draw(); } }, on_ ? 'Выбрано' : own ? 'Применить' : `${cs.price} 💎`)); }))));
  };
  root.append(pageHead('Мой мир', { sub: 'Остров растёт вместе с вашими знаниями', actions: [gemPill()] }), body);
  await draw(); return root;
}
