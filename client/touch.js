import { BTN } from '../shared/constants.js';

/** Left thumb moves, right side looks, buttons do the rest. */
export function setupTouch(input, root) {
  const stick = root.querySelector('.stick'), nub = stick.firstElementChild, R = 52;
  let sid = null, sx = 0, sy = 0, lid = null, lx = 0, ly = 0;
  root.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button[data-btn]');
    if (b) {
      e.preventDefault(); b.setPointerCapture(e.pointerId);
      const bit = BTN[b.dataset.btn]; input.touch.buttons |= bit; input.tapped |= bit; b.classList.add('on');
      const up = () => { input.touch.buttons &= ~bit; b.classList.remove('on'); };
      b.addEventListener('pointerup', up, { once: true }); b.addEventListener('pointercancel', up, { once: true });
      return;
    }
    if (e.clientX < innerWidth * 0.45 && sid === null) {
      sid = e.pointerId; sx = e.clientX; sy = e.clientY; stick.style.left = sx + 'px'; stick.style.top = sy + 'px'; stick.classList.add('on');
    } else if (lid === null) { lid = e.pointerId; lx = e.clientX; ly = e.clientY; }
    root.setPointerCapture(e.pointerId);
  });
  root.addEventListener('pointermove', (e) => {
    if (e.pointerId === sid) {
      let dx = e.clientX - sx, dy = e.clientY - sy; const d = Math.hypot(dx, dy), k = Math.min(1, R / (d || 1)); dx *= k; dy *= k;
      nub.style.transform = `translate(${dx}px,${dy}px)`;
      const dead = d < 8 ? 0 : 1; input.touch.x = (dx / R) * dead; input.touch.y = (-dy / R) * dead;
    } else if (e.pointerId === lid) { input.look(e.clientX - lx, e.clientY - ly, 0.006); lx = e.clientX; ly = e.clientY; }
  });
  const end = (e) => {
    if (e.pointerId === sid) { sid = null; input.touch.x = input.touch.y = 0; nub.style.transform = ''; stick.classList.remove('on'); }
    if (e.pointerId === lid) lid = null;
  };
  root.addEventListener('pointerup', end); root.addEventListener('pointercancel', end);
}
