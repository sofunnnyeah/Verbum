import { h, icon, clear, append } from '../core/dom.js';

// ---------- Тосты ----------
let toastBox;
export function toast(msg, { type = '', ms = 2800, action } = {}) {
  if (!toastBox) { toastBox = h('div.toasts', { 'aria-live': 'polite' }); document.body.append(toastBox); }
  const el = h('div.toast' + (type ? '.' + type : ''), h('span', msg));
  if (action) el.append(h('button', { onclick: () => { action.onClick(); el.remove(); } }, action.label));
  toastBox.append(el);
  setTimeout(() => el.remove(), ms + (action ? 3000 : 0));
  return el;
}

// ---------- Модальные окна ----------
export function modal({ title, body, actions = [], wide = false, onClose, closable = true } = {}) {
  const prevFocus = document.activeElement;
  const bodyEl = h('div.mb', body);
  const close = (v) => { overlay.remove(); document.removeEventListener('keydown', onKey, true); prevFocus?.focus?.(); onClose?.(v); };
  const onKey = (e) => { if (e.key === 'Escape' && closable) { e.stopPropagation(); close(); } };
  const footer = actions.length ? h('div.mf', actions.map((a) => h('button.btn' + (a.primary ? '.primary' : '') + (a.danger ? '.danger' + (a.solid ? '.solid' : '') : '') + (a.ghost ? '.ghost' : ''), {
    onclick: async (e) => { const r = await a.onClick?.(close, e); if (r !== false && !a.keep) close(a.value); },
  }, a.icon ? icon(a.icon) : null, a.label))) : null;
  const overlay = h('div.overlay', { onmousedown: (e) => { if (e.target === overlay && closable) close(); } },
    h('div' + '.modal' + (wide ? '.wide' : ''), { role: 'dialog', 'aria-modal': 'true' },
      h('div.mh', h('h3', title || ''), closable ? h('button.btn.ghost.icon.sm', { onclick: () => close(), 'aria-label': 'Закрыть' }, icon('x')) : null),
      bodyEl, footer));
  document.body.append(overlay);
  document.addEventListener('keydown', onKey, true);
  setTimeout(() => { const f = overlay.querySelector('input:not([type=checkbox]):not([type=range]),textarea,select'); f?.focus(); }, 30);
  return { close, el: overlay, body: bodyEl };
}

export function confirmDialog(message, { title = 'Подтвердите действие', okText = 'Да', cancelText = 'Отмена', danger = false } = {}) {
  return new Promise((res) => {
    modal({ title, body: h('p.muted', message), onClose: (v) => res(v === true),
      actions: [{ label: cancelText, value: false, ghost: true }, { label: okText, primary: !danger, danger, solid: danger, value: true }] });
  });
}
export function promptDialog(title, { value = '', placeholder = '', label = '', okText = 'Сохранить', multiline = false } = {}) {
  return new Promise((res) => {
    const inp = multiline ? h('textarea.textarea', { value, placeholder }) : h('input.input', { value, placeholder, onkeydown: (e) => { if (e.key === 'Enter') { m.close(inp.value.trim() || null); } } });
    const m = modal({ title, body: h('div.field', label ? h('label', label) : null, inp), onClose: (v) => res(v ?? null),
      actions: [{ label: 'Отмена', ghost: true, value: null }, { label: okText, primary: true, onClick: (close) => { close(inp.value.trim() || null); return false; } }] });
  });
}

// ---------- Контекстное меню ----------
export function openMenu(anchor, items) {
  document.querySelectorAll('.menu').forEach((m) => m.remove());
  const m = h('div.menu', { role: 'menu' }, items.filter(Boolean).map((it) => it.sep ? h('hr') :
    h('button' + (it.danger ? '.danger' : ''), { role: 'menuitem', onclick: (e) => { e.stopPropagation(); close(); it.onClick?.(); } }, it.icon ? icon(it.icon) : null, it.label)));
  document.body.append(m);
  const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.clientX, right: anchor.clientX, bottom: anchor.clientY, top: anchor.clientY };
  const mw = m.offsetWidth, mh = m.offsetHeight;
  let left = Math.min(Math.max(8, r.right - mw), innerWidth - mw - 8);
  let top = r.bottom + 6; if (top + mh > innerHeight - 8) top = Math.max(8, r.top - mh - 6);
  m.style.left = left + 'px'; m.style.top = top + 'px';
  const close = () => { m.remove(); document.removeEventListener('mousedown', outside, true); document.removeEventListener('keydown', esc, true); };
  const outside = (e) => { if (!m.contains(e.target)) close(); };
  const esc = (e) => { if (e.key === 'Escape') close(); };
  setTimeout(() => { document.addEventListener('mousedown', outside, true); document.addEventListener('keydown', esc, true); }, 0);
  return close;
}

// ---------- Элементы форм ----------
export function field(label, control, hint) { return h('div.field', label ? h('label', label) : null, control, hint ? h('div.hint', hint) : null); }
export function switchEl(checked, onChange) {
  const input = h('input', { type: 'checkbox', checked: !!checked, onchange: (e) => onChange?.(e.target.checked), role: 'switch' });
  return h('label.switch', input, h('i'));
}
export function setting(title, desc, control) {
  return h('div.setting', h('div', h('div.t', title), desc ? h('div.d', desc) : null), h('div.ctl', control));
}
export function seg(options, value, onChange) {
  const el = h('div.seg', { role: 'group' });
  const draw = (v) => { clear(el); options.forEach(([val, label]) => el.append(h('button' + (val === v ? '.on' : ''), { type: 'button', onclick: () => { onChange?.(val); draw(val); } }, label))); };
  draw(value); return el;
}
export function selectEl(options, value, onChange, cls = '') {
  const s = h('select.select' + cls, { onchange: (e) => onChange?.(e.target.value) },
    options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return h('option', { value: v, selected: v === value }, l); }));
  return s;
}
export function chipInput({ values = [], suggestions = [], placeholder = 'Добавить…', onChange, transform = (s) => s.trim(), max = 99 } = {}) {
  let vals = [...values];
  const listId = 'dl' + Math.random().toString(36).slice(2, 7);
  const input = h('input', { placeholder, list: suggestions.length ? listId : null, enterkeyhint: 'done' });
  const wrap = h('div.chip-input');
  const dl = suggestions.length ? h('datalist', { id: listId }, suggestions.map((s) => h('option', { value: s }))) : null;
  const draw = () => {
    clear(wrap);
    vals.forEach((v, i) => wrap.append(h('span.chip', v, h('button.x', { type: 'button', 'aria-label': 'Удалить', onclick: () => { vals.splice(i, 1); draw(); onChange?.(vals); } }, icon('x')))));
    wrap.append(input); if (dl) wrap.append(dl);
  };
  const commit = () => {
    const parts = input.value.split(/[,;]/).map(transform).filter(Boolean);
    let ch = false;
    for (const p of parts) if (!vals.includes(p) && vals.length < max) { vals.push(p); ch = true; }
    input.value = '';
    if (ch) { draw(); onChange?.(vals); input.focus(); }
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); commit(); }
    else if (e.key === 'Backspace' && !input.value && vals.length) { vals.pop(); draw(); onChange?.(vals); input.focus(); }
  });
  input.addEventListener('blur', commit);
  input.addEventListener('change', commit);
  wrap.addEventListener('click', () => input.focus());
  draw();
  wrap.getValues = () => { commit(); return vals; };
  wrap.setValues = (v) => { vals = [...v]; draw(); };
  return wrap;
}
export function emptyState(emoji, title, text, actions = []) {
  return h('div.empty', h('div.ico', emoji), h('h3', title), text ? h('p', { style: 'max-width:46ch' }, text) : null, actions.length ? h('div.row.wrap', { style: 'justify-content:center' }, actions) : null);
}
export function btn(label, { icon: ic, cls = '', onClick, title, href } = {}) {
  const tag = href ? 'a' : 'button';
  return h(tag + '.btn' + (cls ? '.' + cls.split(' ').join('.') : ''), { onclick: onClick, title, 'aria-label': title || (label ? null : undefined), href, type: href ? undefined : 'button' }, ic ? icon(ic) : null, label ? h('span', label) : null);
}
export function ring(pct, { size = 64, stroke = 7, color = 'var(--primary)', label = '', sub = '' } = {}) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('width', size); svg.setAttribute('height', size); svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.innerHTML = `<circle class="bg" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="${color}" stroke-width="${stroke}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - Math.min(1, Math.max(0, pct)))}" style="transition:stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)"/>`;
  return h('div.ring', { style: { width: size + 'px', height: size + 'px' } }, svg, h('div.c', h('div', h('div', { style: 'font-weight:800;font-size:' + size * 0.24 + 'px' }, label), sub ? h('div.tiny.faint', sub) : null)));
}
export function bar(pct, color) { return h('div.bar', h('i', { style: { width: Math.round(Math.min(1, Math.max(0, pct)) * 100) + '%', ...(color ? { background: color } : {}) } })); }
export function stackBar(parts) { // parts: [{v, color}]
  const total = parts.reduce((a, p) => a + p.v, 0) || 1;
  return h('div.bar.stack-bar', parts.map((p) => h('i', { style: { width: (p.v / total) * 100 + '%', background: p.color }, title: p.label || '' })));
}
export function lvlEl(level) { // 0..4
  return h('span.lvl.l' + level, { title: ['Новое', 'Изучается', 'Знакомое', 'Хорошо знаю', 'Выучено'][level] }, [1, 2, 3, 4].map((i) => h('i' + (i <= level ? '.on' : ''))));
}
export async function copyText(t) { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } }
export function download(blob, name) {
  const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
export function pickFile({ accept = '', multiple = false, capture } = {}) {
  return new Promise((res) => {
    const i = h('input', { type: 'file', accept, multiple, capture, style: 'display:none' });
    i.onchange = () => { res([...i.files]); i.remove(); };
    i.addEventListener('cancel', () => { res([]); i.remove(); });
    document.body.append(i); i.click();
  });
}
export { h, icon, clear, append };
