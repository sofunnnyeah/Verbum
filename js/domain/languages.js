// Реестр языков и языко-зависимых полей. Пользовательские языки добавляются в рантайме.
export const POS = [
  { key: 'noun', label: 'существительное', short: 'сущ.' },
  { key: 'verb', label: 'глагол', short: 'глаг.' },
  { key: 'adj', label: 'прилагательное', short: 'прил.' },
  { key: 'adv', label: 'наречие', short: 'нар.' },
  { key: 'pron', label: 'местоимение', short: 'мест.' },
  { key: 'num', label: 'числительное', short: 'числ.' },
  { key: 'prep', label: 'предлог', short: 'предл.' },
  { key: 'conj', label: 'союз', short: 'союз' },
  { key: 'interj', label: 'междометие', short: 'меж.' },
  { key: 'art', label: 'артикль', short: 'арт.' },
  { key: 'part', label: 'частица', short: 'част.' },
  { key: 'phrase', label: 'фраза / выражение', short: 'фраза' },
  { key: 'other', label: 'другое', short: '—' },
];
export const posLabel = (k) => POS.find((p) => p.key === k)?.label || '';
export const posShort = (k) => POS.find((p) => p.key === k)?.short || '';

const sel = (key, label, options, extra = {}) => ({ key, label, type: 'select', options, ...extra });
const txt = (key, label, extra = {}) => ({ key, label, type: 'text', ...extra });
const GENDER3 = [['m', 'мужской (m)'], ['f', 'женский (f)'], ['n', 'средний (n)']];

export const BUILTIN = {
  de: {
    code: 'de', name: 'Немецкий', native: 'Deutsch', flag: '🇩🇪', tts: 'de-DE', stt: 'de-DE', hyph: 'de',
    variants: [{ code: 'de-DE', label: 'Германия' }, { code: 'de-AT', label: 'Австрия' }, { code: 'de-CH', label: 'Швейцария' }],
    articles: ['der', 'die', 'das'], speakArticle: true,
    fields: [
      sel('article', 'Артикль', [['der', 'der'], ['die', 'die'], ['das', 'das']], { pos: ['noun'], drill: 'choice' }),
      txt('plural', 'Множественное число', { pos: ['noun'], drill: 'text', placeholder: 'die Hunde' }),
      txt('genitive', 'Genitiv', { pos: ['noun'], placeholder: 'des Hundes' }),
      txt('vPres3', 'Präsens (er/sie/es)', { pos: ['verb'], drill: 'text', placeholder: 'geht' }),
      txt('vPret', 'Präteritum', { pos: ['verb'], drill: 'text', placeholder: 'ging' }),
      txt('vPart2', 'Partizip II', { pos: ['verb'], drill: 'text', placeholder: 'gegangen' }),
      sel('vAux', 'Hilfsverb', [['haben', 'haben'], ['sein', 'sein']], { pos: ['verb'], drill: 'choice' }),
      txt('vSep', 'Trennbar / Rektion', { pos: ['verb'], placeholder: 'mit + Dativ' }),
      txt('comp', 'Komparativ', { pos: ['adj', 'adv'], drill: 'text', placeholder: 'besser' }),
      txt('super', 'Superlativ', { pos: ['adj', 'adv'], drill: 'text', placeholder: 'am besten' }),
    ],
  },
  ru: {
    code: 'ru', name: 'Русский', native: 'Русский', flag: '🇷🇺', tts: 'ru-RU', stt: 'ru-RU', hyph: 'ru', variants: [{ code: 'ru-RU', label: 'Россия' }],
    fields: [
      txt('stress', 'Ударение', { placeholder: 'соба́ка' }),
      sel('gender', 'Род', GENDER3, { pos: ['noun'], drill: 'choice' }),
      txt('plural', 'Мн. число', { pos: ['noun'], drill: 'text' }),
      txt('genitive', 'Родительный падеж', { pos: ['noun'], drill: 'text' }),
      sel('aspect', 'Вид', [['pf', 'совершенный'], ['ipf', 'несовершенный']], { pos: ['verb'], drill: 'choice' }),
      txt('aspectPair', 'Парный глагол', { pos: ['verb'] }),
    ],
  },
  uk: {
    code: 'uk', name: 'Украинский', native: 'Українська', flag: '🇺🇦', tts: 'uk-UA', stt: 'uk-UA', hyph: 'uk', variants: [{ code: 'uk-UA', label: 'Україна' }],
    fields: [
      txt('stress', 'Наголос', { placeholder: 'соба́ка' }),
      sel('gender', 'Рід', GENDER3, { pos: ['noun'], drill: 'choice' }),
      txt('plural', 'Множина', { pos: ['noun'], drill: 'text' }),
      txt('genitive', 'Родовий відмінок', { pos: ['noun'], drill: 'text' }),
      sel('aspect', 'Вид', [['pf', 'доконаний'], ['ipf', 'недоконаний']], { pos: ['verb'], drill: 'choice' }),
      txt('aspectPair', 'Парне дієслово', { pos: ['verb'] }),
    ],
  },
  en: {
    code: 'en', name: 'Английский', native: 'English', flag: '🇬🇧', tts: 'en-GB', stt: 'en-GB', hyph: 'en',
    variants: [{ code: 'en-GB', label: 'Британский' }, { code: 'en-US', label: 'Американский' }, { code: 'en-AU', label: 'Австралийский' }, { code: 'en-IN', label: 'Индийский' }],
    fields: [
      txt('plural', 'Plural (нерегулярное)', { pos: ['noun'], drill: 'text', placeholder: 'mice' }),
      txt('vPast', 'Past Simple', { pos: ['verb'], drill: 'text', placeholder: 'went' }),
      txt('vPart2', 'Past Participle', { pos: ['verb'], drill: 'text', placeholder: 'gone' }),
      txt('comp', 'Comparative', { pos: ['adj', 'adv'], drill: 'text' }),
      txt('super', 'Superlative', { pos: ['adj', 'adv'], drill: 'text' }),
    ],
  },
  la: {
    code: 'la', name: 'Латинский', native: 'Latina', flag: '🏛️', tts: 'la', ttsFallback: ['it-IT'], stt: null, hyph: 'la-rules',
    variants: [{ code: 'classical', label: 'Classical Latin' }, { code: 'ecclesiastical', label: 'Ecclesiastical Latin' }],
    fields: [
      sel('variety', 'Вариант языка', [['classical', 'Classical'], ['ecclesiastical', 'Ecclesiastical']]),
      sel('gender', 'Род', GENDER3, { pos: ['noun'], drill: 'choice' }),
      txt('genitive', 'Genitivus', { pos: ['noun'], drill: 'text', placeholder: 'rosae' }),
      sel('declension', 'Склонение', [['1', 'I'], ['2', 'II'], ['3', 'III'], ['4', 'IV'], ['5', 'V'], ['irr', 'особое']], { pos: ['noun', 'adj'], drill: 'choice' }),
      txt('principal', 'Основные формы глагола', { pos: ['verb'], drill: 'text', placeholder: 'amō, amāre, amāvī, amātum' }),
      sel('conjugation', 'Спряжение', [['1', 'I'], ['2', 'II'], ['3', 'III'], ['3io', 'III (-iō)'], ['4', 'IV'], ['irr', 'неправильный']], { pos: ['verb'], drill: 'choice' }),
      txt('adjForms', 'Формы прилагательного', { pos: ['adj'], drill: 'text', placeholder: 'bonus, bona, bonum' }),
    ],
  },
};

// Каталог для быстрого добавления других языков
export const CATALOG = [
  { code: 'es', name: 'Испанский', native: 'Español', flag: '🇪🇸', tts: 'es-ES', stt: 'es-ES', hyph: null, articles: ['el', 'la', 'los', 'las', 'un', 'una'] },
  { code: 'fr', name: 'Французский', native: 'Français', flag: '🇫🇷', tts: 'fr-FR', stt: 'fr-FR', hyph: null, articles: ['le', 'la', 'les', 'un', 'une'] },
  { code: 'it', name: 'Итальянский', native: 'Italiano', flag: '🇮🇹', tts: 'it-IT', stt: 'it-IT', hyph: null },
  { code: 'pt', name: 'Португальский', native: 'Português', flag: '🇵🇹', tts: 'pt-PT', stt: 'pt-PT', hyph: null },
  { code: 'nl', name: 'Нидерландский', native: 'Nederlands', flag: '🇳🇱', tts: 'nl-NL', stt: 'nl-NL', hyph: null },
  { code: 'pl', name: 'Польский', native: 'Polski', flag: '🇵🇱', tts: 'pl-PL', stt: 'pl-PL', hyph: null },
  { code: 'cs', name: 'Чешский', native: 'Čeština', flag: '🇨🇿', tts: 'cs-CZ', stt: 'cs-CZ', hyph: null },
  { code: 'sv', name: 'Шведский', native: 'Svenska', flag: '🇸🇪', tts: 'sv-SE', stt: 'sv-SE', hyph: null },
  { code: 'tr', name: 'Турецкий', native: 'Türkçe', flag: '🇹🇷', tts: 'tr-TR', stt: 'tr-TR', hyph: null },
  { code: 'el', name: 'Греческий', native: 'Ελληνικά', flag: '🇬🇷', tts: 'el-GR', stt: 'el-GR', hyph: null },
  { code: 'ar', name: 'Арабский', native: 'العربية', flag: '🇸🇦', tts: 'ar-SA', stt: 'ar-SA', hyph: null, rtl: true },
  { code: 'ja', name: 'Японский', native: '日本語', flag: '🇯🇵', tts: 'ja-JP', stt: 'ja-JP', hyph: null },
  { code: 'zh', name: 'Китайский', native: '中文', flag: '🇨🇳', tts: 'zh-CN', stt: 'zh-CN', hyph: null },
  { code: 'ko', name: 'Корейский', native: '한국어', flag: '🇰🇷', tts: 'ko-KR', stt: 'ko-KR', hyph: null },
  { code: 'pl2', name: 'Другой…', native: '', flag: '🌐', tts: '', hyph: null, custom: true },
];

let custom = new Map();
export function setCustomLanguages(list) { custom = new Map(list.map((l) => [l.code, l])); }
export function customLanguages() { return [...custom.values()]; }

export function allLanguages() {
  const out = [...Object.values(BUILTIN)];
  for (const l of custom.values()) if (!BUILTIN[l.code]) out.push(l);
  return out;
}
export function getLang(code) {
  const l = BUILTIN[code] || custom.get(code);
  if (l) return { variants: [], fields: [], ...l, ...(custom.get(code) && BUILTIN[code] ? custom.get(code) : {}) };
  return { code: code || '?', name: code || 'Язык', native: code || '', flag: '🌐', tts: code || '', variants: [], fields: [], hyph: null };
}
export const langName = (c) => getLang(c).name;
export const langFlag = (c) => getLang(c).flag || '🌐';

/** Поля языка, применимые к части речи (пустая pos = для всех) */
export function fieldsFor(langCode, pos) {
  const l = getLang(langCode);
  return (l.fields || []).filter((f) => !f.pos || !pos || f.pos.includes(pos));
}

// -------- Подпись слова (с артиклем/родом) --------
export function displayTerm(w) {
  if (!w) return '';
  const f = w.fields || {};
  if (w.lang === 'de' && w.pos === 'noun' && f.article) return f.article + ' ' + w.term;
  return w.term;
}
export function termMeta(w) {
  const f = w.fields || {}; const bits = [];
  if (w.lang === 'la') {
    if (w.pos === 'noun') { if (f.genitive) bits.push('gen. ' + f.genitive); if (f.gender) bits.push(f.gender); }
    if (w.pos === 'verb' && f.principal) bits.push(f.principal);
    if (w.pos === 'adj' && f.adjForms) bits.push(f.adjForms);
  } else if (w.lang === 'de') {
    if (w.pos === 'noun' && f.plural) bits.push('Pl. ' + f.plural);
    if (w.pos === 'verb') { const v = [f.vPres3, f.vPret, f.vPart2].filter(Boolean).join(' · '); if (v) bits.push(v); }
  } else if (w.lang === 'en') {
    if (w.pos === 'verb') { const v = [w.term, f.vPast, f.vPart2].filter(Boolean); if (v.length > 1) bits.push(v.join(' – ')); }
    if (w.pos === 'noun' && f.plural) bits.push('Pl. ' + f.plural);
  } else {
    if (f.gender) bits.push(f.gender);
    if (f.plural) bits.push('мн. ' + f.plural);
  }
  return bits.join(' · ');
}
/** Текст для озвучки слова */
export function speakTextFor(w) {
  const l = getLang(w.lang);
  const f = w.fields || {};
  if (l.speakArticle && w.pos === 'noun' && f.article) return f.article + ' ' + w.term;
  if (w.lang === 'la' && f.principal && w.pos === 'verb') return w.term;
  return w.term;
}
