// Медиатека: все картинки и аудио, размер хранилища, удаление неиспользуемых файлов.
import { h, icon, clear } from '../core/dom.js';
import * as D from '../db/data.js';
import { toast, confirmDialog, seg, emptyState, btn, modal } from '../ui/ui.js';
import { pageHead } from './common.js';
import { fmtBytes, fmtDate } from '../core/util.js';
import { navigate } from '../core/router.js';
import { playMedia, stopAll } from '../audio/speech.js';

export function mediaView() {
  const root = h('div'); const body = h('div.stack.l');
  let filter = 'all'; let items = [];
  const owners = () => { const m = new Map(); for (const w of D.words()) { for (const i of w.images || []) { const id = typeof i === 'string' ? i : i.id; if (!m.has(id)) m.set(id, w); } for (const a of w.audio || []) if (!m.has(a.id)) m.set(a.id, w); } return m; };
  async function load() { items = (await D.mediaList()).filter((m) => m.kind !== 'music').sort((a, b) => b.createdAt - a.createdAt); draw(); }
  function draw() {
    clear(body);
    if (!items.length) { body.append(emptyState('🖼️', 'Медиатека пуста', 'Картинки и аудио появятся здесь, когда вы добавите их к словам.')); return; }
    const total = items.reduce((a, x) => a + (x.size || 0), 0); const orphans = items.filter((x) => !x.used); const orphanSize = orphans.reduce((a, x) => a + (x.size || 0), 0);
    const own = owners();
    body.append(h('div.grid.c4',
      h('div.card.stat', h('div.n', items.length), h('div.l', 'файлов')), h('div.card.stat', h('div.n', fmtBytes(total)), h('div.l', 'занято')),
      h('div.card.stat', h('div.n', items.filter((x) => x.kind === 'image').length), h('div.l', 'картинок')), h('div.card.stat', h('div.n', items.filter((x) => x.kind === 'audio').length), h('div.l', 'аудио'))));
    if (orphans.length) body.append(h('div.callout.warn', h('div.row.wrap.between', h('span', `Не привязано ни к одному слову: ${orphans.length} (${fmtBytes(orphanSize)})`), btn('Удалить неиспользуемые', { cls: 'danger', icon: 'trash-2', onClick: async () => { if (await confirmDialog(`Удалить ${orphans.length} неиспользуемых файлов?`, { danger: true, okText: 'Удалить' })) { const n = await D.gcMedia(); toast('Удалено: ' + n, { type: 'good' }); load(); } } }))));
    body.append(seg([['all', 'Все'], ['image', 'Картинки'], ['audio', 'Аудио'], ['orphan', 'Неиспользуемые']], filter, (v) => { filter = v; draw(); }));
    const list = items.filter((x) => filter === 'all' || (filter === 'orphan' ? !x.used : x.kind === filter));
    if (!list.length) { body.append(h('div.muted', 'В этом разделе ничего нет')); return; }
    const grid = h('div.media-grid');
    for (const m of list) {
      const w = own.get(m.id);
      const thumb = m.kind === 'image' ? h('img', { alt: '', loading: 'lazy' }) : h('button.audio-ph', { type: 'button', 'aria-label': 'Воспроизвести', onclick: () => playMedia(m.id) }, icon('play'));
      if (m.kind === 'image') D.mediaURL(m.id, true).then((u) => { thumb.src = u; });
      grid.append(h('div.media-card' + (m.used ? '' : '.orphan'), h('div.mthumb', { onclick: m.kind === 'image' ? async () => { const u = await D.mediaURL(m.id); modal({ title: w ? w.term : 'Картинка', body: h('img', { src: u, alt: '', style: 'max-width:100%;max-height:70vh;display:block;margin:auto;border-radius:12px' }), actions: [{ label: 'Закрыть', primary: true }] }); } : undefined }, thumb),
        h('div.minfo', h('div.small', { style: 'font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis' }, w ? w.term : (m.name || 'без слова')), h('div.tiny.muted', `${fmtBytes(m.size || 0)} · ${fmtDate(m.createdAt)}`)),
        h('div.row', { style: 'gap:2px' }, w ? btn('', { cls: 'ghost icon sm', icon: 'external-link', title: 'Открыть слово', onClick: () => navigate('/word/' + w.id) }) : null,
          btn('', { cls: 'ghost icon sm danger', icon: 'trash-2', title: 'Удалить файл', onClick: async () => { if (!(await confirmDialog(m.used ? 'Файл привязан к слову. Удалить его и оставить слово без него?' : 'Удалить файл?', { danger: true, okText: 'Удалить' }))) return; if (m.used && w) { for (const x of D.words()) { const imgs = (x.images || []).filter((i) => (typeof i === 'string' ? i : i.id) !== m.id); const aud = (x.audio || []).filter((a) => a.id !== m.id); if (imgs.length !== (x.images || []).length || aud.length !== (x.audio || []).length) await D.saveWord({ ...x, images: imgs, audio: aud }); } } await D.deleteMedia(m.id); load(); } }))));
    }
    body.append(grid);
  }
  root.append(pageHead('Медиатека', { sub: 'Картинки и аудио, сохранённые на этом устройстве' }), body);
  load();
  return { el: root, destroy: stopAll };
}
