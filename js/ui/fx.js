// Небольшие визуальные эффекты. Уважают настройку «Анимации».
import { h } from '../core/dom.js';
import { S } from '../core/settings.js';
const COLORS = ['#4153e8', '#e8574a', '#2fc4a8', '#ffc133', '#d6407f', '#8b5cf6'];
export function confetti(n = 46, { x = 0.5, y = 0.35 } = {}) {
  if (S.motion === 'off') return;
  const count = S.motion === 'soft' ? Math.round(n / 3) : n;
  const box = h('div.confetti'); document.body.append(box);
  const W = innerWidth, H = innerHeight;
  for (let i = 0; i < count; i++) {
    const p = h('i', { style: { left: x * W + 'px', top: y * H + 'px', background: COLORS[i % COLORS.length] } }); box.append(p);
    const ang = (Math.random() * 160 + 10) * Math.PI / 180 + Math.PI; const v = 180 + Math.random() * 380; const dx = Math.cos(ang) * v, dy = Math.sin(ang) * v;
    p.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: `translate(${dx}px,${dy}px) rotate(${Math.random() * 540}deg)`, opacity: 1, offset: .55 }, { transform: `translate(${dx * 1.15}px,${dy + 360}px) rotate(${Math.random() * 900}deg)`, opacity: 0 }], { duration: 1500 + Math.random() * 700, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' });
  }
  setTimeout(() => box.remove(), 2600);
}
/** Назначить задержки каскадного появления дочерним элементам сетки */
export function stagger(el) { el.classList.add('stagger'); [...el.children].slice(0, 14).forEach((c, i) => c.style.setProperty('--i', i)); return el; }
