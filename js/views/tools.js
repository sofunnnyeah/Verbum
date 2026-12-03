// Пакетные инструменты: подбор картинок для слов.
import { h, icon } from '../core/dom.js';
import * as D from '../db/data.js';
import { modal, toast } from '../ui/ui.js';
import { firstImageFor, urlToImage } from '../media/images.js';
import { addImageBlob } from './pickers.js';
import { nWords, sleep } from '../core/util.js';

export function autoImagesDialog(words, after) {
  if (!words.length) { toast('У всех слов уже есть картинки', { type: 'good' }); return; }
  let stop = false; let running = false;
  const bar = h('div.bar', h('i', { style: { width: '0%' } })); const log = h('div.small.muted', 'Для каждого слова будет найдено первое подходящее изображение в Wikipedia / Wikimedia Commons. Потом вы сможете заменить его в редакторе слова.');
  const start = h('button.btn.primary', { onclick: async () => {
    if (running) return; running = true; start.disabled = true; let ok = 0, fail = 0;
    for (let i = 0; i < words.length && !stop; i++) {
      const w = D.getWord(words[i].id); log.textContent = `(${i + 1}/${words.length}) ${w.term}…`;
      try { const r = await firstImageFor(w); if (r) { const b = await urlToImage(r.url); w.images.push(await addImageBlob(b, r.source)); await D.saveWord(w); ok++; } else fail++; } catch { fail++; }
      bar.firstChild.style.width = ((i + 1) / words.length) * 100 + '%'; await sleep(150);
    }
    running = false; log.textContent = `Готово: добавлено картинок — ${ok}, не найдено — ${fail}.`; start.replaceChildren('Закрыть'); start.disabled = false; start.onclick = () => { m.close(); after?.(); };
  } }, icon('image'), 'Начать');
  const m = modal({ title: 'Подбор картинок', onClose: () => { stop = true; after?.(); }, body: h('div.stack', h('div', 'Слов без картинок: ' + words.length), bar, log), actions: [{ label: 'Отмена', ghost: true, onClick: () => { stop = true; } }].concat([]), });
  m.el.querySelector('.mf').prepend(start);
}
