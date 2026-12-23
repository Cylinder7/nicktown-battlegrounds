import {
  AdditiveBlending, BackSide, BoxGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DirectionalLight, Fog, HemisphereLight,
  Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, PointLight, RepeatWrapping, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace, TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MAP, LAMPS } from '../shared/map.js';

let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function canvas(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = RepeatWrapping; }
  return t;
}
const grain = (base, spots, n, size = 2) => (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) { g.fillStyle = spots[Math.floor(rnd() * spots.length)]; g.fillRect(rnd() * w, rnd() * h, size * (0.5 + rnd()), size * (0.5 + rnd())); }
};
const brick = (base, mortar) => (g, w, h) => {
  g.fillStyle = mortar; g.fillRect(0, 0, w, h);
  const bw = w / 4, bh = h / 8, c = new Color(base);
  for (let y = 0; y < 8; y++) for (let x = -1; x < 4; x++) { const k = 0.82 + rnd() * 0.36; g.fillStyle = `#${c.clone().multiplyScalar(k).getHexString()}`; g.fillRect((x + (y % 2) / 2) * bw + 2, y * bh + 2, bw - 4, bh - 4); }
};
export function signTexture(text, color, font = '92px "Alfa Slab One"', bg = null, w = 1024, h = 220) {
  return canvas(w, h, (g) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    g.font = font; const fit = Math.min(1, (w * 0.92) / g.measureText(text).width); g.font = font.replace(/\d+px/, (s) => parseInt(s) * fit + 'px'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = color; g.shadowBlur = 34; g.fillStyle = color;
    g.fillText(text, w / 2, h / 2 + 6); g.shadowBlur = 0; g.globalAlpha = 0.75; g.fillStyle = '#fff'; g.fillText(text, w / 2, h / 2 + 6);
  });
}

/** Collects pieces per material, then merges them so the whole town is a handful of draws. */
class Kit {
  constructor() { this.m = new Map(); }
  add(mat, geo, x = 0, y = 0, z = 0, ry = 0, rx = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(new Matrix4().makeRotationX(rx)); g.applyMatrix4(new Matrix4().makeRotationY(ry)); g.applyMatrix4(new Matrix4().makeTranslation(x, y, z));
    if (!this.m.has(mat)) this.m.set(mat, []);
    this.m.get(mat).push(g);
  }
  /** A box with its texture laid out in metres. */
  box(mat, b, tile = 0) {
    const w = b.x1 - b.x0, h = b.y1 - b.y0, d = b.z1 - b.z0, g = new BoxGeometry(w, h, d);
    if (tile) {
      const uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
      for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) uv.setXY(f * 4 + i, uv.getX(f * 4 + i) * dims[f][0] / tile, uv.getY(f * 4 + i) * dims[f][1] / tile);
    }
    this.add(mat, g, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
  }
  b(mat, x, y, z, w, h, d, tile) { this.box(mat, { x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2 }, tile); }
  build(scene) {
    for (const [mat, list] of this.m) {
      const m = new Mesh(mergeGeometries(list), mat);
      m.castShadow = !mat.userData.noCast; m.receiveShadow = true; scene.add(m);
    }
  }
}
const std = (color, o = {}) => new MeshStandardMaterial({ color, roughness: 0.9, metalness: 0, ...o });
const glow = (color, k = 1) => { const m = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(k), fog: true }); m.userData.noCast = true; return m; };

export function buildWorld({ low = false } = {}) {
  const scene = new Scene(); scene.fog = new Fog('#1b2340', 45, 130);
  const kit = new Kit(), live = [];
  const T = {
    asphalt: canvas(256, 256, grain('#3a4058', ['#434a63', '#343a50', '#4b526c', '#30364a'], 1800), true),
    paving: canvas(256, 256, (g, w, h) => { grain('#6a7088', ['#737a92', '#626880', '#7b8199'], 900)(g, w, h); g.strokeStyle = '#4c5269'; g.lineWidth = 4; for (let i = 0; i <= 2; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, h); g.moveTo(0, i * 128); g.lineTo(w, i * 128); g.stroke(); } }, true),
    brick: canvas(256, 256, brick('#8b4a3e', '#4a3433'), true),
    block: canvas(256, 256, brick('#6d7791', '#4a5169'), true),
    grass: canvas(256, 256, grain('#2f6b46', ['#35774e', '#2a5f3e', '#3c8357'], 2600, 3), true),
    wood: canvas(128, 128, (g, w, h) => { g.fillStyle = '#9a6d3f'; g.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { g.fillStyle = ['#a57746', '#8f6439', '#9f7142', '#875e35'][i]; g.fillRect(0, i * 32 + 2, w, 28); } g.strokeStyle = '#5f4224'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8); }, true),
  };
  const M = {
    asphalt: std('#fff', { map: T.asphalt }), paving: std('#fff', { map: T.paving }), brick: std('#fff', { map: T.brick }), block: std('#fff', { map: T.block }), grass: std('#fff', { map: T.grass }),
    wood: std('#fff', { map: T.wood }), roof: std('#4a5068'), metal: std('#8992ab', { roughness: 0.45, metalness: 0.5 }), dark: std('#262c42'), white: std('#e8edf7'), amber: std('#ffb547'), teal: std('#2fb8a6'), red: std('#c8443a'),
    court: std('#b8643c'), line: std('#e8edf7'), green: std('#2f6d5d'), stone: std('#9aa1b8'), glass: std('#22304f', { roughness: 0.15, metalness: 0.6 }),
    water: new MeshStandardMaterial({ color: '#2fb8a6', emissive: '#1d8f93', emissiveIntensity: 0.7, roughness: 0.1, transparent: true, opacity: 0.85 }),
    window: glow('#ffcf83', 1.1), neonTeal: glow('#4ff0da', 1.5), neonRed: glow('#ff5a4d', 1.5), lamp: glow('#ffd79a', 2),
  };
  M.grass.userData.noCast = M.asphalt.userData.noCast = M.paving.userData.noCast = M.court.userData.noCast = M.line.userData.noCast = true;

  // --- ground: streets, pavements, court and pitch
  const flat = (mat, x, z, w, d, y, tile = 4) => { const g = new PlaneGeometry(w, d); const uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * d / tile); g.rotateX(-Math.PI / 2); kit.add(mat, g, x, y, z); };
  flat(M.asphalt, 0, 0, 120, 120, 0);
  flat(M.paving, 0, 0, 15, 15, 0.012); flat(M.paving, -19, -19.5, 18, 17, 0.012); flat(M.paving, 19, -19.5, 20, 17, 0.012);
  flat(M.court, -19, 19, 18, 18.6, 0.012); flat(M.grass, 19, 18, 19, 15, 0.012, 5);
  const line = (x, z, w, d) => flat(M.line, x, z, w, d, 0.024);
  for (let i = 0; i < 5; i++) { line(-11 - i * 3.6, 5, 1.8, 0.16); line(11 + i * 3.6, -5, 1.8, 0.16); line(0, 11 + i * 3.6, 0.16, 1.8); line(0, -11 - i * 3.6, 0.16, 1.8); }
  for (const [x, z, w, d] of [[-16, 11, 11, 0.1], [-16, 27, 11, 0.1], [-21.4, 19, 0.1, 16], [-10.6, 19, 0.1, 16], [-16, 19, 11, 0.1]]) line(x, z, w, d);
  for (const [x, z, w, d] of [[19, 11.2, 17, 0.12], [19, 24.2, 17, 0.12], [10.6, 17.7, 0.12, 13], [27.4, 17.7, 0.12, 13], [19, 17.7, 0.12, 13]]) line(x, z, w, d);
  const circle = (x, z, r) => { const g = new TorusGeometry(r, 0.06, 4, 40); g.rotateX(Math.PI / 2); g.scale(1, 0.05, 1); kit.add(M.line, g, x, 0.025, z); };
  circle(-16, 19, 1.8); circle(19, 17.7, 2.2);

  // --- everything you can bump into, dressed by kind
  for (const b of MAP.boxes) {
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, w = b.x1 - b.x0, h = b.y1 - b.y0, d = b.z1 - b.z0;
    switch (b.kind) {
      case 'ground': break;
      case 'fence': {
        const long = w > d, L = Math.max(w, d);
        kit.box(M.block, { ...b, y1: 1 }, 2);
        for (let i = 0; i <= L; i += 3.1) { const o = -L / 2 + i; kit.b(M.metal, long ? cx + o : cx, 1, long ? cz : cz + o, 0.12, 2.6, 0.12); }
        for (const y of [1.4, 2.3, 3.5]) kit.b(M.metal, cx, y, cz, long ? L : 0.06, 0.06, long ? 0.06 : L);
        break;
      }
      case 'fountainRim': kit.box(M.stone, b, 2); break;
      case 'fountainWater': kit.box(M.water, { ...b, y1: b.y1 + 0.2 }); break;
      case 'fountainColumn': kit.add(M.stone, new CylinderGeometry(0.5, 0.75, h, 12), cx, (b.y0 + b.y1) / 2, cz); break;
      case 'fountainTop': kit.add(M.stone, new CylinderGeometry(1.45, 0.8, h, 16), cx, (b.y0 + b.y1) / 2, cz); kit.add(M.water, new CylinderGeometry(1.25, 1.25, 0.06, 16), cx, b.y1, cz); break;
      case 'garage':
        kit.box(M.brick, { ...b, y1: b.y1 - 0.04 }, 2.4); kit.b(M.roof, cx, b.y1 - 0.04, cz, w, 0.04, d);
        for (const x of [-23, -17]) { kit.b(M.metal, x, 0, b.z1 + 0.03, 4.4, 3.2, 0.06); for (let i = 1; i < 6; i++) kit.b(M.dark, x, i * 0.54, b.z1 + 0.07, 4.4, 0.05, 0.03); }
        kit.b(M.amber, cx, 3.55, b.z1 + 0.05, w, 0.16, 0.1);
        break;
      case 'garageLip': kit.box(M.brick, b, 2.4); break;
      case 'hut': kit.box(M.block, b, 2); kit.b(M.dark, cx, b.y0, b.z1 + 0.03, 1, 2, 0.05); kit.b(M.lamp, cx, b.y0 + 2.1, b.z1 + 0.08, 0.5, 0.12, 0.1); break;
      case 'diner':
        kit.box(M.white, { ...b, y1: b.y1 - 0.04 }); kit.b(M.roof, cx, b.y1 - 0.04, cz, w, 0.04, d);
        kit.b(M.teal, cx, 0, cz, w + 0.06, 0.9, d + 0.06); kit.b(M.neonTeal, cx, 3.6, cz, w + 0.12, 0.08, d + 0.12); kit.b(M.neonRed, cx, 3.3, cz, w + 0.12, 0.06, d + 0.12);
        for (let x = b.x0 + 1.6; x < b.x1 - 1; x += 2.6) if (Math.abs(x - cx) > 1) kit.b(M.window, x, 1.1, b.z1 + 0.02, 2, 1.25, 0.05);
        for (let z = b.z0 + 1.6; z < b.z1 - 1; z += 2.6) kit.b(M.window, b.x0 - 0.02, 1.2, z, 0.05, 1.6, 2);
        kit.b(M.red, cx, 0, b.z1 + 0.05, 1.5, 2.3, 0.08); kit.b(M.window, cx, 1.2, b.z1 + 0.1, 1, 0.8, 0.04);
        break;
      case 'awning': for (let i = 0; i < 12; i++) kit.b(i % 2 ? M.white : M.red, b.x0 + 0.5 + i, b.y0, cz, 1, h, d); for (const x of [b.x0 + 0.1, b.x1 - 0.1]) kit.b(M.metal, x, b.y0 - 0.5, b.z0 + 0.4, 0.06, 0.6, 0.8); break;
      case 'dinerSign': {
        kit.box(M.dark, b);
        for (const s of [1, -1]) { const p = new Mesh(new PlaneGeometry(w - 0.2, h - 0.2), new MeshBasicMaterial({ map: signTexture('DINER', '#ff6a5c', '150px "Alfa Slab One"', '#1b2340', 1024, 320) })); p.position.set(cx, (b.y0 + b.y1) / 2, cz + s * (d / 2 + 0.01)); if (s < 0) p.rotation.y = Math.PI; scene.add(p); }
        break;
      }
      case 'crate': kit.box(M.wood, b, w); break;
      case 'vent': kit.box(M.metal, b); kit.b(M.dark, cx, b.y1 - 0.45, cz, w + 0.02, 0.25, d + 0.02); break;
      case 'bleacher': case 'stand': kit.box(M.block, { ...b, y1: b.y1 - 0.06 }, 2); kit.box(b.kind === 'stand' ? M.teal : M.amber, { ...b, y0: b.y1 - 0.06 }); break;
      case 'hoopPost': case 'busPost': case 'goalPost': case 'goalBar': kit.box(b.kind[0] === 'g' ? M.white : M.metal, b); break;
      case 'hoopBoard': {
        kit.box(M.white, b); const s = cz > 19 ? -1 : 1; kit.b(M.red, cx, b.y0 + 0.3, cz + s * 0.11, 0.7, 0.06, 0.02); kit.b(M.red, cx, b.y0 + 0.8, cz + s * 0.11, 0.7, 0.06, 0.02);
        const g = new TorusGeometry(0.3, 0.03, 6, 20); g.rotateX(Math.PI / 2); kit.add(M.red, g, cx, b.y0 + 0.25, cz + s * 0.45); break;
      }
      case 'carBody': {
        const paint = M['car' + b.tint] ??= std(b.tint, { roughness: 0.35, metalness: 0.4 }), lx = w > d;
        kit.box(paint, { ...b, y0: 0.3 });
        for (const s of [-1, 1]) for (const t of [-1, 1]) { const g = new CylinderGeometry(0.36, 0.36, 0.24, 14); g.rotateX(Math.PI / 2); if (!lx) g.rotateY(Math.PI / 2); kit.add(M.dark, g, cx + (lx ? s * w * 0.31 : t * (w / 2 - 0.08)), 0.36, cz + (lx ? t * (d / 2 - 0.08) : s * d * 0.31)); }
        for (const t of [-0.6, 0.6]) { kit.b(M.lamp, lx ? b.x0 : cx + t, 0.6, lx ? cz + t : b.z0, lx ? 0.04 : 0.35, 0.16, lx ? 0.35 : 0.04); kit.b(M.neonRed, lx ? b.x1 : cx + t, 0.6, lx ? cz + t : b.z1, lx ? 0.04 : 0.35, 0.12, lx ? 0.35 : 0.04); }
        break;
      }
      case 'carCab': kit.box(M.glass, { ...b, y1: b.y1 - 0.08 }); kit.box(M['car' + b.tint] ??= std(b.tint, { roughness: 0.35, metalness: 0.4 }), { ...b, y0: b.y1 - 0.08 }); break;
      case 'dumpster': kit.box(M.green, { ...b, y1: b.y1 - 0.12 }); kit.box(M.dark, { ...b, y0: b.y1 - 0.12 }); break;
      case 'bench': kit.box(M.wood, { ...b, y0: b.y1 - 0.12 }, 1.4); for (const s of [-1, 1]) kit.b(M.dark, cx + (w > d ? s * w * 0.35 : 0), 0, cz + (w > d ? 0 : s * d * 0.35), w > d ? 0.12 : 0.6, b.y1 - 0.12, w > d ? 0.6 : 0.12); break;
      case 'busRoof': kit.box(M.teal, b); break;
      case 'busBack': kit.box(M.glass, b); break;
      case 'lamp': kit.add(M.dark, new CylinderGeometry(0.07, 0.13, h, 8), cx, h / 2, cz); kit.b(M.dark, cx, h, cz, 0.7, 0.1, 0.7); kit.add(M.lamp, new SphereGeometry(0.24, 12, 8), cx, h - 0.2, cz); break;
      default: kit.box(M.stone, b);
    }
  }

  // --- pools of lamp light on the ground
  const pool = canvas(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 64); r.addColorStop(0, 'rgba(255,181,71,.55)'); r.addColorStop(0.5, 'rgba(255,170,60,.18)'); r.addColorStop(1, 'rgba(255,160,50,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  const poolMat = new MeshBasicMaterial({ map: pool, transparent: true, blending: AdditiveBlending, depthWrite: false }); poolMat.userData.noCast = true;
  for (const [x, z] of LAMPS) { const g = new CircleGeometry(5.5, 24); g.rotateX(-Math.PI / 2); kit.add(poolMat, g, x, 0.035, z); }

  // --- jump pads
  for (const p of MAP.pads) {
    kit.add(M.dark, new CylinderGeometry(1.05, 1.15, 0.08, 24), p.x, p.y + 0.04, p.z);
    const ring = new Mesh(new TorusGeometry(0.8, 0.07, 8, 32), new MeshBasicMaterial({ color: '#4ff0da' })); ring.rotation.x = Math.PI / 2; ring.position.set(p.x, p.y + 0.12, p.z); scene.add(ring);
    live.push((t) => { const k = (t * 0.9) % 1; ring.position.y = p.y + 0.12 + k * 0.9; ring.scale.setScalar(1 - k * 0.35); ring.material.color.set('#4ff0da').multiplyScalar(1.4 * (1 - k)); });
  }

  // --- signs
  const sign = (text, color, x, y, z, w, h, ry = 0) => { const p = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map: signTexture(text, color), transparent: true, depthWrite: false })); p.position.set(x, y, z); p.rotation.y = ry; scene.add(p); return p; };
  sign('NICKTOWN AUTO', '#ffb547', -19, 4.1, -13.93, 9, 1.5);
  const town = sign('WELCOME TO NICKTOWN', '#4ff0da', 0, 6, -30.2, 20, 2.4); live.push((t) => { town.material.opacity = Math.sin(t * 31) > 0.96 || (t % 7 > 6.8 && Math.sin(t * 60) > 0) ? 0.35 : 1; });

  // --- town beyond the fence
  const far = std('#222b4d'), lit = glow('#ffcf83', 0.75), lit2 = glow('#8fb6ff', 0.5); far.userData.noCast = true;
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + rnd() * 0.08, r = 42 + rnd() * 26, h = 7 + rnd() * 17, w = 6 + rnd() * 6, x = Math.cos(a) * r, z = Math.sin(a) * r;
    kit.b(far, x, 0, z, w, h, w);
    for (let y = 2; y < h - 1.5; y += 2.2) for (const o of [-0.3, 0, 0.3]) if (rnd() < 0.4) { const inX = Math.abs(x) > Math.abs(z), s = inX ? -Math.sign(x) : -Math.sign(z); kit.b(rnd() < 0.75 ? lit : lit2, inX ? x + s * w / 2 : x + o * w, y, inX ? z + o * w : z + s * w / 2, inX ? 0.1 : 1, 1.1, inX ? 1 : 0.1); }
  }
  kit.build(scene);

  // --- sky
  const sky = new Mesh(new SphereGeometry(200, 24, 16), new ShaderMaterial({ side: BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 d;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
      void main(){ vec3 n = normalize(d); float y = clamp(n.y, 0., 1.);
        vec3 c = mix(vec3(.26,.21,.36), vec3(.045,.065,.17), pow(y, .45)); c += vec3(.42,.2,.08) * pow(1. - y, 9.) * .55;
        vec3 g = floor(n * 240.); float s = h(g); c += step(.9978, s) * smoothstep(.1,.4,y) * (.35 + .65 * h(g + 3.));
        float m = dot(n, normalize(vec3(-.45,.62,-.6))); c += smoothstep(.9982,.9986,m) * vec3(.95,.93,.82) + pow(max(m,0.), 90.) * vec3(.2,.24,.38);
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }` })); scene.add(sky);

  // --- light
  scene.add(new HemisphereLight('#a9b9ff', '#54465e', 1.9));
  const moon = new DirectionalLight('#cfdcff', 2.1); moon.position.set(-14, 26, -18); scene.add(moon, moon.target);
  if (!low) {
    moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); const c = moon.shadow.camera; c.left = c.bottom = -20; c.right = c.top = 20; c.far = 80; moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.03;
  }
  for (const [x, y, z, col, k, r] of [[19, 3, -13.5, '#ff8f7a', 60, 16], [0, 3.4, 0, '#4ff0da', 40, 13], [-16, 6, 19, '#ffc26b', 70, 18], [19, 6, 18, '#ffd79a', 60, 18]]) { const l = new PointLight(col, k, r, 1.8); l.position.set(x, y, z); scene.add(l); }

  return {
    scene, sky,
    update(t, p) { for (const f of live) f(t); const s = 40 / 2048 * 4, x = Math.round(p.x / s) * s, z = Math.round(p.z / s) * s; moon.position.set(x - 14, 26, z - 18); moon.target.position.set(x, 0, z); sky.position.set(p.x, 0, p.z); },
  };
}
