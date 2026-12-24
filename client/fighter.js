import { AnimationClip, AnimationMixer, Color, Group, LoopRepeat, NearestFilter, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { MOVES } from '../shared/moves.js';
import { CHARACTERS } from '../shared/characters.js';

const UPPER = /^(UpperTorso|Head|Jaw|(Left|Right)(UpperArm|LowerArm|Hand)|Violin|Bow)/;
const loader = new GLTFLoader();
const cache = new Map();

/** Loads a character once: the model, and every clip split into legs and upper body. */
export function loadCharacter(id) {
  if (!cache.has(id)) {
    const job = loader.loadAsync(`/models/${id}.glb`).then((g) => {
      const clips = {};
      for (const c of g.animations) {
        const isUp = (t) => UPPER.test(t.name) || (id === 'nick' && t.name.startsWith('Ball'));
        clips[c.name] = { dur: c.duration, up: new AnimationClip(c.name + '^', c.duration, c.tracks.filter(isUp)), low: new AnimationClip(c.name + '_', c.duration, c.tracks.filter((t) => !isUp(t))) };
      }
      return { scene: g.scene, clips };
    });
    job.catch(() => cache.delete(id));
    cache.set(id, job);
  }
  return cache.get(id);
}

/** Blends clips on one half of the body. Clip times are set by the game, so moves always match the rules. */
class Layer {
  constructor(mixer, clips, half) { this.mixer = mixer; this.clips = clips; this.half = half; this.on = new Map(); this.cur = null; this.fade = 0.1; }
  set(name, time, fade, loop) {
    if (this.cur !== name) {
      this.cur = name; this.fade = fade;
      if (!this.on.has(name)) {
        const a = this.mixer.clipAction(this.clips[name][this.half]); a.reset(); a.setLoop(LoopRepeat, Infinity); a.play(); a.paused = true;
        this.on.set(name, { a, w: this.on.size ? 0 : 1 });
      }
    }
    const d = this.clips[name].dur;
    this.on.get(name).a.time = loop ? ((time % d) + d) % d : Math.min(Math.max(time, 0), d - 1e-4);
  }
  update(dt) {
    const c = this.on.get(this.cur);
    if (!c) return;
    c.w = Math.min(1, c.w + dt / Math.max(this.fade, 1e-3));
    let rest = 0; for (const [n, o] of this.on) if (n !== this.cur) rest += o.w;
    const k = rest > 0 ? (1 - c.w) / rest : 0;
    for (const [n, o] of this.on) {
      if (n !== this.cur) { o.w *= k; if (o.w < 0.002) { o.a.stop(); this.on.delete(n); continue; } }
      o.a.setEffectiveWeight(o.w);
    }
  }
}

export class Fighter {
  constructor(char, asset) {
    this.char = char; this.root = new Group(); this.model = clone(asset.scene); this.root.add(this.model);
    this.clips = asset.clips; this.mixer = new AnimationMixer(this.model);
    this.up = new Layer(this.mixer, this.clips, 'up'); this.low = new Layer(this.mixer, this.clips, 'low');
    this.rim = { value: new Color(CHARACTERS[char].color) }; this.flash = { value: 0 }; this.flashColor = { value: new Color('#ffffff') };
    this.model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.frustumCulled = false;
      const m = o.material = o.material.clone();
      if (m.map) { m.map.magFilter = m.map.minFilter = NearestFilter; m.map.generateMipmaps = false; m.map.needsUpdate = true; }
      m.metalness = 0.05; m.roughness = 0.75;
      m.onBeforeCompile = (s) => {
        s.uniforms.uRim = this.rim; s.uniforms.uFlash = this.flash; s.uniforms.uFlashC = this.flashColor;
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim; uniform float uFlash; uniform vec3 uFlashC;')
          .replace('#include <opaque_fragment>', 'float rimK = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.5);\noutgoingLight += uRim * rimK * 0.5 + diffuseColor.rgb * 0.16;\noutgoingLight = mix(outgoingLight, uFlashC, uFlash);\n#include <opaque_fragment>');
      };
      this.mat = m; this.skin = o;
    });
    this.head = this.model.getObjectByName('Head'); this.ball = this.model.getObjectByName('Ball');
    this.phase = Math.random() * 10; this.loco = 0; this.freeze = 0; this.ballGone = 0; this.lastAct = null; this.lastActT = 0; this.stunT = 0; this.up_t = 0; this.airT = 0; this.deadT = 0; this.landT = 1; this.alpha = 1;
    this.root.visible = false;
  }
  /** Where a bone is right now, moved `along` metres down its own length. */
  bone(name, along = 0, v = new Vector3()) { const b = (this.bones ??= {})[name] ??= this.model.getObjectByName(name); if (!b) return null; b.updateWorldMatrix(true, false); return v.set(0, along, 0).applyMatrix4(b.matrixWorld); }
  headAt(v = new Vector3()) { return this.head.getWorldPosition(v); }
  hit(color = '#ffffff', k = 0.55) { this.flash.value = k; this.flashColor.value.set(color); this.freeze = 0.055; }

  /** s: { x,y,z,face,vx,vy,vz,act,actT,stun,dead,ground,block,dash,invis,inv,win }. Returns the id of a move that just started. */
  update(dt, s, mine) {
    const r = this.root; r.visible = true; r.position.set(s.x, s.y, s.z); r.rotation.y = s.face;
    this.flash.value *= Math.exp(-dt * 16);
    let started = null;
    if (s.act && (s.act !== this.lastAct || s.actT < this.lastActT - 0.08)) started = s.act;
    this.lastAct = s.act; this.lastActT = s.actT;
    if (this.freeze > 0) { this.freeze -= dt; return started; }

    const speed = Math.hypot(s.vx, s.vz); this.phase += dt;
    const back = s.vx * Math.sin(s.face) + s.vz * Math.cos(s.face) < -0.3 ? -1 : 1;
    const gait = speed > 3 ? 'run' : 'walk';
    this.loco += dt * back * (gait === 'run' ? Math.min(2.1, speed / 4.6) : speed / 1.7);
    if (s.stun !== this.lastStun) { if (this.lastStun === 'down' && !s.stun && !s.dead) this.up_t = 0.4; this.stunT = 0; this.lastStun = s.stun; }
    this.stunT += dt; this.up_t -= dt; this.deadT = s.dead ? this.deadT + dt : 0;
    if (s.ground) { if (this.airT > 0.35) this.landT = 0; this.airT = 0; } else this.airT += dt;
    this.landT += dt;

    let legs = null, legsT = 0, legsLoop = true, fade = 0.12;
    if (this.airT > 0.05 && !s.ground) [legs, legsT] = s.vy > 0.5 ? ['jump', this.phase] : ['fall', this.phase];
    else if (speed > 0.5) { legs = gait; legsT = this.loco; }
    else if (this.landT < 0.2) { legs = 'land'; legsT = this.landT; legsLoop = false; fade = 0.05; }
    else { legs = 'idle'; legsT = this.phase; }
    let up = legs, upT = legsT, upLoop = legsLoop;
    const both = (n, t, loop, f) => { legs = up = n; legsT = upT = t; legsLoop = upLoop = loop; fade = f; };

    const m = s.act && MOVES[s.act];
    if (s.dead) both('ko', this.deadT, false, 0.05);
    else if (s.win) both('win', this.phase, true, 0.2);
    else if (s.stun === 'down') both('down', this.stunT, false, 0.05);
    else if (s.stun === 'hit') both('hit', this.stunT, false, 0.04);
    else if (s.stun) both('stunned', this.phase, true, 0.1);
    else if (s.dash) both('dash', 0.1, false, 0.04);
    else if (m) {
      const c = this.clips[m.anim] ? m.anim : 'punch_r', d = this.clips[c].dur;
      let t = m.slam ? (s.actT > m.dur - m.slam.recover ? d * (0.62 + 0.38 * (s.actT - m.dur + m.slam.recover) / m.slam.recover) : Math.min(d * 0.45, s.actT)) : s.act === 'ult' ? s.actT * 1.2 : (s.actT / m.dur) * d;
      const loop = !!m.lunge && !!m.hits[0]?.t1 && c !== 'slash';
      if (loop) t = s.actT * 1.4;
      if (m.upper && (speed > 0.8 || !s.ground)) { up = c; upT = t; upLoop = loop; fade = 0.05; } else both(c, t, loop, 0.05);
      if (m.proj && s.actT >= m.proj.t) this.ballGone = 0.9;
    } else if (s.block) { up = 'block'; upT = this.phase; upLoop = true; if (speed < 0.5 && s.ground) legs = 'block'; fade = 0.07; }
    else if (this.up_t > 0 && speed < 1) both('getup', (0.4 - this.up_t) * 1.3, false, 0.06);

    this.low.set(legs, legsT, fade, legsLoop); this.up.set(up, upT, fade, upLoop);
    this.low.update(dt); this.up.update(dt); this.mixer.update(dt);
    if (this.ball) { this.ballGone -= dt; const k = this.ballGone > 0 ? 0.001 : 1; this.ball.scale.setScalar(k); }

    const want = s.invis ? (mine ? 0.35 : 0.06) : s.inv && !s.dash && !s.act ? 0.7 : 1;
    this.alpha += (want - this.alpha) * (1 - Math.exp(-dt * 14));
    const solid = this.alpha > 0.98;
    if (this.mat.transparent === solid) { this.mat.transparent = !solid; this.mat.needsUpdate = true; }
    this.mat.opacity = solid ? 1 : this.alpha; this.model.visible = this.alpha > 0.03;
    this.model.traverse((o) => { if (o.isMesh) o.castShadow = this.alpha > 0.5; });
    return started;
  }
  /** Just stand there and pose, for the menu. */
  pose(dt, clip) { this.root.visible = true; this.phase += dt; this.low.set(clip, this.phase, 0.25, true); this.up.set(clip, this.phase, 0.25, true); this.low.update(dt); this.up.update(dt); this.mixer.update(dt); }
  dispose() { this.root.removeFromParent(); this.mixer.stopAllAction(); this.mat.dispose(); }
}
