// Награды и «Мой мир». Принципы: награда за действие и усвоение (а не только за «заход»); пропуск дня ничего не отнимает;
// всё, что получено, остаётся навсегда. Чистые функции — без обращения к браузеру.
const DAY = 86400000;

/** «Мягкая серия»: допускается пропуск одного дня подряд (гибкость), серия не «сгорает», а лишь не растёт.
 *  days — множество ключей активных дней 'YYYY-MM-DD'. Возвращает {streak, activeDays30, activeDays7, best} */
export function forgivingStreak(days, now = Date.now(), dayKey = (t) => new Date(t).toISOString().slice(0, 10), grace = 1) {
  const has = (t) => days.has(dayKey(t));
  const startOfToday = new Date(dayKey(now) + 'T12:00:00Z').getTime();
  let cursor = has(startOfToday) ? startOfToday : startOfToday - DAY; let streak = 0, gaps = 0;
  for (let i = 0; i < 400; i++) {
    if (has(cursor)) { streak++; gaps = 0; cursor -= DAY; }
    else { gaps++; if (gaps > grace) break; cursor -= DAY; }
  }
  const count = (n) => { let c = 0; for (let i = 0; i < n; i++) if (has(startOfToday - i * DAY)) c++; return c; };
  const sorted = [...days].sort(); let best = 0, run = 0, prev = null;
  for (const k of sorted) { const t = new Date(k + 'T12:00:00Z').getTime(); run = prev !== null && (t - prev) / DAY <= grace + 1 ? run + 1 : 1; prev = t; best = Math.max(best, run); }
  return { streak, best, activeDays7: count(7), activeDays30: count(30) };
}

// ---------- Ежедневные задания ----------
const QUESTS = [
  { id: 'answers', title: (n) => `Ответьте на ${n} вопросов`, tiers: [15, 25, 40], stat: 'answers', gems: 3 },
  { id: 'correct', title: (n) => `Дайте ${n} верных ответов`, tiers: [10, 18, 30], stat: 'correct', gems: 3 },
  { id: 'new', title: (n) => `Познакомьтесь с ${n} новыми словами`, tiers: [3, 5, 8], stat: 'newWords', gems: 4 },
  { id: 'modes', title: (n) => `Попробуйте ${n} разных игры`, tiers: [2, 3, 4], stat: 'modes', gems: 3 },
  { id: 'skills', title: (n) => `Потренируйте ${n} разных навыка`, tiers: [2, 3, 4], stat: 'skills', gems: 4 },
  { id: 'session', title: (n) => `Завершите ${n} тренировки`, tiers: [1, 2, 3], stat: 'sessions', gems: 2 },
  { id: 'accuracy', title: () => 'Завершите тренировку с точностью 85%+', tiers: [1], stat: 'goodSession', gems: 5 },
  { id: 'type', title: (n) => `Напишите ${n} слов вручную`, tiers: [5, 8, 12], stat: 'typed', gems: 4 },
];
function seeded(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; }; }

/** 3 задания на день: одинаковы весь день, меняются завтра. level — уровень игрока (сложнее порог при высоком уровне) */
export function questsFor(dateKey, level = 1) {
  const r = seeded('q:' + dateKey); const pool = [...QUESTS]; const out = [];
  while (out.length < 3 && pool.length) { const q = pool.splice(Math.floor(r() * pool.length), 1)[0]; const ti = Math.min(q.tiers.length - 1, level >= 10 ? 2 : level >= 4 ? 1 : 0); const target = q.tiers[ti]; out.push({ key: dateKey + ':' + q.id, id: q.id, title: q.title(target), target, stat: q.stat, gems: q.gems + ti }); }
  return out;
}
/** stats: {answers, correct, newWords, modes, skills, sessions, goodSession, typed} */
export const questProgress = (q, stats) => Math.min(q.target, stats[q.stat] || 0);

export function todayStats({ reviews, sessions, progress, now = Date.now(), dayStart, skillOfMode }) {
  const start = dayStart ?? new Date(new Date(now).setHours(0, 0, 0, 0)).getTime();
  const rs = reviews.filter((r) => r.ts >= start); const ss = sessions.filter((s) => (s.end || s.start) >= start);
  const modes = new Set(rs.map((r) => r.mode)); const skills = new Set(rs.map((r) => skillOfMode?.(r.mode)).filter(Boolean));
  let newWords = 0; const seen = new Set();
  for (const p of progress.values ? progress.values() : progress) { if (p.firstSeen >= start && !seen.has(p.wordId)) { seen.add(p.wordId); newWords++; } }
  return { answers: rs.length, correct: rs.filter((r) => r.correct).length, newWords, modes: modes.size, skills: skills.size, sessions: ss.length, goodSession: ss.some((s) => s.total >= 5 && s.correct / s.total >= 0.85) ? 1 : 0, typed: rs.filter((r) => ['typing', 'letters', 'missing', 'reveal'].includes(r.mode) && r.correct).length };
}

// ---------- Мир: локации и предметы ----------
export const LOCATIONS = [
  { key: 'meadow', name: 'Луг', emoji: '🌾', level: 1, sky: ['#bde7ff', '#e9f8d8'], ground: '#8fd16a' },
  { key: 'village', name: 'Деревня', emoji: '🏡', level: 4, sky: ['#ffd9a8', '#fff2d6'], ground: '#9ad173' },
  { key: 'harbor', name: 'Гавань', emoji: '⚓', level: 8, sky: ['#9fd8ff', '#d6f1ff'], ground: '#e9d49a' },
  { key: 'forest', name: 'Волшебный лес', emoji: '🌲', level: 12, sky: ['#b7a6ff', '#e4dcff'], ground: '#5fb57f' },
  { key: 'city', name: 'Город огней', emoji: '🌆', level: 17, sky: ['#ff9fb2', '#ffe1c6'], ground: '#a7b0c8' },
  { key: 'space', name: 'Космос', emoji: '🚀', level: 22, sky: ['#1b1646', '#3a2f7a'], ground: '#6e6bb0' },
];
export const locationFor = (level) => [...LOCATIONS].reverse().find((l) => level >= l.level) || LOCATIONS[0];

/** Предметы острова: открываются по числу усвоенных слов — мир растёт вместе со знаниями */
export const WORLD_ITEMS = [
  { id: 'sprout', emoji: '🌱', name: 'Росток', need: 1, x: 12, y: 78 },
  { id: 'tree1', emoji: '🌳', name: 'Дерево', need: 5, x: 24, y: 70 },
  { id: 'flower', emoji: '🌷', name: 'Цветы', need: 10, x: 40, y: 82 },
  { id: 'house', emoji: '🏠', name: 'Домик', need: 20, x: 56, y: 64 },
  { id: 'well', emoji: '⛲', name: 'Фонтан', need: 35, x: 70, y: 80 },
  { id: 'tree2', emoji: '🌲', name: 'Ель', need: 50, x: 84, y: 68 },
  { id: 'windmill', emoji: '🌬️', name: 'Мельница', need: 75, x: 30, y: 52 },
  { id: 'bridge', emoji: '🌉', name: 'Мост', need: 100, x: 48, y: 78 },
  { id: 'lighthouse', emoji: '🗼', name: 'Маяк', need: 150, x: 90, y: 52 },
  { id: 'castle', emoji: '🏰', name: 'Замок', need: 220, x: 62, y: 44 },
  { id: 'balloon', emoji: '🎈', name: 'Воздушный шар', need: 300, x: 18, y: 30 },
  { id: 'rainbow', emoji: '🌈', name: 'Радуга', need: 400, x: 50, y: 22 },
];
export const worldUnlocked = (learned) => WORLD_ITEMS.filter((i) => learned >= i.need);
export const nextWorldItem = (learned) => WORLD_ITEMS.find((i) => learned < i.need) || null;

// ---------- Коллекции ----------
export const COLLECTIBLES = [
  ...['🦊', '🐼', '🦉', '🐙', '🦋', '🐢', '🦄', '🐉'].map((e, i) => ({ id: 'c' + i, emoji: e, rarity: i < 4 ? 'common' : i < 7 ? 'rare' : 'epic', name: ['Лис', 'Панда', 'Сова', 'Осьминог', 'Бабочка', 'Черепаха', 'Единорог', 'Дракон'][i] })),
];
export const RARITY_W = { common: 70, rare: 25, epic: 5 };
export const RARITY_NAME = { common: 'Обычный', rare: 'Редкий', epic: 'Эпический' };
export const CHEST_PRICE = 8;
/** Сундук: случайный ещё не собранный предмет (если всё собрано — null, кристаллы не списываются) */
export function openChest(owned, rnd = Math.random) {
  const left = COLLECTIBLES.filter((c) => !owned.includes(c.id)); if (!left.length) return null;
  const total = left.reduce((s, c) => s + RARITY_W[c.rarity], 0); let x = rnd() * total;
  for (const c of left) { x -= RARITY_W[c.rarity]; if (x <= 0) return c; } return left.at(-1);
}

// ---------- Оформление карточек ----------
export const CARD_STYLES = [
  { key: 'plain', name: 'Классика', price: 0, hint: 'Чистые светлые карточки' },
  { key: 'paper', name: 'Бумага', price: 10, hint: 'Тёплая бумага и рукописный акцент' },
  { key: 'glass', name: 'Стекло', price: 14, hint: 'Прозрачные размытые карточки' },
  { key: 'neon', name: 'Неон', price: 20, hint: 'Яркая рамка и свечение' },
  { key: 'candy', name: 'Конфетти', price: 24, hint: 'Сочные градиенты' },
];

/** Награда за повышение уровня */
export const levelUpGems = (level) => 5 + Math.min(10, Math.floor(level / 3));
