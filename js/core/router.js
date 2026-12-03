import { clear } from './dom.js';
import { emit } from './events.js';

const routes = [];
let outlet = null, destroy = null, token = 0, lastPath = '';
export function route(pattern, handler, opts = {}) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:([a-zA-Z]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
  routes.push({ re, keys, handler, opts, pattern });
}
export function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, qs = ''] = raw.split('?');
  const query = Object.fromEntries(new URLSearchParams(qs));
  return { path, query };
}
export function navigate(path, { replace = false } = {}) {
  const target = '#' + path;
  if (replace) history.replaceState(null, '', target), render(); else if (location.hash === target) render(); else location.hash = target;
}
export function goBack(fallback = '/') {
  if (history.length > 1 && lastPath) history.back(); else navigate(fallback);
}
export const currentPath = () => parseHash().path;

async function render() {
  const my = ++token;
  const { path, query } = parseHash();
  let match = null, params = {};
  for (const r of routes) {
    const m = r.re.exec(path);
    if (m) { match = r; r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); }); break; }
  }
  if (!match) match = routes.find((r) => r.pattern === '/404') || routes[0];
  if (destroy) { try { destroy(); } catch (e) { console.error(e); } destroy = null; }
  document.body.classList.toggle('playing', !!match.opts.fullscreen);
  let res;
  try { res = await match.handler(params, query); }
  catch (e) { console.error(e); res = errorView(e); }
  if (my !== token) { if (res?.destroy) res.destroy(); return; }
  const el = res instanceof Node ? res : res?.el;
  destroy = res?.destroy || null;
  clear(outlet);
  if (el) { el.classList?.add('view'); outlet.append(el); }
  if (path !== lastPath) window.scrollTo(0, 0);
  lastPath = path;
  emit('route', { path, query, params });
}
function errorView(e) {
  const d = document.createElement('div');
  d.className = 'empty';
  d.innerHTML = '<h3>Что-то пошло не так</h3><p class="muted"></p>';
  d.querySelector('p').textContent = e?.message || String(e);
  return d;
}
export function startRouter(el) {
  outlet = el;
  window.addEventListener('hashchange', render);
  return render();
}
export const rerender = () => render();
