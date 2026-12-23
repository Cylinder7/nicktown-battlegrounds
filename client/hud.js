import { CHARACTERS, CHARACTER_IDS } from '../shared/characters.js';
import { MOVES } from '../shared/moves.js';
import { KOS_TO_WIN, MOVE, GUARD } from '../shared/constants.js';

const $ = (id) => document.getElementById(id);
export const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const set = (e, k, v) => { if (e['_' + k] !== v) { e['_' + k] = v; if (k === 'text') e.textContent = v; else if (k === 'show') e.hidden = !v; else e.style.setProperty(k, v); } };

export function picks(root, onPick) {
  root.replaceChildren(...CHARACTER_IDS.map((id) => { const b = el('button', { type: 'button', textContent: CHARACTERS[id].name, onclick: () => onPick(id) }); b.style.setProperty('--c', CHARACTERS[id].color); b.dataset.id = id; return b; }));
  return (cur) => { for (const b of root.children) b.setAttribute('aria-pressed', b.dataset.id === cur); };
}

export class Hud {
  constructor() {
    this.tags = new Map(); this.nums = [];
    this.sk = ['Dash', '1', '2', 'Jumpscare'].map((n, i) => { const k = el('kbd', { textContent: ['Q', 'E', 'R', 'G'][i] }), s = el('span', { textContent: n }), t = el('em'), d = el('div', { className: 'sk' + (i === 3 ? ' u' : '') }, k, s, t); $('skills').append(d); return { d, s, t }; });
    [this.hpGhost, this.hpFill, this.hpText] = $('hp').children;
    this.hpText.append(el('b'), el('b')); for (const b of this.hpText.children) b.style.cssText = 'position:static;background:none';
  }
  me(p) {
    const C = CHARACTERS[p.char], f = Math.max(0, p.hp / C.hp);
    set(this.hpFill, 'transform', `scaleX(${f.toFixed(3)})`); set(this.hpGhost, 'transform', `scaleX(${f.toFixed(3)})`);
    set(this.hpText.children[0], 'text', C.name); set(this.hpText.children[1], 'text', String(Math.max(0, Math.ceil(p.hp))));
    set($('guard').firstElementChild, 'transform', `scaleX(${(p.guard / GUARD.max).toFixed(2)})`);
    const cds = [[p.dashCd, C.dashCooldown ?? MOVE.dashCooldown, 'Dash'], [p.cd1, MOVES[p.char + 1].cd, C.s1[0]], [p.cd2, MOVES[p.char + 2].cd, C.s2[0]], [100 - p.ult, 100, 'Jumpscare']];
    cds.forEach(([v, max, name], i) => {
      const s = this.sk[i]; set(s.s, 'text', name); set(s.d, '--cd', (v / max).toFixed(3));
      set(s.t, 'text', i === 3 ? (v > 0 ? Math.floor(p.ult) + '%' : 'Ready') : v > 0.05 && i ? v.toFixed(v < 3 ? 1 : 0) : ''); s.d.classList.toggle('ready', v <= 0);
    });
    const T = (c, w, hot) => { const b = document.querySelector('#touch .' + c); b.classList.toggle('wait', w); if (hot !== undefined) b.classList.toggle('hot', hot); };
    T('dsh', p.dashCd > 0); T('s1', p.cd1 > 0); T('s2', p.cd2 > 0); T('ult', p.ult < 100, p.ult >= 100);
    document.body.classList.toggle('low', f < 0.3 && !p.dead);
  }
  tag(id, name, x, y, hp, show) {
    let t = this.tags.get(id);
    if (!t) { t = el('div', { className: 'tag' }, el('span'), el('i')); $('tags').append(t); this.tags.set(id, t); }
    t.seen = true; set(t, 'show', show); if (!show) return;
    set(t.firstChild, 'text', name); set(t, '--hp', Math.round(hp * 100) + '%'); t.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translateY(-100%)`;
  }
  endTags() { for (const [id, t] of this.tags) { if (!t.seen) { t.remove(); this.tags.delete(id); } t.seen = false; } }
  num(text, pos, cls = '') { const e = el('div', { className: 'num ' + cls, textContent: text }); $('nums').append(e); this.nums.push({ e, x: pos.x + (Math.random() - 0.5) * 0.6, y: pos.y, z: pos.z + (Math.random() - 0.5) * 0.6, t: 0 }); }
  moveNums(dt, project) {
    this.nums = this.nums.filter((n) => {
      n.t += dt; if (n.t > 0.8) { n.e.remove(); return false; }
      const s = project(n.x, n.y + 1.2 * (1 - (1 - n.t / 0.8) ** 2), n.z); n.e.style.opacity = s ? Math.min(1, (0.8 - n.t) * 4) : 0; if (s) n.e.style.transform = `translate(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px) translate(-50%,-50%) scale(${1 + Math.max(0, 0.12 - n.t) * 5})`; return true;
    });
  }
  feed(text, mine) { const li = el('li', { textContent: text, className: mine ? 'me' : '' }); $('feed').prepend(li); while ($('feed').children.length > 5) $('feed').lastChild.remove(); setTimeout(() => li.remove(), 5000); }
  toast(text, secs = 1.6) { const t = $('toast'); t.textContent = text; t.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => t.classList.remove('on'), secs * 1000); }
  score(list, me) {
    const top = [...list].sort((a, b) => b.kos - a.kos), mine = list.find((p) => p.id === me), lead = top.find((p) => p.id !== me);
    set($('score'), 'text', mine ? `You ${mine.kos}${lead ? `   ${lead.name} ${lead.kos}` : ''}   First to ${KOS_TO_WIN}` : '');
  }
  board(show, list, me, over, left) {
    const b = $('board'); set(b, 'show', show); b.classList.toggle('over', !!over); if (!show) { this.bk = ''; return; }
    const rows = [...list].sort((a, z) => z.kos - a.kos || a.deaths - z.deaths), w = over && list.find((p) => p.id === over);
    const key = JSON.stringify([rows, over, left]); if (key === this.bk) return; this.bk = key;
    const cell = (t, x) => el(t, { textContent: x });
    b.replaceChildren(el('h2', { textContent: w ? (w.id === me ? 'You win!' : `${w.name} wins`) : 'Scoreboard' }), el('p', { textContent: over ? `Next match in ${left}` : `First to ${KOS_TO_WIN} KOs` }),
      el('table', {}, el('thead', {}, el('tr', {}, cell('th', 'Player'), cell('th', 'Fighter'), cell('th', 'KOs'), cell('th', 'Knocked out'))),
        el('tbody', {}, ...rows.map((p) => el('tr', { className: p.id === me ? 'me' : '' }, cell('td', p.name), cell('td', CHARACTERS[p.char].name), cell('td', p.kos), cell('td', p.deaths))))));
  }
  reset() { for (const t of this.tags.values()) t.remove(); this.tags.clear(); for (const n of this.nums) n.e.remove(); this.nums = []; $('feed').replaceChildren(); $('toast').classList.remove('on'); $('dead').hidden = true; $('board').hidden = true; document.body.classList.remove('low'); }
}
