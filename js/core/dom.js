import { ICONS } from '../ui/icons-data.js';

const SVGNS = 'http://www.w3.org/2000/svg';

export function icon(name, cls = '') {
  const s = document.createElementNS(SVGNS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'i' + (cls ? ' ' + cls : ''));
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = ICONS[name] || ICONS['circle-help'] || '';
  return s;
}

/** Гиперскрипт: h('div.card#id', {onclick}, ...children) */
export function h(tag, props, ...children) {
  if (tag.includes(' ')) tag = tag.trim().replace(/\s+/g, '.');
  let cls = '', id = '';
  const m = /^([a-z0-9]+)((?:[.#][\w-]+)*)$/i.exec(tag);
  let name = tag;
  if (m) {
    name = m[1];
    (m[2].match(/[.#][\w-]+/g) || []).forEach((p) => { if (p[0] === '.') cls += ' ' + p.slice(1); else id = p.slice(1); });
  }
  const el = document.createElement(name);
  if (cls) el.className = cls.trim();
  if (id) el.id = id;
  if (props != null && props !== false && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) { children.unshift(props); props = null; }
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class' || k === 'className') el.className = (el.className ? el.className + ' ' : '') + v;
      else if (k === 'style') { if (typeof v === 'string') el.style.cssText = v; else for (const [a, b] of Object.entries(v)) { if (a.startsWith('--')) el.style.setProperty(a, b); else el.style[a] = b; } }
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'ref') v(el);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k in el && k !== 'list' && k !== 'type' && typeof v !== 'object') { try { el[k] = v; } catch { el.setAttribute(k, v); } }
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  append(el, children);
  return el;
}
export function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}
export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
export function replaceChildren(el, ...children) { clear(el); append(el, children); return el; }
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function frag(...children) { const f = document.createDocumentFragment(); append(f, children); return f; }

/** Лёгкая «реактивность»: возвращает контейнер и функцию перерисовки */
export function live(renderFn) {
  const box = h('div');
  const update = async () => { const n = await renderFn(); replaceChildren(box, n); };
  update();
  return { el: box, update };
}
