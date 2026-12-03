// Сравнение ответов: регистр, диакритика, опечатки, варианты перевода.
export function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}
export function similarity(a, b) {
  const m = Math.max(a.length, b.length);
  return m ? 1 - levenshtein(a, b) / m : 1;
}

/** Нормализация для сравнения. opts: {diacritics:boolean (игнорировать), caseSensitive} */
export function fold(s, opts = {}) {
  let t = String(s ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');
  t = t.replace(/[.!?¿¡,;:"«»“”„‚‘’()]+$/g, '').replace(/^[«»“”„"'(¿¡]+/g, '');
  if (!opts.caseSensitive) t = t.toLocaleLowerCase();
  if (opts.diacritics) {
    t = t.replace(/ß/g, 'ss').replace(/й/g, '\u0001').replace(/ї/g, '\u0002').replace(/ё/g, 'е');
    t = t.normalize('NFD').replace(/[̀-ͯ]/g, '');
    t = t.replace(/\u0001/g, 'й').replace(/\u0002/g, 'ї');
    t = t.replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u');
  } else {
    // Знак ударения и макроны в латыни не должны ломать сравнение, если пользователь их не вводит
    t = t.replace(/́/g, '');
  }
  return t;
}

/** Убирает пояснения в скобках: «собака (животное)» → «собака» */
export function stripParens(s) { return String(s).replace(/\s*[\(\[][^)\]]*[\)\]]\s*/g, ' ').replace(/\s+/g, ' ').trim(); }

/**
 * Проверка ответа пользователя.
 * @returns {{ok:boolean, near:boolean, exact:boolean, match:string|null}}
 */
export function checkAnswer(input, accepted, o = {}) {
  const tol = o.tolerance || 'typo'; // strict | typo | lenient
  const fo = { diacritics: tol === 'lenient' || o.ignoreDiacritics, caseSensitive: !!o.caseSensitive };
  const val = fold(input, fo);
  if (!val) return { ok: false, near: false, exact: false, match: null };
  const variants = [];
  for (const a of accepted) {
    if (!a) continue;
    variants.push(a);
    const sp = stripParens(a); if (sp && sp !== a) variants.push(sp);
  }
  let best = null, bestD = 99;
  for (const v of variants) {
    const f = fold(v, fo);
    if (f === val) return { ok: true, near: false, exact: fold(v, { caseSensitive: true }) === fold(input, { caseSensitive: true }), match: v };
    const d = levenshtein(f, val);
    if (d < bestD) { bestD = d; best = v; }
  }
  if (tol !== 'strict' && best) {
    const len = fold(best, fo).length;
    const limit = len >= 10 ? 2 : len >= 5 ? 1 : 0;
    if (bestD <= limit) return { ok: true, near: true, exact: false, match: best };
  }
  return { ok: false, near: false, exact: false, match: best };
}
