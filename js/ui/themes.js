// Визуальные темы курсов: палитра + процедурная иллюстрация (SVG). Всё рисуется кодом, файлов не нужно.
import { mulberry32, hashStr } from '../core/util.js';

export const THEMES = {
  aurora:    { name: 'Аврора',    emoji: '🌌', c: ['#4153e8', '#2fc4a8', '#e86aa4'], dark: '#1b1f5e', scene: 'hills' },
  forest:    { name: 'Лес',       emoji: '🌲', c: ['#2f8a4a', '#b6e08a', '#12402a'], dark: '#0f3a24', scene: 'forest' },
  ocean:     { name: 'Море',      emoji: '🌊', c: ['#0f8fbf', '#9fe3f0', '#0a3a66'], dark: '#0a3355', scene: 'ocean' },
  sunset:    { name: 'Закат',     emoji: '🌇', c: ['#e8574a', '#ffc16b', '#5e2a66'], dark: '#4a2057', scene: 'hills' },
  night:     { name: 'Звёзды',    emoji: '✨', c: ['#5b6cf5', '#9aa8ff', '#10163a'], dark: '#0e1330', scene: 'night' },
  sakura:    { name: 'Сакура',    emoji: '🌸', c: ['#d6407f', '#ffd0e2', '#5e2447'], dark: '#4c1d3a', scene: 'sakura' },
  desert:    { name: 'Пустыня',   emoji: '🏜️', c: ['#d98a1e', '#ffe0a0', '#7a3f12'], dark: '#6a3510', scene: 'desert' },
  mountain:  { name: 'Горы',      emoji: '🏔️', c: ['#5f7aa6', '#d6e3fa', '#26304d'], dark: '#202945', scene: 'mountain' },
  city:      { name: 'Город',     emoji: '🏙️', c: ['#7a5cff', '#ffd36b', '#1d1b4a'], dark: '#171540', scene: 'city' },
  parchment: { name: 'История',   emoji: '📜', c: ['#a86f32', '#f3e2b8', '#4a3118'], dark: '#3d2812', scene: 'ruins' },
};
export const THEME_KEYS = Object.keys(THEMES);
// Если у курса (из версии 1) мир не выбран — подбираем по языку, чтобы курсы выглядели по-разному
const BY_LANG = { de: 'city', la: 'parchment', en: 'ocean', uk: 'sunset', ru: 'sakura' };
export const themeKeyOf = (course) => {
  if (THEMES[course?.theme]) return course.theme;
  if (BY_LANG[course?.learnLang]) return BY_LANG[course.learnLang];
  return THEME_KEYS[hashStr(course?.id || 'x') % THEME_KEYS.length];
};
export const themeOf = (course) => THEMES[themeKeyOf(course)];

function hills(g, c, rnd, layers = 3, base = 0.55) {
  let s = '';
  for (let i = 0; i < layers; i++) {
    const y = 100 + i * 22 + rnd() * 6; const amp = 14 + rnd() * 12; const ph = rnd() * 6;
    let d = `M0 ${y}`; for (let x = 0; x <= 400; x += 20) d += ` L${x} ${(y + Math.sin(x / 55 + ph) * amp).toFixed(1)}`;
    s += `<path d="${d} L400 170 L0 170Z" fill="${c}" opacity="${(0.28 + i * 0.22).toFixed(2)}"/>`;
  }
  return s;
}
const circle = (x, y, r, f, o = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" opacity="${o}"/>`;
function pines(c, rnd, n = 9) { let s = ''; for (let i = 0; i < n; i++) { const x = 15 + i * (370 / n) + rnd() * 18; const h = 38 + rnd() * 30; const y = 168; s += `<path d="M${x} ${y - h} L${x - h * .32} ${y} L${x + h * .32} ${y}Z" fill="${c}" opacity="${(.55 + rnd() * .4).toFixed(2)}"/>`; } return s; }

export function sceneSvg(key, { w = 400, h: hh = 170 } = {}) {
  const t = THEMES[key] || THEMES.aurora; const [c1, c2, c3] = t.c; const rnd = mulberry32(hashStr(key));
  let body = '';
  switch (t.scene) {
    case 'forest': body = circle(310, 46, 20, '#fff6c8', .9) + hills('', c3, rnd, 2) + pines(c3, rnd, 11) + pines(c1, rnd, 8); break;
    case 'ocean': { body = circle(90, 48, 22, '#fff4c2', .9); for (let i = 0; i < 4; i++) { const y = 96 + i * 18; let d = `M0 ${y}`; for (let x = 0; x <= 400; x += 10) d += ` L${x} ${(y + Math.sin(x / 28 + i * 1.7) * 6).toFixed(1)}`; body += `<path d="${d} L400 170 L0 170Z" fill="${i % 2 ? c1 : c3}" opacity="${(.3 + i * .18).toFixed(2)}"/>`; } break; }
    case 'night': { for (let i = 0; i < 38; i++) body += circle((rnd() * 400).toFixed(0), (rnd() * 120).toFixed(0), (0.5 + rnd() * 1.4).toFixed(1), '#fff', (.4 + rnd() * .6).toFixed(2)); body += circle(320, 44, 18, '#fff7d6', .95) + circle(327, 40, 16, c3, .9) + hills('', c1, rnd, 2); break; }
    case 'sakura': { body = hills('', c3, rnd, 2); for (let i = 0; i < 26; i++) body += `<ellipse cx="${(rnd() * 400).toFixed(0)}" cy="${(rnd() * 150).toFixed(0)}" rx="${(3 + rnd() * 3).toFixed(1)}" ry="${(2 + rnd() * 2).toFixed(1)}" fill="#fff" opacity="${(.35 + rnd() * .5).toFixed(2)}" transform="rotate(${(rnd() * 180).toFixed(0)} 200 80)"/>`; break; }
    case 'desert': { body = circle(300, 56, 26, '#fff0b8', .95); for (let i = 0; i < 3; i++) { const y = 104 + i * 20; body += `<path d="M0 ${y} Q100 ${y - 30 + i * 6} 200 ${y} T400 ${y - 6} L400 170 L0 170Z" fill="${i % 2 ? c1 : c3}" opacity="${(.3 + i * .22).toFixed(2)}"/>`; } break; }
    case 'mountain': { for (let i = 0; i < 4; i++) { const x = 30 + i * 105 + rnd() * 30; const hgt = 70 + rnd() * 40; body += `<path d="M${x - 90} 170 L${x} ${170 - hgt} L${x + 90} 170Z" fill="${i % 2 ? c1 : c3}" opacity="${(.45 + i * .12).toFixed(2)}"/><path d="M${x - 16} ${170 - hgt + 26} L${x} ${170 - hgt} L${x + 16} ${170 - hgt + 26} L${x + 6} ${170 - hgt + 20} L${x} ${170 - hgt + 30} L${x - 8} ${170 - hgt + 20}Z" fill="#fff" opacity=".85"/>`; } break; }
    case 'city': { body = circle(320, 40, 16, c2, .9); for (let i = 0; i < 16; i++) { const x = i * 26 + rnd() * 6; const hgt = 40 + rnd() * 80; body += `<rect x="${x}" y="${170 - hgt}" width="${20 + rnd() * 6}" height="${hgt}" fill="${c3}" opacity="${(.5 + rnd() * .4).toFixed(2)}"/>`; for (let k = 0; k < 6; k++) if (rnd() > .55) body += `<rect x="${x + 4 + (k % 2) * 8}" y="${170 - hgt + 6 + Math.floor(k / 2) * 14}" width="4" height="6" fill="${c2}" opacity=".9"/>`; } break; }
    case 'ruins': { body = hills('', c3, rnd, 2); for (let i = 0; i < 5; i++) { const x = 40 + i * 70; const hgt = 50 + rnd() * 30; body += `<rect x="${x}" y="${170 - hgt}" width="14" height="${hgt}" fill="${c3}" opacity=".6"/><rect x="${x - 4}" y="${170 - hgt - 6}" width="22" height="6" fill="${c3}" opacity=".7"/>`; } break; }
    default: body = circle(80, 50, 24, c2, .55) + circle(330, 70, 40, c3, .25) + hills('', c3, rnd, 3);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 170" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="400" height="170" fill="url(#g)"/>${body}</svg>`;
}
const cache = new Map();
export function sceneUrl(key) { if (!cache.has(key)) cache.set(key, `url("data:image/svg+xml,${encodeURIComponent(sceneSvg(key))}")`); return cache.get(key); }
/** inline-стиль: переменные темы + иллюстрация (для элементов с классом .themed) */
export function themeStyle(course) { const key = themeKeyOf(course); const t = THEMES[key]; return `--t1:${t.c[0]};--t2:${t.c[1]};--t3:${t.c[2]};--tdark:${t.dark};--scene:${sceneUrl(key)}`; }
export function themeStyleKey(key) { return themeStyle({ theme: key }); }
