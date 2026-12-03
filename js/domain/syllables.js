// Разделение слов на слоги: правила для языков + (в браузере) паттерны переносов для немецкого и английского.
// Формат хранения: части через «-», например "Scho-ko-la-de". Пробелы внутри многословных терминов сохраняются.
const V = {
  generic: 'aeiouyáàâäãåæéèêëíìîïóòôöõøœúùûüýÿāēīōūăĕĭŏŭ',
  de: 'aeiouyäöü',
  en: 'aeiouy',
  ru: 'аеёиоуыэюя',
  uk: 'аеєиіїоуюя',
  la: 'aeiouyāēīōūăĕĭŏŭ',
};
const RULES = {
  de: { vowels: V.de, diph: ['ei', 'ai', 'eu', 'äu', 'au', 'ie', 'ee', 'aa', 'oo', 'ey', 'ay'], digraphs: ['sch', 'ch', 'ph', 'th', 'ck', 'qu', 'ß', 'tz', 'pf'], onsets: ['bl', 'br', 'dr', 'fl', 'fr', 'gl', 'gr', 'kl', 'kn', 'kr', 'pl', 'pr', 'tr', 'schl', 'schr', 'schw', 'schm', 'schn', 'str', 'spr', 'zw', 'st', 'sp', 'sch'], mode: 'germanic' },
  en: { vowels: V.en, diph: [], group: true, digraphs: ['th', 'sh', 'ch', 'ph', 'wh', 'ck', 'ng', 'qu', 'gh'], onsets: ['bl', 'br', 'cl', 'cr', 'dr', 'fl', 'fr', 'gl', 'gr', 'pl', 'pr', 'sc', 'sk', 'sl', 'sm', 'sn', 'sp', 'st', 'sw', 'tr', 'tw', 'str', 'spr', 'spl', 'scr'], mode: 'germanic', silentE: true },
  ru: { vowels: V.ru, diph: [], mode: 'slavic', sonor: 'йрлмнв', soft: 'ьъ' },
  uk: { vowels: V.uk, diph: [], mode: 'slavic', sonor: 'йрлмнв', soft: "ьʼ'" },
  la: { vowels: V.la, diph: ['ae', 'au', 'oe'], digraphs: ['ch', 'ph', 'th', 'rh', 'qu'], mute: 'pbtdcgf', liquid: 'lr', mode: 'latin' },
  generic: { vowels: V.generic, diph: [], group: true, digraphs: ['ch', 'sh', 'th', 'ph', 'qu'], onsets: ['bl', 'br', 'cl', 'cr', 'dr', 'fl', 'fr', 'gl', 'gr', 'pl', 'pr', 'tr'], mode: 'germanic' },
};
const ruleFor = (lang) => RULES[lang] || RULES.generic;

function tokenize(word, cfg) {
  const lw = word.toLowerCase();
  const toks = []; let i = 0;
  while (i < word.length) {
    const ch = lw[i];
    if (cfg.vowels.includes(ch) && !(ch === 'u' && lw[i - 1] === 'q')) {
      let len = 1;
      if (cfg.diph.includes(lw.slice(i, i + 2))) len = 2;
      else if (cfg.group) { while (i + len < word.length && cfg.vowels.includes(lw[i + len])) len++; }
      toks.push({ v: true, s: word.slice(i, i + len) }); i += len;
    } else {
      let j = i; while (j < word.length && (!cfg.vowels.includes(lw[j]) || (lw[j] === 'u' && lw[j - 1] === 'q'))) j++;
      toks.push({ v: false, s: word.slice(i, j) }); i = j;
    }
  }
  return toks;
}
function consUnits(c, cfg) { // разбивает кластер на «неделимые» единицы
  const lc = c.toLowerCase(); const units = []; let i = 0;
  const dg = [...(cfg.digraphs || [])].sort((a, b) => b.length - a.length);
  while (i < c.length) {
    let hit = null;
    for (const d of dg) if (lc.startsWith(d, i)) { hit = d; break; }
    if (cfg.mode === 'slavic' && cfg.soft.includes(lc[i + 1] || '#') ) { units.push(c.slice(i, i + 2)); i += 2; continue; }
    const n = hit ? hit.length : 1; units.push(c.slice(i, i + n)); i += n;
  }
  return units;
}
function splitIndex(units, cfg, ctx) { // сколько единиц остаётся в левом слоге
  const n = units.length; const lu = units.map((u) => u.toLowerCase());
  if (n === 0) return 0;
  if (cfg.mode === 'slavic') {
    if (n === 1) return lu[0] === 'й' ? 1 : lu[0].endsWith('ъ') ? 1 : 0;
    if (lu[n - 1].endsWith('ъ')) return n; // объ-яв-ле-ни-е
    if (cfg.sonor.includes(lu[0][0])) return 1;
    return n >= 3 ? 1 : 0;
  }
  if (cfg.mode === 'latin') {
    if (n === 1) return 0;
    if (n === 2) return (cfg.mute.includes(lu[0]) && cfg.liquid.includes(lu[1])) ? 0 : 1;
    const a = lu[n - 2], b = lu[n - 1];
    if ((cfg.mute.includes(a) && cfg.liquid.includes(b)) || a === 's') return n - 2;
    return 2;
  }
  // germanic: German/English/generic
  if (n === 1) return ctx.shortVowelDouble ? 1 : 0;
  // сохраняем допустимые начала слога (str, pl, tr …)
  for (const take of [3, 2]) {
    if (n >= take) { const tail = lu.slice(n - take).join(''); if ((cfg.onsets || []).includes(tail)) return n - take; }
  }
  // двойные согласные делим: Mut-ter
  return n - 1;
}
function rulesSyllables(word, lang) {
  const cfg = ruleFor(lang);
  // английские окончания «согласная + le»: ta-ble, lit-tle
  if (cfg.silentE) {
    const m = /^(.*[aeiouy][a-z]*?)((?:[^aeiouy\W])\2?)le$/i.exec(word);
    const m2 = /^(.+?[aeiouy])([^aeiouy]+)le$/i.exec(word);
    if (m2 && /[aeiouy]/i.test(m2[1])) {
      const cons = m2[2];
      if (cons.length >= 2 && cons[0].toLowerCase() === cons[1].toLowerCase()) {
        return [...rulesSyllables(m2[1] + cons[0], lang), cons.slice(1) + 'le'];
      }
      if (cons.length === 1) return [...rulesSyllables(m2[1], lang), cons + 'le'];
    }
  }
  const toks = tokenize(word, cfg);
  // «немая e» в конце английских слов (make, home)
  if (cfg.silentE && toks.length >= 3) {
    const last = toks[toks.length - 1], prev = toks[toks.length - 2];
    if (last.v && last.s.toLowerCase() === 'e' && !prev.v && toks.filter((t) => t.v).length > 1) { prev.s += last.s; toks.pop(); }
  }
  if (toks.filter((t) => t.v).length < 2) return [word];
  const sylls = []; let cur = '';
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.v) {
      if (i > 0 && toks[i - 1].v) { sylls.push(cur); cur = ''; } // два гласных подряд, не дифтонг: the-a-ter, ни-е
      cur += t.s; continue;
    }
    const hasLeft = toks.slice(0, i).some((x) => x.v), hasRight = toks.slice(i + 1).some((x) => x.v);
    if (!hasLeft || !hasRight) { cur += t.s; continue; }
    const units = consUnits(t.s, cfg);
    const k = splitIndex(units, cfg, {});
    cur += units.slice(0, k).join('');
    sylls.push(cur); cur = units.slice(k).join('');
  }
  if (cur) sylls.push(cur);
  return sylls.filter(Boolean);
}

/** Разбиение слова по правилам. Возвращает массив частей. */
export function syllabifyRules(text, lang) {
  const words = String(text).split(/(\s+)/);
  const parts = [];
  let pendingSpace = '';
  for (const w of words) {
    if (!w) continue;
    if (/^\s+$/.test(w)) { pendingSpace = w; continue; }
    // слова с дефисом/апострофом разбираем по частям
    const sub = w.split(/(-)/).filter(Boolean);
    for (const s of sub) {
      if (s === '-') { if (parts.length) parts[parts.length - 1] += '‑'; continue; } // неразрывный дефис внутри слова
      const pieces = /[\p{L}]/u.test(s) ? rulesSyllables(s, lang) : [s];
      pieces.forEach((p, i) => { parts.push((i === 0 ? pendingSpace : '') + p); if (i === 0) pendingSpace = ''; });
    }
  }
  return parts.length ? parts : [String(text)];
}

// ---- паттерны переносов (немецкий/английский), грузятся лениво в браузере ----
const hyph = {};
const loading = {};
export function setHyphenator(lang, fn) { hyph[lang] = fn; }
function loadScript(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Не удалось загрузить ' + src)); document.head.append(s); });
}
export async function ensureHyphenator(lang) {
  const cfg = ruleFor(lang);
  if (hyph[lang] || typeof document === 'undefined') return hyph[lang] || null;
  const file = { de: 'pat-de.js', en: 'pat-en.js' }[lang];
  if (!file) return null;
  if (!loading[lang]) loading[lang] = (async () => {
    try {
      if (!window.createHyphenator) await loadScript(new URL('../vendor/hyphen.js', import.meta.url).href);
      await loadScript(new URL('../vendor/' + file, import.meta.url).href);
      const pats = lang === 'de' ? window.hyphenationPatternsDe1996 : window.hyphenationPatternsEnUs;
      hyph[lang] = window.createHyphenator(pats, { hyphenChar: '­', minWordLength: 1 });
    } catch (e) { console.warn('[syllables]', e.message); hyph[lang] = null; }
  })();
  await loading[lang];
  return hyph[lang];
}

/** Лучшее разбиение: паттерны (если доступны) + дробление правилами. Возвращает массив частей. */
export async function syllabify(text, lang) {
  const h = await ensureHyphenator(lang);
  return syllabifySync(text, lang, h);
}
export function syllabifySync(text, lang, h = hyph[lang]) {
  text = String(text || '').trim();
  if (!text) return [];
  if (!h) return syllabifyRules(text, lang);
  const out = [];
  let space = '';
  for (const w of text.split(/(\s+)/)) {
    if (!w) continue;
    if (/^\s+$/.test(w)) { space = w; continue; }
    let pieces = [w];
    try { pieces = h(w).split('­'); } catch { pieces = [w]; }
    const refined = [];
    for (const p of pieces) { const r = syllabifyRules(p, lang); refined.push(...r); }
    refined.forEach((p, i) => out.push((i === 0 ? space : '') + p));
    space = '';
  }
  return out;
}

export const joinSyl = (parts) => parts.join('-');
export function parseSyl(str) { return String(str || '').split('-').map((s) => s.replace(/‑/g, '-')).filter((s) => s !== ''); }
export function sylValid(term, str) { return parseSyl(str).join('').replace(/\s/g, '') === String(term).replace(/\s/g, ''); }
export const sylString = (parts) => parts.map((p) => p.replace(/-/g, '‑')).join('-');
