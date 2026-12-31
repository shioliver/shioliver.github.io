/* 卡片飞出时的光束和粒子效果 */
export function burst(box: HTMLElement, x: number, y: number, n: number) {
  const ring = document.createElement('div');
  ring.className = 'g-fx-ring';
  ring.style.left = x + 'px';
  ring.style.top = y + 'px';
  box.appendChild(ring);
  ring.animate([{ transform: 'scale(.3)', opacity: 1 }, { transform: 'scale(5)', opacity: 0 }], { duration: 700, easing: 'ease-out' }).finished.then(() => ring.remove(), () => ring.remove());
  for (let k = 0; k < n; k++) {
    const d = document.createElement('div');
    d.className = 'g-fx-dot';
    d.style.left = x + 'px';
    d.style.top = y + 'px';
    box.appendChild(d);
    const a = Math.random() * Math.PI * 2, r = 40 + Math.random() * 110;
    d.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r}px) scale(.2)`, opacity: 0 }], {
      duration: 600 + Math.random() * 500,
      easing: 'cubic-bezier(.1,.7,.3,1)',
    }).finished.then(() => d.remove(), () => d.remove());
  }
}
export function beam(box: HTMLElement, a: { x: number; y: number }, b: { x: number; y: number }) {
  const el = document.createElement('div');
  el.className = 'g-fx-beam';
  const len = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
  el.style.left = a.x + 'px';
  el.style.top = a.y + 'px';
  el.style.width = len + 'px';
  el.style.transform = `rotate(${ang}rad)`;
  box.appendChild(el);
  el.animate([{ clipPath: 'inset(0 100% 0 0)', opacity: 1 }, { clipPath: 'inset(0 0 0 0)', opacity: 1, offset: 0.5 }, { clipPath: 'inset(0 0 0 100%)', opacity: 0 }], {
    duration: 700,
    easing: 'ease-out',
  }).finished.then(() => el.remove(), () => el.remove());
}
