import { AmbientLight, CylinderGeometry, DirectionalLight, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, SpotLight } from 'three';
import { CHARACTERS, CHARACTER_IDS } from '../shared/characters.js';
import { Fighter, loadCharacter } from './fighter.js';
import { settings, save } from './settings.js';
import { el } from './hud.js';
import { play, wake } from './sound.js';
import { Effects } from './effects.js';
import { LOOK } from './show.js';

const $ = (id) => document.getElementById(id), STEP = (Math.PI * 2) / CHARACTER_IDS.length;

/** The fight poster: the seven fighters on a turntable in front of the chosen one's name. */
export class Menu {
  constructor({ onPlay }) {
    this.scene = new Scene(); this.cam = new PerspectiveCamera(30, 1, 0.1, 100); this.table = new Group(); this.scene.add(this.table); this.men = []; this.turn = 0; this.t = 0;
    const key = new SpotLight('#ffe2b8', 190, 40, 0.42, 0.7, 1.7); key.position.set(4.5, 7.5, 11); key.target.position.set(0, 1, 3.2); this.scene.add(key, key.target);
    const rim = new DirectionalLight('#7f9dff', 2.2); rim.position.set(-6, 5, -4); this.scene.add(rim, new AmbientLight('#8c9ad0', 1.3));
    const disc = new Mesh(new CylinderGeometry(4.3, 4.5, 0.22, 64), new MeshStandardMaterial({ color: '#2b3560', roughness: 0.8 })); disc.position.y = -0.12; this.table.add(disc); this.fx = new Effects(this.scene, { low: true });
    CHARACTER_IDS.forEach((id, i) => {
      loadCharacter(id).then((a) => { const f = new Fighter(id, a), th = i * STEP; f.root.position.set(Math.sin(th) * 3.2, 0, Math.cos(th) * 3.2); f.root.rotation.y = th; this.table.add(f.root); this.men[i] = f; }, () => { $('note').textContent = 'Some fighters didn’t load. Refresh the page to try again.'; });
    });
    $('roster').append(...CHARACTER_IDS.map((id) => {
      const b = el('button', { type: 'button', textContent: CHARACTERS[id].name, onclick: () => { wake(); this.pick(id); play('tick'); } });
      b.setAttribute('role', 'radio'); b.style.setProperty('--c', CHARACTERS[id].color); b.dataset.id = id; return b;
    }));
    $('roster').addEventListener('keydown', (e) => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault();
      const n = CHARACTER_IDS[(CHARACTER_IDS.indexOf(settings.char) + d + 7) % 7]; this.pick(n); $('roster').querySelector(`[data-id=${n}]`).focus(); play('tick');
    });
    this.code = new URLSearchParams(location.search).get('room')?.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || '';
    if (this.code) { $('bPlay').textContent = `Join room ${this.code}`; $('bPrivate').textContent = 'Play online'; }
    $('name').value = settings.name;
    const go = (mode, code) => { save({ name: $('name').value.trim() }); wake(); onPlay({ mode, code }); };
    $('play').addEventListener('submit', (e) => { e.preventDefault(); this.code ? go('private', this.code) : go('public'); });
    $('bPrivate').onclick = () => (this.code ? go('public') : go('private')); $('bPractice').onclick = () => go('practice');
    this.pick(CHARACTERS[settings.char] ? settings.char : 'isaac', true);
  }
  pick(id, first) {
    save({ char: id }); const C = CHARACTERS[id], i = CHARACTER_IDS.indexOf(id);
    let d = (-i * STEP - this.turn) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; this.goal = this.turn + d; if (first) this.turn = this.goal; this.i = i; this.cheer = first ? 0 : 1.6; this.look = LOOK[id]; if (!first) this.flare = 0.22;
    document.documentElement.style.setProperty('--mine', C.color);
    const b = $('billing'); b.textContent = C.name; b.style.fontSize = `min(${(150 / Math.max(4.6, C.name.length)).toFixed(1)}vw, 58vh)`; b.classList.remove('swap'); void b.offsetWidth; b.classList.add('swap');
    $('cName').textContent = C.name; $('cTitle').textContent = C.title; $('cPerk').textContent = C.perk + '.';
    const stat = (n, v, f) => { const i2 = el('i'); i2.style.setProperty('--v', Math.round(f * 100) + '%'); return [el('dt', { textContent: n }), el('dd', {}, i2, el('b', { textContent: v }))]; };
    $('cStats').replaceChildren(...stat('Health', C.hp, C.hp / 165), ...stat('Speed', C.speed.toFixed(1), (C.speed - 5) / 3.6));
    $('cMoves').replaceChildren(...[C.s1, C.s2].map(([n, w]) => el('li', {}, el('b', { textContent: n }), el('span', { textContent: `: ${w[0].toLowerCase()}${w.slice(1)}` }))));
    for (const r of $('roster').children) { const on = r.dataset.id === id; r.setAttribute('aria-checked', on); r.tabIndex = on ? 0 : -1; }
  }
  note(t) { $('note').textContent = t; }
  update(dt, w, h) {
    this.t += dt; this.turn += (this.goal - this.turn) * (1 - Math.exp(-dt * 7)); this.table.rotation.y = this.turn; this.cheer -= dt;
    const spot = { x: 0, y: 0.02, z: 3.2 }, [col, core] = this.look, still = !settings.flash; // the chosen fighter glows in their own colour
    if (!still) this.fx.embers({ x: 0, y: 0.5, z: 3.1 }, [col, core], dt * 26, { spread: 1.9, up: 1.1, speed: 0.4, life: 1.8, size: 0.028 });
    if (this.flare > 0 && (this.flare -= dt) <= 0) { this.fx.wave(spot, 2.1, col, { core, life: 0.6 }); if (!still) { this.fx.wall(spot, 0.6, 1.3, 2.4, col, { core, life: 0.7, spin: 3 }); this.fx.sparks({ x: 0, y: 0.4, z: 3.2 }, [col, core], 36, 6, { x: 0, y: 1, z: 0 }, 0.9); } }
    this.fx.update(dt);
    this.men.forEach((f, i) => { if (!f) return; const on = i === this.i; f.pose(dt, on && this.cheer > 0 ? 'win' : 'idle'); if (on) f.root.rotation.y = i * STEP + Math.sin(this.t * 0.5) * 0.35; });
    const tall = w < h, c = this.cam; c.aspect = w / h; c.fov = tall ? 38 : 30; c.position.set(0, tall ? 1.7 : 1.75, tall ? 11.5 : 9.6); c.lookAt(0, tall ? 0.1 : 0.92, 3); c.updateProjectionMatrix();
  }
}
