// Работа с изображениями: подготовка (ресайз), загрузка по ссылке, поиск (Wikipedia/Commons/Openverse), аудио из Commons.
import { getLang } from '../domain/languages.js';

const MAX = 900, THUMB = 160;
async function bitmapOf(blob) {
  if (window.createImageBitmap) { try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch {} }
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Не удалось прочитать изображение')); i.src = URL.createObjectURL(blob); });
}
function canvasBlob(c, type, q) { return new Promise((res) => c.toBlob((b) => res(b), type, q)); }
async function draw(bmp, max, type, q) {
  const w = bmp.width || bmp.naturalWidth, h = bmp.height || bmp.naturalHeight;
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
  let b = await canvasBlob(c, type, q);
  if (!b || b.type !== type) b = await canvasBlob(c, 'image/jpeg', q);
  return b;
}
/** Уменьшает картинку и делает миниатюру. Возвращает {blob, thumb} */
export async function prepareImage(file) {
  const bmp = await bitmapOf(file);
  const small = (bmp.width || bmp.naturalWidth) <= MAX && (bmp.height || bmp.naturalHeight) <= MAX && file.size < 350e3 && /image\/(jpeg|webp|png)/.test(file.type);
  const blob = small ? file : await draw(bmp, MAX, 'image/webp', 0.84);
  const thumb = await draw(bmp, THUMB, 'image/webp', 0.8);
  bmp.close?.();
  return { blob, thumb };
}
export async function urlToImage(url) {
  let r;
  try { r = await fetch(url, { mode: 'cors' }); } catch { throw new Error('Сайт не разрешает загрузку этой картинки (CORS). Скачайте её и добавьте как файл, либо вставьте из буфера обмена.'); }
  if (!r.ok) throw new Error('Не удалось скачать (HTTP ' + r.status + ')');
  const b = await r.blob();
  if (!b.type.startsWith('image/')) throw new Error('По ссылке не изображение');
  return b;
}

// ---------------- Поиск изображений ----------------
const q = (o) => new URLSearchParams(o).toString();
async function jget(url) { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }

async function wikiPageImages(lang, query, limit = 12) {
  const j = await jget(`https://${lang}.wikipedia.org/w/api.php?${q({ action: 'query', generator: 'search', gsrsearch: query, gsrlimit: limit, prop: 'pageimages', piprop: 'thumbnail', pithumbsize: 600, format: 'json', origin: '*' })}`);
  const pages = Object.values(j.query?.pages || {}).sort((a, b) => a.index - b.index);
  return pages.filter((p) => p.thumbnail).map((p) => ({ thumb: p.thumbnail.source, url: p.thumbnail.source, title: p.title, source: lang + '.wikipedia.org' }));
}
async function commonsImages(query, limit = 16) {
  const j = await jget(`https://commons.wikimedia.org/w/api.php?${q({ action: 'query', generator: 'search', gsrsearch: 'filetype:bitmap ' + query, gsrnamespace: 6, gsrlimit: limit, prop: 'imageinfo', iiprop: 'url|mime', iiurlwidth: 600, format: 'json', origin: '*' })}`);
  const pages = Object.values(j.query?.pages || {}).sort((a, b) => a.index - b.index);
  return pages.map((p) => p.imageinfo?.[0]).map((ii, i) => ii && /image\/(jpeg|png|webp)/.test(ii.mime) ? { thumb: ii.thumburl, url: ii.thumburl, title: pages[i].title.replace(/^File:/, ''), source: 'Wikimedia Commons' } : null).filter(Boolean);
}
async function openverse(query, limit = 16) {
  const j = await jget(`https://api.openverse.org/v1/images/?${q({ q: query, page_size: limit, mature: 'false' })}`);
  return (j.results || []).map((r) => ({ thumb: r.thumbnail || r.url, url: r.thumbnail || r.url, title: r.title || '', source: 'Openverse' + (r.license ? ' · ' + r.license.toUpperCase() : '') }));
}
/** Ищет изображения в нескольких бесплатных источниках. langs — коды википедий для поиска */
export async function searchImages(query, langs = ['en']) {
  query = query.trim(); if (!query) return [];
  const jobs = [];
  for (const l of [...new Set(langs)].slice(0, 2)) jobs.push(wikiPageImages(l, query).catch(() => []));
  jobs.push(commonsImages(query).catch(() => []));
  jobs.push(openverse(query).catch(() => []));
  const res = await Promise.all(jobs);
  const seen = new Set(); const out = [];
  const maxLen = Math.max(...res.map((r) => r.length));
  for (let i = 0; i < maxLen; i++) for (const r of res) { const x = r[i]; if (x && !seen.has(x.url)) { seen.add(x.url); out.push(x); } }
  if (!out.length) { const probe = await fetch('https://commons.wikimedia.org/w/api.php?action=query&meta=siteinfo&format=json&origin=*').then((r) => r.ok).catch(() => false); if (!probe) throw new Error('Нет подключения к интернету — поиск картинок недоступен'); }
  return out;
}
/** Первая подходящая картинка для слова (для массового «подобрать картинки») */
export async function firstImageFor(word) {
  const l = getLang(word.lang).code;
  const queries = [word.term, ...(word.translations || []).slice(0, 1)];
  for (const qy of queries) {
    for (const wl of [l, 'en', 'ru']) {
      try { const r = await wikiPageImages(wl, qy, 3); if (r[0]) return r[0]; } catch {}
    }
  }
  try { const r = await commonsImages(word.term, 3); if (r[0]) return r[0]; } catch {}
  return null;
}

// ---------------- Аудио из Wikimedia Commons ----------------
const AUDIO_PREFIX = { de: ['De-at-', 'De-'], en: ['En-uk-', 'En-us-', 'En-au-'], la: ['La-cls-', 'La-ecc-'], ru: ['Ru-'], uk: ['Uk-'], fr: ['Fr-'], es: ['Es-'], it: ['It-'], pl: ['Pl-'] };
export async function findCommonsPronunciations(term, lang) {
  const prefs = AUDIO_PREFIX[lang]; if (!prefs) return [];
  const out = [];
  for (const p of prefs) {
    try {
      const j = await jget(`https://commons.wikimedia.org/w/api.php?${q({ action: 'query', list: 'search', srsearch: `intitle:"${p}${term}"`, srnamespace: 6, srlimit: 5, format: 'json', origin: '*' })}`);
      for (const s of j.query?.search || []) {
        const name = s.title.replace(/^File:/, '');
        if (/\.(ogg|oga|opus|wav|mp3|flac)$/i.test(name) && name.toLowerCase().startsWith(p.toLowerCase()) && name.slice(p.length).replace(/\.\w+$/, '').toLowerCase() === term.toLowerCase()) out.push(name);
      }
    } catch {}
  }
  return [...new Set(out)];
}
export async function fetchCommonsAudio(fileName) {
  const j = await jget(`https://commons.wikimedia.org/w/api.php?${q({ action: 'query', titles: 'File:' + fileName, prop: 'imageinfo', iiprop: 'url|mime', format: 'json', origin: '*' })}`);
  const page = Object.values(j.query?.pages || {})[0]; const info = page?.imageinfo?.[0];
  if (!info) throw new Error('Файл не найден');
  let url = info.url;
  const canOgg = !!new Audio().canPlayType('audio/ogg; codecs=vorbis');
  if (!canOgg && /\.(ogg|oga)$/i.test(url)) url = url.replace('/commons/', '/commons/transcoded/') + '/' + fileName.replace(/ /g, '_') + '.mp3';
  const r = await fetch(url); if (!r.ok) throw new Error('Не удалось скачать аудио (HTTP ' + r.status + ')');
  return r.blob();
}
