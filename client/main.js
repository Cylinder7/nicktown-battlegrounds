import '@fontsource/alfa-slab-one/latin-400.css';
import '@fontsource-variable/public-sans/index.css';
import './style.css';
import { ACESFilmicToneMapping, Vector3, WebGLRenderer } from 'three';
import { DT, BTN, RESPAWN_TIME, KOS_TO_WIN } from '../shared/constants.js';
import { CHARACTERS } from '../shared/characters.js';
import { MOVES } from '../shared/moves.js';
import { MAP } from '../shared/map.js';
import { FLAG, decodeCmd, encodeCmd } from '../shared/protocol.js';
import { angleDiff } from '../shared/movement.js';
import { Net } from './net.js';
import { Prediction } from './prediction.js';
import { Input } from './input.js';
import { setupTouch } from './touch.js';
import { ChaseCamera, rayBoxes } from './camera.js';
import { buildWorld } from './world.js';
import { Fighter, loadCharacter } from './fighter.js';
import { Effects } from './effects.js';
import { Hud, picks } from './hud.js';
import { Menu } from './menu.js';
import { settings, save } from './settings.js';
import { play, wake, listen, setVolume } from './sound.js';

const $ = (id) => document.getElementById(id), canvas = $('view');
const solid = MAP.boxes;
const coarse = matchMedia('(pointer: coarse)').matches;

let renderer;
try { renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
catch { $('note').textContent = 'This browser can’t show 3D graphics. Try an up-to-date Chrome, Edge, Firefox or Safari.'; throw new Error('WebGL is not available'); }
renderer.shadowMap.enabled = true; renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
let ratio = Math.min(devicePixelRatio || 1, coarse ? 1.5 : 1.75);

const input = new Input(canvas), hud = new Hud(), cam = new ChaseCamera(solid);
let world = null, fx = null, playing = false, room = null, roster = new Map(), phase = 'fight', winner = 0, phaseEnds = 0;
let pred = null, seq = 0, acc = 0, me = 0, others = [], fighters = new Map(), deadAt = 0, deadBy = '', slowFrames = 0, ultWas = 0;
const menu = new Menu({ onPlay: (m) => start(m) });

// ------------------------------------------------------------------ joining and leaving
const net = new Net({
  welcome(m) {
    room = m; me = m.id; pred = null; seq = 0; acc = 0; deadAt = 0; clearFighters();
    history.replaceState(null, '', m.mode === 'private' ? `?room=${m.code}` : location.pathname);
    if (!playing) enter();
    hud.toast(m.mode === 'practice' ? 'Practice' : m.mode === 'private' ? `Room ${m.code}` : 'Fight!');
    if (m.mode === 'private') setTimeout(() => room === m && hud.feed(input.isTouch ? 'Tap Menu for the room link and bots' : 'Press Esc for the room link and bots'), 600);
  },
  roster(m) {
    const old = roster; roster = new Map(m.p.map((p) => [p.id, p]));
    if (old.size && me) { for (const p of m.p) if (!old.has(p.id) && p.id !== me && !p.bot) hud.feed(`${p.name} joined`); for (const p of old.values()) if (!roster.has(p.id) && !p.bot && p.id !== me) hud.feed(`${p.name} left`); }
    if (m.phase === 'over' && phase !== 'over') play('win'); if (m.phase === 'fight' && phase === 'over') { hud.toast('Fight!'); }
    phase = m.phase; winner = m.winner; phaseEnds = m.ends; $('botN').value = m.p.filter((p) => p.bot).length; hud.score(m.p, me);
  },
  snapshot(m) {
    const mine = roster.get(me); if (!mine) return;
    pred ??= new Prediction(me, mine.char, MAP);
    if (!m.at.has(me)) return;
    const was = pred.p.dead, tp = pred.p.tp; pred.reconcile(m.ack, m.me);
    if (pred.p.tp !== tp) cam.snap();
    if (pred.p.dead && !was) deadAt = net.serverNow;
    if (pred.p.ult >= 100 && ultWas < 100) { play('ready'); hud.toast(input.isTouch ? 'Jumpscare ready' : 'Jumpscare ready: press G', 2); } ultWas = pred.p.ult;
  },
  look(m) { input.yaw = m.yaw; input.pitch = -0.12; },
  e(m) { for (const e of m.l) onEvent(e); },
  lost() { if (playing) hud.toast('Connection lost. Rejoining…', 30); else menu.note('Can’t reach the server. It may be waking up, so this can take a minute…'); },
  error(code) { leave(); menu.note({ full: 'That room is full. Play online instead, or ask for a new link.', badcode: 'That room link isn’t valid. Ask for a new one.', busy: 'The server is full right now. Try again in a minute.' }[code] ?? 'Couldn’t join. Try again.'); },
});
function start({ mode, code }) { menu.note('Joining…'); net.connect({ mode, code, name: settings.name, char: settings.char, bots: 3 }); }
function enter() {
  if (!world) { world = buildWorld({ low: coarse }); fx = new Effects(world.scene); }
  playing = true; document.body.classList.add('playing'); $('menu').hidden = true; $('game').hidden = false; menu.note(''); input.clear(); input.active = true; setTouch(coarse); input.lock();
}
function leave() {
  net.close(); playing = false; me = 0; pred = null; room = null; roster = new Map(); phase = 'fight'; input.active = false; input.clear(); if (document.pointerLockElement) document.exitPointerLock();
  document.body.classList.remove('playing', 'low'); $('menu').hidden = false; $('game').hidden = true; clearFighters(); fx?.clear(); hud.reset(); if ($('pause').open) $('pause').close(); $('bPlay').focus({ preventScroll: true });
  if (!menu.code) history.replaceState(null, '', location.pathname);
}
function clearFighters() { for (const f of fighters.values()) f.f?.dispose(); fighters.clear(); others = []; cam.scare = null; $('scareFx').classList.remove('on'); }

// ------------------------------------------------------------------ what happened
const at = (id) => { if (id === me && pred) return pred.shown ?? pred.p; const o = others.find((p) => p.id === id); return o ?? fighters.get(id)?.last ?? { x: 0, y: -50, z: 0 }; };
const chest = (p) => ({ x: p.x, y: p.y + 1.25, z: p.z });
function onEvent(e) {
  const p = e.id ? at(e.id) : null, f = fighters.get(e.id)?.f, mine = e.id === me || e.by === me, by = e.by ? at(e.by) : null;
  switch (e.e) {
    case 'hit':
      fx.burst(chest(p), e.big ? '#ffb547' : '#fff2d0', e.big ? 18 : 9, e.big ? 9 : 6, e.big ? 0.12 : 0.08); f?.hit(e.id === me ? '#ff5a4d' : '#ffffff');
      if (e.by === me) { const a = fighters.get(me)?.f; if (a) a.freeze = 0.045; hud.num(Math.round(e.d) || 1, chest(p), e.big ? 'big' : ''); } else if (e.id === me) hud.num(Math.round(e.d) || 1, chest(p), 'me');
      play(e.big ? 'bighit' : 'hit', p, mine ? 1 : 0.7); if (mine) cam.shake(e.id === me ? (e.big ? 0.3 : 0.12) : e.big ? 0.16 : 0.05); break;
    case 'blocked': fx.burst(chest(p), '#4ff0da', 7, 5, 0.07); play('block', p); if (mine) hud.num('Blocked', chest(p), 'word'); break;
    case 'guardbreak': fx.burst(chest(p), '#4ff0da', 26, 8, 0.12); fx.ring(p, 1.8, '#4ff0da'); play('break', p); if (mine) { hud.num('Guard broken', chest(p), 'word'); cam.shake(0.2); } break;
    case 'counter': fx.ring(p, 3.2, '#4fce7d', 0.35); play('counter', p); if (mine) hud.num('Weave!', chest(p), 'word'); break;
    case 'slam': fx.ring(p, 4.2, '#ffb547'); fx.burst(p, '#8992ab', 22, 7, 0.16, 0.6); play('slam', p); if (Math.hypot(p.x - cam.cam.position.x, p.z - cam.cam.position.z) < 12) cam.shake(0.25); break;
    case 'poof': fx.burst(chest(e), '#6d8dff', 24, 4, 0.16, 0.5, -2); play('teleport', e); break;
    case 'bounce': play('bounce', e); break;
    case 'spawn': fx.ring(p, 1.6, '#e8edf7'); break;
    case 'scare': {
      play('scream', e.id === me ? null : by, e.id === me ? 1 : 0.9); const a = fighters.get(e.by)?.f;
      if (e.id === me && a) { const v = new Vector3(); cam.scare = { t: 0.95, head: () => a.headAt(v), face: () => a.root.rotation.y, f: a }; $('scareFx').classList.add('on'); setTimeout(() => $('scareFx').classList.remove('on'), 850); }
      break;
    }
    case 'ko': {
      const v = roster.get(e.id), k = roster.get(e.by); fx.burst(chest(p), '#ffb547', 34, 10, 0.15, 0.7); play('ko', p);
      if (v) hud.feed(k ? `${k.id === me ? 'You' : k.name} knocked out ${v.id === me ? 'you' : v.name}` : `${v.id === me ? 'You' : v.name} went down`, mine);
      if (e.by === me) { play('score'); hud.toast(`KO! ${v?.name ?? ''}`, 1.3); } if (e.id === me) { deadBy = k ? `${k.name} knocked you out` : 'You went down'; cam.shake(0.4); }
    }
  }
}
/** Sounds and shapes that go with starting a move. */
function onAct(id, p, act) {
  const c = chest(p), col = CHARACTERS[p.char]?.color ?? '#fff';
  const later = (s, f) => setTimeout(() => playing && f(at(id)), s * 1000);
  switch (act) {
    case 'p1': case 'p2': play('swing', p, 0.7); later(0.08, (q) => fx.arc(q, q.face, 1.5, col, act === 'p1' ? 0.2 : -0.2)); break;
    case 'p3': play('swing', p, 0.8); later(0.1, (q) => fx.arc(q, q.face, 1.5, col, 1.1)); break;
    case 'p4': play('swing', p, 1); later(0.17, (q) => fx.arc(q, q.face, 2, '#ffb547')); break;
    case 'isaac1': play('dash', p); for (const t of [0.08, 0.16, 0.24, 0.32]) later(t, (q) => { fx.ghost(q, col); fx.arc(q, q.face, 1.9, col, 0.25); }); break;
    case 'luke1': later(0.4, (q) => { fx.ring(q, 4.6, '#4f9bd9'); fx.burst(q, '#8992ab', 26, 8, 0.17, 0.6); play('slam', q); }); break;
    case 'luke2': play('charge', p); for (let i = 1; i < 8; i++) later(0.1 + i * 0.08, (q) => fx.ghost(q, col)); break;
    case 'abe1': later(0.22, (q) => play('kickball', q)); break;
    case 'abe2': play('dash', p); for (let i = 0; i < 6; i++) later(i * 0.08, (q) => fx.burst(q, '#b9c2da', 4, 3, 0.12, 0.35)); break;
    case 'nick1': later(0.22, (q) => play('swing', q)); break;
    case 'nick2': play('jump2', p); break;
    case 'valentino1': play('weave', p); fx.ring(p, 1.2, '#4fce7d', 0.6); break;
    case 'valentino2': play('spray', p); for (const t of [0.2, 0.35, 0.5, 0.65]) later(t, (q) => { fx.cone(q, q.face, 5, 2.2, '#8ff0b0'); fx.burst({ x: q.x + Math.sin(q.face) * 1.4, y: q.y + 1.3, z: q.z + Math.cos(q.face) * 1.4 }, '#c9ffd8', 7, 4, 0.08); }); break;
    case 'elliot1': later(0.3, (q) => { play('violin', q); fx.ring(q, 6, '#e0b25a', 0.45); fx.ring(q, 4, '#ffe2a8', 0.55); }); break;
    case 'elliot2': for (let i = 0; i < 6; i++) later(0.12 + i * 0.15, (q) => { play('bow', q); fx.arc(q, q.face, 2.1, col, i % 2 ? 0.5 : -0.5); }); break;
    case 'dele1': play('glitch', p); fx.burst(c, col, 20, 4, 0.13, 0.4, 0); later(0.09, (q) => fx.burst(chest(q), col, 20, 4, 0.13, 0.4, 0)); break;
    case 'dele2': later(0.24, (q) => { play('glitch', q); fx.cone(q, q.face, 5.5, 4, col, 0.35); }); break;
    case 'ult': fx.burst(c, '#c8443a', 20, 5, 0.14, 0.5, 0); play('charge', p, 0.8); break;
  }
}

// ------------------------------------------------------------------ aiming
/** Where to face: at whatever is under the crosshair, nudged toward someone close by. */
function aim(buttons, p) {
  const c = cam.cam.position, d = cam.dir, start = cam.dist + 1;
  let yaw = input.yaw, pitch = input.pitch;
  const attack = buttons & (BTN.ATTACK | BTN.S1 | BTN.S2 | BTN.ULT);
  if (!attack || cam.scare) return [yaw, pitch];
  const ball = buttons & BTN.S1 && (p.char === 'abe' || p.char === 'nick'), h = p.char === 'abe' ? 0.7 : 1.5;
  const far = Math.max(start + 4, rayBoxes(solid, c.x, c.y, c.z, d.x, d.y, d.z, 60)), tx = c.x + d.x * far - p.x, ty = c.y + d.y * far - (p.y + h), tz = c.z + d.z * far - p.z;
  yaw = Math.atan2(tx, tz); pitch = Math.atan2(ty, Math.hypot(tx, tz));
  let best = null, score = 1;
  for (const o of others) {
    if (o.dead || o.invis || o.id === me) continue;
    const dx = o.x - p.x, dz = o.z - p.z, dist = Math.hypot(dx, dz), off = Math.abs(angleDiff(Math.atan2(dx, dz), input.yaw)), reach = ball ? 22 : 4.5, cone = ball ? (input.isTouch ? 0.3 : 0.07) : dist < 2.5 ? 1.2 : 0.7;
    if (dist > reach || off > cone || Math.abs(o.y - p.y) > (ball ? 8 : 2.5)) continue;
    const s = off / cone * 0.6 + dist / reach * 0.4; if (s < score) { score = s; best = { o, dx, dz, dist }; }
  }
  if (best) { yaw = Math.atan2(best.dx, best.dz); pitch = Math.atan2(best.o.y + 1.1 - p.y - h, best.dist); }
  return [yaw, Math.max(-1.5, Math.min(1.5, pitch))];
}

// ------------------------------------------------------------------ the loop
const tmp = new Vector3();
const project = (x, y, z) => { tmp.set(x, y, z).project(cam.cam); return tmp.z > 1 || tmp.z < -1 ? null : [(tmp.x + 1) / 2 * innerWidth, (1 - tmp.y) / 2 * innerHeight]; };
function fighterFor(id, char) {
  let e = fighters.get(id);
  if (e && e.char !== char) { e.f?.dispose(); fighters.delete(id); e = null; }
  if (!e) { e = { char, f: null }; fighters.set(id, e); loadCharacter(char).then((a) => { if (fighters.get(id) === e) { e.f = new Fighter(char, a); world.scene.add(e.f.root); } }, () => {}); }
  return e;
}
const localFx = (p, type, data) => {
  if (type === 'jump' || type === 'jump2') { play(type); if (type === 'jump2') fx.ring(p, 0.9, '#e8edf7', 0.25); }
  else if (type === 'land' && data > 6) { play('land', null, Math.min(1, data / 14)); if (data > 13) { fx.burst(p, '#8992ab', 8, 3, 0.1, 0.3); cam.shake(0.05); } }
  else if (type === 'dash') play('dash'); else if (type === 'pad') play('pad');
};
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const w = innerWidth, h = innerHeight;
  if (canvas._w !== w || canvas._h !== h || canvas._r !== ratio) { canvas._w = w; canvas._h = h; canvas._r = ratio; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); cam.cam.aspect = w / h; cam.cam.updateProjectionMatrix(); }
  if (!playing) { menu.update(dt, w, h); renderer.setClearColor(0, 0); renderer.render(menu.scene, menu.cam); return; }
  // drop the resolution if this device can't keep up
  slowFrames = dt > 0.024 ? slowFrames + 1 : Math.max(0, slowFrames - 0.5); if (slowFrames > 90 && ratio > 0.8) { ratio = Math.max(0.8, ratio * 0.8); slowFrames = 0; }

  others = net.sample().filter((o) => o.id !== me).map((o) => ({ ...o, char: roster.get(o.id)?.char, dead: !!(o.flags & FLAG.DEAD), invis: !!(o.flags & FLAG.INVIS) }));
  if (pred?.ready && me) {
    acc = Math.min(acc + dt, DT * 8);
    pred.others = others.filter((o) => !o.dead);
    while (acc >= DT) {
      acc -= DT;
      const s = phase === 'fight' ? input.sample() : { mx: 0, mz: 0, buttons: 0 };
      const [yaw, pitch] = aim(s.buttons | (pred.p.atkBuf > 0 ? BTN.ATTACK : 0), pred.p);
      const cmd = decodeCmd(encodeCmd({ seq: ++seq, ...s, yaw, pitch, viewTime: net.viewTime }));
      pred.step(cmd, localFx); net.command(cmd);
    }
  }
  const alpha = acc / DT, seen = new Set();
  // me
  if (pred?.ready) {
    const p = pred.p, v = pred.view(alpha, dt); pred.shown = { ...v, face: p.face, char: p.char, id: me };
    const e = fighterFor(me, p.char); seen.add(me);
    if (e.f) {
      const was = e.face ?? p.face; e.face = angleDiff(was + angleDiff(p.face, was) * (1 - Math.exp(-dt * 30)), 0);
      const st = e.f.update(dt, { ...v, face: e.face, vx: p.vx, vy: p.vy, vz: p.vz, act: p.act, actT: p.actT + (p.act ? alpha * DT : 0), stun: p.stun > 0 ? p.stunKind : '', dead: p.dead, ground: p.grounded, block: p.block, dash: p.dashT > 0, invis: p.invis > 0, inv: p.inv > 0, win: phase === 'over' && winner === me }, true);
      if (st) onAct(me, { ...pred.shown }, st);
      if (p.dashT > 0) { e.gt = (e.gt ?? 0) - dt; if (e.gt <= 0) { fx.ghost(pred.shown, CHARACTERS[p.char].color); e.gt = 0.04; } }
      e.f.model.visible = e.f.model.visible && !cam.scare && cam.dist > 0.75;
    }
    cam.update(dt, v, input.yaw, input.pitch, p.dashT > 0 || p.act === 'isaac1' || p.act === 'luke2' || p.act === 'abe2'); listen(v.x, v.z, input.yaw); hud.me(p);
    const left = Math.max(0, Math.ceil(RESPAWN_TIME - (net.serverNow - deadAt))); const showDead = p.dead && phase === 'fight' && net.serverNow - deadAt > 0.9;
    if ($('dead').hidden === showDead) { $('dead').hidden = !showDead; if (showDead) markDead(settings.char); } if (showDead) { $('deadBy').textContent = deadBy; $('deadIn').textContent = left ? `Back in ${left}` : 'Getting up…'; }
  }
  // everyone else
  const c = cam.cam.position;
  for (const o of others) {
    const info = roster.get(o.id); if (!info) continue; seen.add(o.id);
    const e = fighterFor(o.id, info.char); e.last = o; if (!e.f) continue;
    const F = o.flags, ground = !!(F & FLAG.GROUND);
    const st = e.f.update(dt, { ...o, ground, block: !!(F & FLAG.BLOCK), dash: !!(F & FLAG.DASH), inv: !!(F & FLAG.INV), win: phase === 'over' && winner === o.id }, false);
    if (st) onAct(o.id, o, st);
    if (F & FLAG.DASH) { if (!e.dashing) play('dash', o, 0.7); e.gt = (e.gt ?? 0) - dt; if (e.gt <= 0 && !o.invis) { fx.ghost(o, CHARACTERS[info.char].color); e.gt = 0.05; } } e.dashing = !!(F & FLAG.DASH);
    const ty = o.y + CHARACTERS[info.char].height + 0.28, dx = o.x - c.x, dy = ty - c.y, dz = o.z - c.z, d = Math.hypot(dx, dy, dz), s = d < 38 && !o.dead && !o.invis && !cam.scare && project(o.x, ty, o.z);
    const clear = s && rayBoxes(solid, c.x, c.y, c.z, dx / d, dy / d, dz / d, d) >= d - 0.01;
    hud.tag(o.id, info.name, s ? s[0] : 0, s ? s[1] : 0, Math.min(1, o.hp / CHARACTERS[info.char].hp), !!clear);
  }
  hud.endTags();
  const hero = phase === 'over' && fighters.get(winner)?.f;
  if (hero && hero.root.visible) { // the winner gets the closing shot
    const r = hero.root.position, a = hero.root.rotation.y + Math.sin(now / 2600) * 0.35, side = w > 900 ? 1.1 : 0, c2 = cam.cam, d = Math.max(1.2, rayBoxes(solid, r.x, r.y + 1.4, r.z, Math.sin(a), 0.08, Math.cos(a), 4, 0.2));
    c2.position.set(r.x + Math.sin(a) * d, r.y + 1.4 + d * 0.08, r.z + Math.cos(a) * d); c2.lookAt(r.x - Math.cos(a) * side, r.y + 1.15, r.z + Math.sin(a) * side); hero.model.visible = true;
  }
  $('hint').hidden = input.isTouch || input.locked || input.noLock || dlg.open || phase === 'over';
  for (const [id, e] of fighters) if (!seen.has(id)) { e.f?.dispose(); fighters.delete(id); }
  fx.setBalls(net.balls()); fx.update(dt); hud.moveNums(dt, project); world.update(now / 1000, pred?.shown ?? { x: 0, z: 0 });
  hud.board(input.scores || phase === 'over', [...roster.values()], me, phase === 'over' ? winner : 0, Math.max(0, Math.ceil(phaseEnds - net.serverNow)));
  if (!pred?.ready) { cam.cam.position.set(Math.sin(now / 9000) * 22, 12, Math.cos(now / 9000) * 22); cam.cam.lookAt(0, 1, 0); }
  renderer.setClearColor('#1b2340', 1); renderer.render(world.scene, cam.cam);
}

// ------------------------------------------------------------------ the pause menu
const choose = (id) => { save({ char: id }); menu.pick(id); net.send({ t: 'char', char: id }); if (net.join) net.join.char = id; markDead(id); markPause(id); play('tick'); };
const markDead = picks($('deadPicks'), choose), markPause = picks($('pausePicks'), choose), dlg = $('pause');
function openMenu() {
  if (dlg.open) return;
  $('pGame').hidden = !playing; $('pLeave').hidden = !playing; $('pClose').hidden = playing; $('pTitle').textContent = playing ? 'Nicktown Battlegrounds' : 'Settings and controls'; $('help').open = !playing;
  $('pRoom').hidden = room?.mode !== 'private'; $('pBots').hidden = !room || room.mode === 'public'; $('link').value = `${location.origin}/?room=${room?.code ?? ''}`; $('bCopy').textContent = 'Copy link';
  markPause(settings.char); $('sens').value = settings.sens; $('vol').value = settings.volume; $('shake').checked = settings.shake; input.clear(); input.active = false; dlg.showModal();
}
dlg.addEventListener('close', () => { if (playing) { input.active = true; input.lock(); } });
$('pBack').onclick = $('pClose').onclick = () => dlg.close(); $('pLeave').onclick = () => { playing = false; dlg.close(); leave(); }; $('bSettings').onclick = $('tMenu').onclick = openMenu; input.onUnlock = openMenu;
$('sens').oninput = (e) => save({ sens: +e.target.value }); $('vol').oninput = (e) => { save({ volume: +e.target.value }); wake(); setVolume(); }; $('vol').onchange = () => play('tick'); $('shake').onchange = (e) => save({ shake: e.target.checked });
$('bCopy').onclick = async () => { try { await navigator.clipboard.writeText($('link').value); $('bCopy').textContent = 'Copied'; } catch { $('link').select(); $('bCopy').textContent = 'Press Ctrl+C'; } };
const bots = (d) => net.send({ t: 'bots', n: Math.max(0, Math.min(7, Number($('botN').value) + d)) }); $('botLess').onclick = () => bots(-1); $('botMore').onclick = () => bots(1);
$('score').onclick = () => { input.scores = !input.scores; };
input.onKey = (code) => { if (code === 'Escape' && !input.locked) openMenu(); };
function setTouch(on) { input.isTouch = on; document.body.classList.toggle('touch', on); $('touch').hidden = !on; }
setupTouch(input, $('touch'));
addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && playing && !input.isTouch) setTouch(true); if (playing) wake(); });
addEventListener('keydown', wake);

// a small window for automated checks
window.__game = { net, input, get pred() { return pred; }, get others() { return others; }, get phase() { return phase; }, cam, fighters, renderer, KOS_TO_WIN, MOVES, get ratio() { return ratio; } };
requestAnimationFrame(frame);
