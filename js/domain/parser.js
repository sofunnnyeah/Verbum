// Разбор текста для массового добавления слов: «der Hund — собака, пёс #животные».
const DE_ARTICLES = ['der', 'die', 'das'];
const SEPS = [' = ', ' — ', ' – ', ' - ', '\t', ';', ' | ', '|', ' : ', ' → ', ' -> ', ' = '];

export function detectSeparator(lines) {
  const sample = lines.filter((l) => l.trim()).slice(0, 30);
  if (!sample.length) return '\t';
  const counts = SEPS.map((s) => ({ s, n: sample.filter((l) => l.includes(s)).length }));
  const best = counts.sort((a, b) => b.n - a.n)[0];
  if (best.n >= Math.max(1, sample.length * 0.5)) return best.s;
  // обычная запятая как CSV — только если почти везде есть запятая и нет других разделителей
  if (sample.filter((l) => l.includes(',')).length >= sample.length * 0.8 && sample.every((l) => (l.match(/,/g) || []).length <= 3)) return ',';
  return null;
}

export function splitTranslations(s) {
  const out = []; let depth = 0, cur = '';
  for (const ch of s) {
    if ('([{'.includes(ch)) depth++; else if (')]}'.includes(ch)) depth = Math.max(0, depth - 1);
    if (depth === 0 && (ch === ',' || ch === ';' || ch === '/')) { if (cur.trim()) out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const UMLAUT = { a: 'ä', o: 'ö', u: 'ü', A: 'Ä', O: 'Ö', U: 'Ü' };
function pluralFromSuffix(term, suf) {
  let s = suf.trim(); let umlaut = false;
  if (/^[¨"˙"=]/.test(s)) { umlaut = true; s = s.replace(/^[¨"˙"=]+/, ''); }
  if (s.startsWith('-')) s = s.slice(1);
  let base = term;
  if (umlaut) {
    const m = /^(.*)(au|Au)([^aeiouäöü]*)$/.exec(base);
    if (m) base = m[1] + (m[2] === 'au' ? 'äu' : 'Äu') + m[3];
    else for (let i = base.length - 1; i >= 0; i--) if (UMLAUT[base[i]]) { base = base.slice(0, i) + UMLAUT[base[i]] + base.slice(i + 1); break; }
  }
  return base + s;
}

/** Разбор левой части (слово) с учётом языка */
export function parseTerm(raw, lang, o = {}) {
  let t = raw.trim(); const res = { term: t, fields: {}, pos: '', transcription: '', tags: [] };
  // теги #x
  t = t.replace(/(^|\s)#([\p{L}\d_-]+)/gu, (_, sp, tag) => { res.tags.push(tag); return sp; }).trim();
  // [транскрипция]
  t = t.replace(/\[([^\]]+)\]/, (_, tr) => { res.transcription = tr.trim(); return ''; }).trim();
  res.term = t;
  if (lang === 'de') {
    const m = /^(der|die|das)\s+(.+)$/i.exec(t);
    if (m) { res.fields.article = m[1].toLowerCase(); t = m[2]; res.pos = 'noun'; }
    // «Hund, -e», «Haus, ¨er», «Hund, die Hunde», «Hund (Pl. Hunde)»
    let m2 = /^(.+?)\s*\((?:Pl\.?|pl\.?|мн\.?)\s*([^)]+)\)\s*$/.exec(t);
    if (m2) { t = m2[1].trim(); res.fields.plural = m2[2].trim(); }
    else if ((m2 = /^([^,]+),\s*(?:die\s+)?([-¨"=˙]\S*)\s*$/.exec(t)) && !/^(der|die|das)$/i.test(m2[2])) { const base = m2[1].trim(); res.fields.plural = pluralFromSuffix(base, m2[2]); t = base; }
    else if ((m2 = /^([^,]+),\s*die\s+(\S+)\s*$/i.exec(t))) { t = m2[1].trim(); res.fields.plural = m2[2]; }
    res.term = t;
    if (!res.pos && o.guessPos !== false && !t.includes(' ')) {
      if (/^[A-ZÄÖÜ]/.test(t)) res.pos = 'noun';
      else if (/(en|ern|eln)$/.test(t) && t.length > 3) res.pos = 'verb';
    }
  } else if (lang === 'la') {
    const parts = t.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length >= 3 && /(o|or|eo|io)$/i.test(parts[0].replace(/[āēīōū]/g, (c) => ({ ā: 'a', ē: 'e', ī: 'i', ō: 'o', ū: 'u' }[c]))) && /re$/i.test(parts[1].replace(/[āēīōū]/g, (c) => ({ ā: 'a', ē: 'e', ī: 'i', ō: 'o', ū: 'u' }[c])))) {
      res.term = parts[0]; res.fields.principal = parts.join(', '); res.pos = 'verb';
    } else if (parts.length === 3 && ((/^-?(a|ae|um|is|e|ia)$/i.test(parts[1]) && /^-?(um|a|e|ia|is)$/i.test(parts[2])) || (parts[0].length > 3 && parts[1].slice(0, 3) === parts[0].slice(0, 3) && parts[2].slice(0, 3) === parts[0].slice(0, 3)))) {
      res.term = parts[0]; res.fields.adjForms = parts.join(', '); res.pos = 'adj';
    } else if (parts.length >= 2) {
      const g = /^(.*?)\s+(m|f|n)\.?$/i.exec(parts[1]);
      const gen = g ? g[1] : parts[1];
      const gtail = parts[2] && /^(m|f|n)\.?$/i.test(parts[2]) ? parts[2].replace('.', '').toLowerCase() : '';
      if (/^-?[a-zāēīōūăĕĭŏŭ]+$/i.test(gen) && gen.length <= 12) {
        res.term = parts[0]; res.fields.genitive = gen.startsWith('-') ? parts[0].replace(/[a-zāēīōū]+$/i, '') + gen.slice(1) : gen; res.pos = 'noun';
        const gg = g ? g[2].toLowerCase() : gtail; if (gg) res.fields.gender = gg;
      }
    }
  } else if (lang === 'en') {
    const m = /^(?:to)\s+(.+)$/i.exec(t);
    if (m && !t.includes(',')) { res.term = t; res.pos = 'verb'; }
  }
  return res;
}

export const COLUMN_KEYS = ['term', 'translation', 'example', 'exampleTr', 'transcription', 'pos', 'tags', 'notes', 'definition', 'article', 'plural'];
export const COLUMN_LABELS = { term: 'Слово', translation: 'Перевод', example: 'Пример', exampleTr: 'Перевод примера', transcription: 'Транскрипция', pos: 'Часть речи', tags: 'Теги', notes: 'Заметка', definition: 'Значение', article: 'Артикль', plural: 'Мн. число', skip: '— пропустить —' };

export function parseCSV(text, delim) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"' && cur === '') q = true;
    else if (c === delim) { row.push(cur); cur = ''; }
    else if (c === '\n') { row.push(cur.replace(/\r$/, '')); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  row.push(cur.replace(/\r$/, '')); if (row.length > 1 || row[0] !== '') rows.push(row);
  return rows;
}

const POS_ALIASES = { noun: 'noun', сущ: 'noun', сущ_: 'noun', n: 'noun', существительное: 'noun', verb: 'verb', глагол: 'verb', глаг: 'verb', v: 'verb', adj: 'adj', прил: 'adj', прилагательное: 'adj', adv: 'adv', нар: 'adv', наречие: 'adv', pron: 'pron', мест: 'pron', prep: 'prep', предл: 'prep', conj: 'conj', союз: 'conj', num: 'num', числ: 'num', phrase: 'phrase', фраза: 'phrase' };
const normPos = (s) => POS_ALIASES[String(s || '').toLowerCase().replace(/[.\s]/g, '')] || '';

/**
 * @param text исходный текст
 * @param o {lang, sep?, columns?: ['term','translation',…], guessPos}
 * @returns {entries:[{term, translations, …}], sep, cols, skipped:number}
 */
export function parseBulk(text, o = {}) {
  const lines = String(text).replace(/\r/g, '').split('\n').map((l) => l.replace(/\s+$/, '')).filter((l) => l.trim() && !l.trim().startsWith('//'));
  const sep = o.sep === undefined ? detectSeparator(lines) : o.sep;
  const entries = []; let skipped = 0; let maxCols = 2;
  const rows = lines.map((l) => {
    if (sep === null || sep === undefined) return [l];
    if (sep === ',' || sep === '\t' || sep === ';') { const r = parseCSV(l, sep)[0] || [l]; return r; }
    const i = l.indexOf(sep); return i < 0 ? [l] : [l.slice(0, i), l.slice(i + sep.length)];
  });
  rows.forEach((r) => { maxCols = Math.max(maxCols, r.length); });
  const cols = o.columns || ['term', 'translation', 'example', 'exampleTr'].slice(0, Math.max(2, Math.min(maxCols, 4)));
  for (const r of rows) {
    const cell = (k) => { const i = cols.indexOf(k); return i >= 0 ? (r[i] || '').trim() : ''; };
    const rawTerm = cell('term');
    if (!rawTerm) { skipped++; continue; }
    const pt = parseTerm(rawTerm, o.lang, o);
    const tr = cell('translation');
    const e = { term: pt.term, translations: tr ? splitTranslations(tr) : [], pos: normPos(cell('pos')) || pt.pos, transcription: cell('transcription') || pt.transcription, fields: { ...pt.fields }, tags: [...pt.tags], examples: [], notes: cell('notes'), definition: cell('definition') };
    const art = cell('article').toLowerCase(); if (art) e.fields.article = art;
    const pl = cell('plural'); if (pl) e.fields.plural = pl;
    const ex = cell('example'); if (ex) e.examples.push({ text: ex, translation: cell('exampleTr') });
    const tg = cell('tags'); if (tg) tg.split(/[,;\s]+/).filter(Boolean).forEach((t) => e.tags.push(t.replace(/^#/, '')));
    if (!e.translations.length) e.warn = 'нет перевода';
    entries.push(e);
  }
  return { entries, sep, cols, skipped, maxCols };
}
