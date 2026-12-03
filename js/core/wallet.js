// Кошелёк кристаллов и коллекций. Хранится в настройках (попадает в резервные копии). Ничего не отнимается.
import { S, setSetting } from './settings.js';
import { levelUpGems, openChest, CHEST_PRICE, CARD_STYLES, COLLECTIBLES } from '../domain/rewards.js';
import { toast } from '../ui/ui.js';
import { emit } from './events.js';

const W = () => ({ gems: 0, claimed: {}, collectibles: [], styles: ['plain'], lastLevel: 0, ...(S.wallet || {}) });
const save = (w) => { setSetting('wallet', w); emit('wallet'); };
export const wallet = () => W();
export const gems = () => W().gems;

export function addGems(n, why) { const w = W(); w.gems += n; save(w); if (why) toast(`+${n} 💎 ${why}`, { type: 'good' }); }
export const isClaimed = (key) => !!W().claimed[key];
export function claimQuest(q) { const w = W(); if (w.claimed[q.key]) return false; w.claimed[q.key] = Date.now(); w.gems += q.gems;
  // не копим историю бесконечно
  const keys = Object.keys(w.claimed).sort(); if (keys.length > 120) keys.slice(0, keys.length - 120).forEach((k) => delete w.claimed[k]); save(w); return true; }

/** Вызывать после сессии: начисляет кристаллы за каждый новый достигнутый уровень (один раз) */
export function syncLevel(level) {
  const w = W(); if (!w.lastLevel) { w.lastLevel = level; save(w); return; }
  if (level <= w.lastLevel) return; let total = 0; for (let l = w.lastLevel + 1; l <= level; l++) total += levelUpGems(l);
  w.lastLevel = level; w.gems += total; save(w); toast(`🎉 Новый уровень ${level}! +${total} 💎`, { type: 'good' });
}
export function buyChest() {
  const w = W(); if (w.gems < CHEST_PRICE) return { error: 'Не хватает кристаллов' };
  const c = openChest(w.collectibles); if (!c) return { error: 'Коллекция уже собрана!' };
  w.gems -= CHEST_PRICE; w.collectibles = [...w.collectibles, c.id]; save(w); return { item: c };
}
export function buyStyle(key) {
  const st = CARD_STYLES.find((x) => x.key === key); const w = W(); if (!st) return { error: 'Нет такого оформления' };
  if (w.styles.includes(key)) return { ok: true };
  if (w.gems < st.price) return { error: 'Не хватает кристаллов' };
  w.gems -= st.price; w.styles = [...w.styles, key]; save(w); return { ok: true };
}
export function useStyle(key) { if (!W().styles.includes(key)) return false; setSetting('cardStyle', key); document.documentElement.dataset.cardstyle = key; return true; }
export const collectionCount = () => [W().collectibles.length, COLLECTIBLES.length];
