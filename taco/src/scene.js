// scene.js — o jogo de taco em 3D: quintal, rua, praça e praia, crianças que
// correm e rebatem, e a câmera atrás de quem está jogando. As regras ficam em match.js.
// x do jogo = x da cena; y do jogo = -z da cena; altura = y da cena.
import * as THREE from 'three';
import { bounds } from './venues.js';
import { baseY, IDEAL } from './match.js';
import { stage, look, many, waterMat, land, decal, drawn, wipe, smooth } from '../../comum/cena.js';
import { MODEL, TINT, cache, model } from '../../comum/enfeites.js';
import { kid } from '../../comum/gente.js';
import { kit, paint } from '../../tempestade/src/models.js';
import { surface } from '../../freada/src/effects.js';

const LOOKS = /** @type {Record<string, import('../../comum/cena.js').Look>} */ ({
  quintal: look({ top: 0x4c8cc4, mid: 0xdfd6ae, fog: 0xc9c79a }), rua: look({ mid: 0xe8c9a0, fog: 0xd8b98e, sun: 0xffc890 }),
  praca: look({ top: 0x5890bc, mid: 0xe4d0a4, fog: 0xcdbd8e }), praia: look({ top: 0x3f8fd0, mid: 0xb9d8e0, low: 0xffdca8, hill: 0x7fa3a8, fog: 0xd0d6c6, far: 0.002 }),
});
const SOIL = /** @type {Record<string, [number, number]>} */ ({ grama: [0x4c7a28, 0x7fa642], asfalto: [0x55555a, 0x747276], terra: [0xa0683a, 0xc48e58], areia: [0xdcc088, 0xf4dfae], molhada: [0xa88c5c, 0xc0a270] });
const AROUND = /** @type {Record<string, keyof typeof SOIL>} */ ({ quintal: 'grama', rua: 'asfalto', praca: 'grama', praia: 'areia' });
const WILD = /** @type {Record<string, string[]>} */ ({ quintal: ['tree', 'house', 'tree', 'bush'], rua: ['tree', 'house', 'house'], praca: ['tree', 'tree', 'bush', 'house', 'tree'], praia: ['palm', 'umbrella', 'palm'] });
const M = paint(0.5, 0.15), DULL = paint(0.92, 0), GLASS = new THREE.MeshStandardMaterial({ color: 0x8fc4d8, roughness: 0.08, metalness: 0.3 }), BROKEN = new THREE.MeshStandardMaterial({ color: 0x14181c, roughness: 0.6 });
const rnd = (/** @type {number} */ n) => Math.abs(Math.sin(n * 127.1 + 3.7) * 43758.5) % 1;

/** Obstáculos do campo, no tamanho em que a bola bate neles. @param {import('./venues.js').Obstacle} o */
function thing(o) {
  const k = kit(), r = o.r || 0.5, w = o.w || 1, h = o.h || 1;
  switch (o.id.replace(/\d+$/, '')) {
    case 'vaso': return k.lathe(0xb8583a, [[0.2, 0], [0.3, 0.05], [0.42, 0.42], [0.46, 0.45], [0.46, 0.52], [0.38, 0.52], [0.36, 0.46], [0.02, 0.46]], 18).ball(0x3f7a34, 0, 0.75, 0, 0.42, 0.34, 0.42).ball(0xf04468, 0.2, 0.92, 0.2, 0.09).ball(0xf8c820, -0.22, 0.95, 0.1, 0.09).ball(0xf04468, -0.05, 0.98, -0.24, 0.09).mesh(DULL);
    case 'casinha': return k.box(0xb07840, 0, 0.45, 0, w, 0.9, h).box(0x14100c, 0, 0.36, h / 2 + 0.01, 0.6, 0.66, 0.02).box(0xc03a2c, -w * 0.24, 1.03, 0, w * 0.66, 0.07, h + 0.2, [0, 0, 0.5]).box(0xc03a2c, w * 0.24, 1.03, 0, w * 0.66, 0.07, h + 0.2, [0, 0, -0.5]).ball(0xa06a3a, 0.95, 0.22, 0.7, 0.2, 0.2, 0.3).ball(0xa06a3a, 0.95, 0.42, 1, 0.15).ball(0x1a1210, 0.95, 0.42, 1.15, 0.04).mesh(DULL);
    case 'balde': return k.lathe(0x2f6fc0, [[0.2, 0], [0.22, 0.02], [0.3, 0.4], [0.32, 0.4], [0.32, 0.43], [0.28, 0.42], [0.19, 0.04], [0.02, 0.04]], 18).mesh(M);
    case 'bueiro': { for (let i = 0; i < 5; i++) k.box(0x0c0c0e, -0.24 + i * 0.12, 0.035, 0, 0.06, 0.01, 0.42); return k.bar(0x3c3a38, [0, 0, 0], [0, 0.03, 0], 0.38, 0.38, 20).mesh(M); }
    case 'lata': return k.bar(0x6a665f, [0, 0, 0], [0, 0.95, 0], 0.08).bar(0xc83028, [0, 0.92, 0], [0, 1.24, 0], 0.13, 0.13, 16).bar(0xe8e4dc, [0, 1.02, 0], [0, 1.12, 0], 0.133, 0.133, 16).bar(0x6a665f, [0.24, 0, 0], [0.24, 6.4, 0], 0.09, 0.07).bar(0x6a665f, [0.24, 6.3, 0], [-1.2, 6.6, 0], 0.05).box(0xffe8b0, -1.2, 6.55, 0, 0.5, 0.1, 0.2).mesh(M);
    case 'chafariz': return k.lathe(0xc8c0b0, [[r, 0], [r, 0.5], [r - 0.2, 0.5], [r - 0.2, 0.36], [0.02, 0.36]], 28).lathe(0xd4ccbc, [[0.25, 0.3], [0.16, 0.6], [0.14, 1], [0.7, 1.22], [0.72, 1.28], [0.1, 1.22], [0.08, 1.7], [0.02, 1.75]], 20).mesh(DULL);
    case 'pipoca': { for (const x of [-0.45, 0.45]) k.add(new THREE.TorusGeometry(0.3, 0.035, 8, 20).translate(x, 0.32, 0.52), 0x2a2826).add(new THREE.TorusGeometry(0.3, 0.035, 8, 20).translate(x, 0.32, -0.52), 0x2a2826); for (let i = 0; i < 8; i++) k.box(i % 2 ? 0xf4ece0 : 0xd83028, -w / 2 + (i + 0.5) * w / 8, 2.05, 0, w / 8, 0.12, h + 0.3); for (let i = 0; i < 22; i++) k.ball(0xfff4d0, (rnd(i) - 0.5) * 1, 1.02 + rnd(i + 40) * 0.12, (rnd(i + 80) - 0.5) * 0.7, 0.07); for (const x of [-1, 1]) for (const z of [-1, 1]) k.bar(0xe8c060, [x * 0.62, 0.9, z * 0.42], [x * 0.62, 2, z * 0.42], 0.025); return k.box(0xd83028, 0, 0.72, 0, w, 0.5, h).box(0xf8c820, 0, 0.72, h / 2 + 0.01, w * 0.8, 0.2, 0.02).mesh(M); }
    case 'banco': { for (let i = 0; i < 3; i++) k.box(0xa06a38, 0, 0.44, -0.2 + i * 0.2, w, 0.05, 0.15).box(0xa06a38, 0, 0.6 + i * 0.15, -0.3, w, 0.11, 0.04); for (const x of [-0.9, 0.9]) k.box(0x3a3a3e, x, 0.22, 0, 0.08, 0.44, 0.5).box(0x3a3a3e, x, 0.7, -0.33, 0.07, 0.6, 0.05); return k.mesh(DULL); }
    case 'cooler': return k.box(0xe8f0f4, 0, 0.24, 0, w, 0.48, h).box(0x2f7fc8, 0, 0.53, 0, w + 0.06, 0.1, h + 0.06).bar(0xf4f4f4, [-0.4, 0.62, 0], [0.4, 0.62, 0], 0.03).mesh(M);
    case 'boia': { for (let i = 0; i < 8; i++) k.add(new THREE.TorusGeometry(0.36, 0.14, 10, 8, Math.PI / 4).rotateZ((i * Math.PI) / 4).rotateX(-Math.PI / 2).translate(0, 0.14, 0), i % 2 ? 0xf4f0e8 : 0xe85a28); return k.mesh(M); }
    default: return null;
  }
}

/** @param {HTMLCanvasElement} canvas @param {number} quality */
export function createScene(canvas, quality) {
  const S = stage(canvas, { sun: [-0.55, 0.62, -0.42], quality }), { scene, camera } = S;
  let world = new THREE.Group(), built = '', W = 1, HH = 1, right = 1;
  /** @type {{ id: string, m: THREE.Mesh }[]} */ let panes = [];
  /** @type {THREE.Object3D[]} */ let cloths = [];
  /** @type {{ x: number, z: number } | null} */ let jet = null;
  const ballMat = new THREE.MeshStandardMaterial({ color: 0xe4f03c, roughness: 0.7, emissive: 0x3a4000 }), ball = new THREE.Mesh(new THREE.SphereGeometry(0.115, 18, 12), ballMat); ball.castShadow = true; scene.add(ball);
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.17, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x100a06, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -12, polygonOffsetUnits: -12 })); scene.add(blob);
  const TR = 14, trail = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff6c0, transparent: true, opacity: 0.28, depthWrite: false }), TR); trail.frustumCulled = false; scene.add(trail);
  /** @type {THREE.Vector3[]} */ let past = [];
  /** @type {THREE.Group[]} */ let goals = [];
  /** @type {{ key: string, k: import('../../comum/gente.js').Kid, x: number, z: number, yaw: number, v: number }[]} */
  const kids = [];
  const person = (/** @type {number} */ i, /** @type {string} */ color, /** @type {boolean} */ bat) => {
    const key = color + bat; let p = kids[i];
    if (!p || p.key !== key) { if (p) wipe(p.k.root); p = kids[i] = { key, k: kid({ shirt: color, bat, shorts: [0x2c3a5c, 0xe8e0d0, 0x3a3a3e, 0x6a4a30][i % 4], skin: [0xd9a074, 0x8a5636, 0xf0c49c, 0xb47a50][i % 4], hair: [0x3a2416, 0x14100e, 0x9a6430, 0x241812][i % 4], cap: i === 1 || i === 2 ? color : null, tall: 1.12 + (i % 2) * 0.06 }), x: 0, z: 0, yaw: 0, v: 0 }; scene.add(p.k.root); }
    return p;
  };

  /** @param {import('./venues.js').Venue} V */
  function build(V) {
    wipe(world, cache); S.clearFloors(); world = new THREE.Group(); scene.add(world); built = V.id; panes = []; cloths = []; jet = null; S.setLook(LOOKS[V.id]);
    const B = bounds(V), sea = V.id === 'praia', street = V.id === 'rua', yard = V.id === 'quintal';
    const out = (/** @type {number} */ x, /** @type {number} */ z) => Math.max(B.x0 - x, x - B.x1, B.y0 + z, -z - B.y1);
    const H = (/** @type {number} */ x, /** @type {number} */ z) => { let y = (Math.sin(x / 23 + z / 41) + Math.sin(z / 21 - x / 33) + 1.6) * 3.5 * smooth((out(x, z) - 26) / 60); if (sea) y = y * smooth((B.x1 - x) / 10) - 3 * smooth((x - B.x1 + 0.6) / 9); return street ? y * smooth((Math.abs(x) - 10) / 45) : y; };
    const col = Object.fromEntries(Object.entries(SOIL).map(([k, v]) => [k, v.map((h) => new THREE.Color(h))])), tmp = new THREE.Color();
    const mix = (/** @type {number} */ x, /** @type {number} */ z) => Math.max(0, Math.min(1, 0.5 + 0.3 * Math.sin(x / 3.1 + Math.sin(z / 4.3) * 2) * Math.cos(z / 3.7) + 0.2 * Math.sin(x * 1.9 + z * 1.3)));
    const gm = surface({ colors: [0xc0c0ba, 0xffffff], n: 512, size: 5, cells: 9, bump: street ? 1.4 : sea ? 2.4 : 3, rough: [0.85, 1], seed: 21, grain: street ? 0.8 : 0.7 });
    world.add(land(S, { x0: B.x0 - 6, x1: B.x1 + 8, z0: -B.y1 - 6, z1: -B.y0 + 6, step: 0.55, H, mat: gm, paint(x, z, y, c) {
      const o = smooth((out(x, z) + 0.3) / 0.8), m = mix(x, z), a = col[V.ground], b = col[AROUND[V.id]]; c.copy(a[0]).lerp(a[1], m); tmp.copy(b[0]).lerp(b[1], m); c.lerp(tmp, o);
      for (const p of V.patches || []) { const d = Math.max(Math.abs(x - p.x) - p.w / 2, Math.abs(z + p.y) - p.h / 2) + Math.sin(x * 1.7 + z) * 0.4; tmp.copy(col[p.ground][0]).lerp(col[p.ground][1], m); c.lerp(tmp, smooth(0.5 - d / 1.6)); }
      if (yard && out(x, z) < 0 && Math.floor((z + 100) / 1.6) % 2) c.multiplyScalar(1.12); // grama cortada em faixas
      if (yard || V.id === 'praca') for (const q of [0, V.L]) { tmp.copy(col.terra[1]); c.lerp(tmp, 0.7 * smooth(1.5 - Math.hypot(x, (z + q) * 0.8) / 1.3)); } // gasto de tanto jogar
    } }));
    // giz: círculos das bases e linha do meio
    const chalk = decal(4, V.L + 4, 48, (c) => { c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 0.07; for (const y of [-V.L / 2, V.L / 2]) { c.beginPath(); c.arc(0, y, 0.7, 0, 7); c.stroke(); } c.setLineDash([0.3, 0.3]); c.beginPath(); c.moveTo(0, 0.7 - V.L / 2); c.lineTo(0, V.L / 2 - 0.7); c.stroke(); c.setLineDash([]); c.beginPath(); c.moveTo(-0.6, 0); c.lineTo(0.6, 0); c.stroke(); }); chalk.position.z = -V.L / 2; world.add(chalk);
    const add = (/** @type {THREE.Object3D} */ o, x = 0, z = 0, a = 0) => { o.position.set(x, 0, z); o.rotation.y = a; o.traverse((q) => { q.castShadow = q.receiveShadow = true; }); world.add(o); return o; };
    if (yard) {
      const bt = drawn(512, (c) => { c.fillStyle = '#cbb8a0'; c.fillRect(0, 0, 512, 512); for (let j = 0; j < 16; j++) for (let i = -1; i < 8; i++) { const v = rnd(i * 7 + j * 31 + 5); c.fillStyle = `hsl(${12 + v * 8} ${46 + v * 12}% ${38 + rnd(i + j * 9) * 14}%)`; c.fillRect(i * 64 + (j % 2) * 32 + 2, j * 32 + 2, 60, 28); } }); bt.wrapS = bt.wrapT = THREE.RepeatWrapping; bt.repeat.set(0.5, 0.5);
      const brick = new THREE.MeshStandardMaterial({ map: bt, bumpMap: bt, bumpScale: 1.5, roughness: 0.95 });
      const wall = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ w, /** @type {number} */ d, /** @type {number} */ h) => { const g = new THREE.BoxGeometry(w, h, d).translate(x, h / 2, z), p = g.attributes.position, uv = g.attributes.uv, n = g.attributes.normal; for (let i = 0; i < p.count; i++) uv.setXY(i, Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i), Math.abs(n.getY(i)) > 0.5 ? p.getZ(i) : p.getY(i)); add(new THREE.Mesh(g, brick)); const k = kit().box(0xe4d8c4, x, h + 0.05, z, w + 0.12, 0.12, d + 0.12); for (let q = -Math.max(w, d) / 2 + 0.6; q < Math.max(w, d) / 2; q += 3.2) k.box(0xb0603c, x + (w > d ? q : 0), h / 2, z + (w > d ? 0 : q), w > d ? 0.34 : w + 0.12, h, w > d ? d + 0.12 : 0.34); add(k.mesh(DULL)); };
      const len = B.y1 - B.y0, mid = -(B.y0 + B.y1) / 2; wall(B.x0 - 0.16, mid, 0.3, len + 0.6, 3.2); wall(B.x1 + 0.16, mid, 0.3, len + 0.6, 3.2); wall(0, -B.y1 - 0.16, V.W, 0.3, 3); wall(0, -B.y0 + 0.16, V.W, 0.3, 1.2);
      const hs = many(model('house'), DULL, [{ x: -6, z: -B.y0 + 4.6, a: Math.PI, k: 1.5 }, { x: 3.5, z: -B.y0 + 4.8, a: Math.PI, k: 1.7 }]); world.add(hs);
      const v = V.obstacles.find((o) => o.id === 'varal');
      if (v?.w) { const k = kit(); for (const s of [-1, 1]) k.bar(0x8a8680, [s * v.w / 2, 0, 0], [s * v.w / 2, 2.35, 0], 0.05).bar(0x8a8680, [s * v.w / 2, 2.3, -0.3], [s * v.w / 2, 2.3, 0.3], 0.03); k.bar(0xf4f4f0, [-v.w / 2, 2.3, 0], [v.w / 2, 2.3, 0], 0.012); add(k.mesh(M), v.x, -v.y);
        for (let i = 0; i < 7; i++) { const g = new THREE.PlaneGeometry(0.85, 0.8 - (i % 3) * 0.12, 6, 4).translate(0, -0.4, 0), c = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: [0xe04038, 0xf4f0e8, 0x3878d0, 0xf8c820, 0x28a050, 0xf4a0b8, 0xf4f0e8][i], side: THREE.DoubleSide, roughness: 0.9 })); add(c, v.x - v.w / 2 + 0.9 + i * 1.36, -v.y); c.position.y = 2.29; cloths.push(c); } }
    }
    if (street) {
      const cols = [0xe8c880, 0x9cc0d4, 0xe0a090, 0xa8c89c, 0xd4b8d8, 0xf0e4cc], wood = [0x2f6a4c, 0x2f5a8a, 0x8a4428, 0x4a3a2a], k = kit();
      for (const s of [-1, 1]) for (let i = 0, y = -B.y1 - 12; y < -B.y0 + 12; i++, y += 8) {
        const x = s * (6.5 + 3), z = y + 4, h = 4 + (i % 3) * 0.35, f = s * 6.5, c = cols[(i * 2 + (s > 0 ? 3 : 0)) % 6], w = wood[(i + (s > 0 ? 1 : 0)) % 4];
        k.box(c, x, h / 2, z, 6, h, 7.9).box(0xd8d0c0, f - s * 0.03, 0.3, z, 0.1, 0.6, 7.9).box(0xf4ece0, f - s * 0.06, h - 0.12, z, 0.2, 0.2, 7.95).box(0xb0523a, x - s * 1.4, h + 0.75, z, 3.6, 0.14, 8.2, [0, 0, s * 0.45]).box(0xa04832, x + s * 1.7, h + 0.75, z, 3.6, 0.14, 8.2, [0, 0, -s * 0.45]);
        k.box(w, f - s * 0.04, 1.1, z - 2.6, 0.08, 2.2, 1).box(0xf4ece0, f - s * 0.03, 1.15, z - 2.6, 0.06, 2.4, 1.24).box(w, f - s * 0.07, 1.1, z - 2.6, 0.08, 2.1, 0.98);
        if (i % 2) for (let j = 0; j < 9; j++) k.box(0x4a4a4e, f - s * 0.05, 1.05, z + 0.6 + j * 0.28, 0.05, 2.1, 0.07); else if (!V.obstacles.some((o) => o.id.startsWith('janela') && Math.sign(o.x) === s && Math.abs(-o.y - z) < 3.4)) for (const q of [0.4, 2.4]) k.box(0xf4ece0, f - s * 0.03, 1.7, z + q, 0.06, 1.4, 1.3).box(w, f - s * 0.06, 1.7, z + q - 0.3, 0.06, 1.25, 0.56).box(w, f - s * 0.06, 1.7, z + q + 0.3, 0.06, 1.25, 0.56);
      }
      for (const s of [-1, 1]) k.box(0xa8a298, s * 6.3, 0.06, -(B.y0 + B.y1) / 2, 0.4, 0.12, B.y1 - B.y0 + 24);
      add(k.mesh(DULL));
      const line = decal(1.2, B.y1 - B.y0 + 20, 20, (c) => { c.fillStyle = 'rgba(248,208,60,0.75)'; for (let y = -48; y < 48; y += 3) c.fillRect(-0.08, y, 0.16, 1.5); }, 0.015); line.position.z = -(B.y0 + B.y1) / 2; world.add(line);
      const zebra = decal(11, 2.6, 20, (c) => { c.fillStyle = 'rgba(244,240,230,0.7)'; for (let x = -5.2; x < 5.2; x += 1.2) c.fillRect(x, -1.2, 0.6, 2.4); }, 0.016); zebra.position.z = -B.y1 + 5; world.add(zebra);
      const hop = decal(2.4, 5.4, 40, (c) => { c.strokeStyle = 'rgba(255,240,140,0.85)'; c.lineWidth = 0.08; c.fillStyle = 'rgba(255,240,140,0.85)'; c.font = 'bold 0.6px system-ui'; c.textAlign = 'center'; [[0, 2], [0, 1], [-0.5, 0], [0.5, 0], [0, -1], [0, -2]].forEach(([x, y], i) => { c.strokeRect(x - 0.5, y - 0.5, 1, 1); c.fillText(String(i + 1), x, y + 0.2); }); }); hop.position.set(-4, 0.02, -V.L - 5); world.add(hop);
      // bandeirinhas atravessando a rua
      const fl = kit(); for (let j = 0; j < 9; j++) { const z = -B.y1 + 8 + j * 8; for (let i = 0; i < 20; i++) { const t = (i + 0.5) / 20, x = -6.4 + t * 12.8, y = 5.7 - Math.sin(t * Math.PI) * 0.7; fl.add(new THREE.ConeGeometry(0.19, 0.36, 3).scale(1, 1, 0.1).rotateX(Math.PI).translate(x, y - 0.18, z), [0xe04038, 0xf8c820, 0x3878d0, 0x28a050, 0xf4f0e8][(i + j) % 5]); if (i < 19) { const u = (i + 1.5) / 20; fl.bar(0xf4f0e8, [x, y, z], [-6.4 + u * 12.8, 5.7 - Math.sin(u * Math.PI) * 0.7, z], 0.01, 0.01, 3); } } } add(fl.mesh(DULL));
    }
    if (sea) {
      const len = 460, g = new THREE.PlaneGeometry(240, len, 90, 100).rotateX(-Math.PI / 2).translate(B.x1 + 118, -0.28, -V.L / 2), p = g.attributes.position, d = new Float32Array(p.count); for (let i = 0; i < p.count; i++) d[i] = -0.28 - H(p.getX(i), p.getZ(i)); g.setAttribute('depth', new THREE.BufferAttribute(d, 1));
      const m = new THREE.Mesh(g, waterMat(S, { deep: 0x0b6a80, shallow: 0x55c2b4, sky: LOOKS.praia.mid, fog: LOOKS.praia.fog }, 0.6)); m.frustumCulled = false; m.renderOrder = 2; world.add(m);
    }
    if (V.id === 'praca') { const k = kit(); for (const s of [-1, 1]) for (let y = B.y0 + 3; y < B.y1 - 2; y += 9) { const x = s * (B.x1 + 0.9), z = -y; for (let i = 0; i < 3; i++) k.box(0xa06a38, x - s * (0.2 - i * 0.18), 0.46, z, 0.14, 0.05, 2.2); for (const q of [-0.8, 0.8]) k.box(0x3a3a3e, x, 0.22, z + q, 0.5, 0.44, 0.07); k.bar(0x2c3a34, [x, 0, z - 4.5], [x, 3.4, z - 4.5], 0.08, 0.05).ball(0xfff0c8, x, 3.6, z - 4.5, 0.24); } add(k.mesh(DULL)); }
    // obstáculos
    /** @type {Record<string, any[]>} */ const by = {};
    const put = (/** @type {string} */ n, /** @type {number} */ x, /** @type {number} */ z, k = 1, a = rnd(x * 3 + z) * 6.28) => { const c = /** @type {any} */ (TINT)[n]; (by[n] ||= []).push({ x, z, y: H(x, z) - 0.02, a, k, c: c ? c[Math.floor(rnd(x + z * 7) * c.length)] : 0xffffff }); };
    for (const o of V.obstacles) {
      const id = o.id.replace(/\d+$/, '');
      if (id === 'arvore') put('tree', o.x, -o.y, (o.r || 1) / 1.05);
      else if (id === 'carro') put('car', o.x, -o.y, 1.12, Math.PI / 2 * Math.sign(o.x));
      else if (id === 'castelo') put('castle', o.x, -o.y, 0.72, 0.4);
      else if (id === 'guardasol') { put('umbrella', o.x, -o.y, 1.1); add(kit().box(0xf4f0e8, 0, 0.3, 0, 0.7, 0.06, 1.7).box(0x3878d0, 0, 0.34, 0, 0.6, 0.03, 1.5).mesh(DULL), o.x + 0.6, -o.y + 0.4, 0.4); }
      else if (id === 'janela') { const s = Math.sign(o.x), g = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.7, 1.8), GLASS); add(g, s * 6.42, -o.y); g.position.y = 1.95; panes.push({ id: o.id, m: g }); const k = kit(); for (const [y, z, h, d] of [[1.05, 0, 0.1, 2.1], [2.85, 0, 0.1, 2.1], [1.95, -1, 1.9, 0.1], [1.95, 1, 1.9, 0.1], [1.95, 0, 1.8, 0.06], [1.95, 0, 0.06, 1.9]]) k.box(0xf8f4ea, 0, y, z, 0.12, h, d); k.box(0x8a5a34, -s * 0.12, 0.92, 0, 0.3, 0.2, 1.8); for (let i = 0; i < 7; i++) k.ball([0xf04468, 0xf8c820, 0xe080e8][i % 3], -s * 0.14, 1.08, -0.75 + i * 0.25, 0.09); add(k.mesh(DULL), s * 6.42, -o.y); }
      else { const t = thing(o); if (t) add(t, o.x, -o.y); if (id === 'chafariz') { jet = { x: o.x, z: -o.y }; const w = new THREE.Mesh(new THREE.CircleGeometry((o.r || 1) - 0.2, 28).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3f9ab0, roughness: 0.05, metalness: 0.2 })); add(w, o.x, -o.y); w.position.y = 0.42; } }
    }
    // em volta
    const names = WILD[V.id], R = Math.max(V.W, V.L + 2 * V.D) / 2;
    for (let i = 0; i < 210; i++) { const a = i * 2.399, r = R * 0.45 + 5 + 62 * Math.sqrt(i / 210), x = Math.cos(a) * r, z = -V.L / 2 + Math.sin(a) * r * 1.2, n = names[i % names.length], o = out(x, z); if (o < (n === 'house' ? 6 : 2.4) || (sea && x > B.x1 - 4) || (street && Math.abs(x) < 17) || (yard && z > -B.y0 && Math.abs(x) < 12 && o < 12)) continue; put(n, x, z, n === 'house' ? 1.5 : 1.15 + rnd(i) * 0.4, n === 'house' ? Math.atan2(-x, -V.L / 2 - z) : undefined); }
    if (!street) for (let i = 0; i < 150; i++) { const s = i % 2 ? 1 : -1, x = s * (2 + rnd(i) * (V.W / 2 - 2.3)), z = -B.y0 - 1 - rnd(i + 300) * (B.y1 - B.y0 - 2); if (sea) { if (i % 5 === 0) put('shell', x, z, 0.6); } else if (yard ? Math.abs(x) > V.W / 2 - 1.6 || i % 6 === 0 : i % 2 === 0) put(yard && i % 3 === 0 ? 'flowers' : 'tuft', x, z, 0.55); else if (!yard) put('leaf', x, z, 0.7); }
    for (const [n, l] of Object.entries(by)) world.add(many(model(n), MODEL[n][1] ? M : DULL, l, !['leaf', 'shell', 'tuft'].includes(n)));
    // casinhas (os alvos)
    const kind = { quintal: 'garrafa', rua: 'lata', praca: 'tripe', praia: 'garrafa' }[V.id];
    goals = [0, V.L].map((y) => {
      const k = kit(), g = new THREE.Group();
      if (kind === 'garrafa') { k.lathe(0x3fae5c, [[0.02, 0], [0.13, 0.01], [0.145, 0.06], [0.14, 0.2], [0.13, 0.26], [0.145, 0.34], [0.12, 0.42], [0.05, 0.53], [0.05, 0.6], [0.02, 0.6]], 18).bar(0xe04038, [0, 0.59, 0], [0, 0.65, 0], 0.058, 0.058, 14).bar(0xf4f0e8, [0, 0.12, 0], [0, 0.24, 0], 0.147, 0.142, 18); }
      else if (kind === 'lata') k.lathe(0xc83028, [[0.02, 0], [0.17, 0], [0.18, 0.03], [0.175, 0.5], [0.18, 0.53], [0.16, 0.55], [0.02, 0.54]], 22).bar(0xf4ece0, [0, 0.15, 0], [0, 0.38, 0], 0.18, 0.18, 22).ball(0xf8c820, 0, 0.26, 0.15, 0.08, 0.08, 0.05).ball(0xf8c820, 0, 0.26, -0.15, 0.08, 0.08, 0.05);
      else { for (let i = 0; i < 3; i++) { const a = (i * Math.PI * 2) / 3 + 0.5; k.bar(0xb0743c, [Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2], [-Math.cos(a) * 0.05, 0.64, -Math.sin(a) * 0.05], 0.022, 0.018); } k.bar(0xe8d8b0, [0, 0.46, 0], [0, 0.54, 0], 0.05); }
      g.add(k.mesh(M)); g.children[0].castShadow = true; g.position.set(0, 0, -y); world.add(g); return g;
    });
  }
  const eye = new THREE.Vector3(), at = new THREE.Vector3(), E = new THREE.Vector3(0, 9, 14), A = new THREE.Vector3(), dummy = new THREE.Object3D(), tan = new THREE.Color(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  let fresh = true, lastPhase = '', since = 9, spin = 0, wet = 0;

  return {
    setQuality: S.setQuality, info: () => S.renderer.info.render, S,
    reset() { fresh = true; past = []; },
    /** @param {number} w @param {number} h */
    resize(w, h) { W = w; HH = h; camera.fov = w < h ? 56 : 42; S.resize(w, h); },
    /** Mira do arremesso: o dedo no meio da tela mira no meio da casinha. @param {number} px */
    toWorld(px) { return { x: (right * (px - W / 2)) / Math.min(W * 0.33, 230) * 1.2, y: 0 }; },
    /**
     * @param {CanvasRenderingContext2D} c textos por cima @param {import('./match.js').Match} m
     * @param {{ t: number, dt: number, aimX: number | null, ring: boolean, fx: any[], fallen: [number, number], swingAnim: number, dpr: number, idle?: boolean }} o
     */
    render(c, m, o) {
      const V = m.V, dt = o.dt; if (built !== V.id) { build(V); fresh = true; }
      if (m.phase !== lastPhase) { if (m.phase === 'pitch' || (m.phase === 'aim' && lastPhase !== 'pitch')) { since = 0; past = []; } lastPhase = m.phase; } since += dt;
      const tY = baseY(m, m.toward), oY = baseY(m, /** @type {0 | 1} */ (1 - m.toward)), dir = m.toward === 0 ? -1 : 1; // dir: para onde a casinha alvo olha, em z
      // crianças
      const bt = m.teams[m.bat], bw = m.teams[1 - m.bat], run = m.run, kk = run.crossing ? Math.min(1, run.ct / Math.max(0.01, V.L / 4.6 + 0.4)) : 0;
      for (let i = 0; i < 2; i++) {
        const from = (i + run.side) % 2 === 0 ? 0 : V.L, to = from === 0 ? V.L : 0, y = from + (to - from) * kk, x = run.crossing ? (i ? 0.45 : -0.45) : -0.55, p = person(i, bt.color, true), mine = Math.abs(from - tY) < 0.1;
        p.k.root.position.set(x, 0, -y); p.k.root.rotation.y = run.crossing ? (to > from ? Math.PI : 0) : Math.PI / 2;
        p.k.pose(dt, run.crossing ? { v: 4.6 } : m.phase === 'over' ? { cheer: m.winner === m.bat } : { swing: mine && o.swingAnim > 0 ? 1 - o.swingAnim : mine ? -1 : null, side: from === 0 ? 1 : -1 });
      }
      m.fielders.forEach((f, i) => {
        const p = person(2 + i, bw.color, false), z = -f.y, dx = f.x - p.x, dz = z - p.z, v = dt > 0 ? Math.min(7, Math.hypot(dx, dz) / dt) : 0; p.v += (v - p.v) * Math.min(1, dt * 12); p.x = f.x; p.z = z;
        const busy = p.v > 0.5, want = busy ? Math.atan2(dx, dz) : Math.atan2(m.ball.x - f.x, -m.ball.y - z); let turn = want; if (!busy && (m.phase === 'aim' || (m.phase === 'pitch' && i === 0))) turn = i === 0 ? (dir < 0 ? 0 : Math.PI) : (dir < 0 ? Math.PI : 0);
        p.yaw += Math.atan2(Math.sin(turn - p.yaw), Math.cos(turn - p.yaw)) * Math.min(1, dt * 10); p.k.root.position.set(f.x, 0, z); p.k.root.rotation.y = p.yaw;
        p.k.pose(dt, m.phase === 'over' ? { cheer: m.winner !== m.bat } : { v: p.v < 0.3 ? 0 : p.v, throwing: i === 0 && !busy ? (m.phase === 'aim' ? -1 : m.phase === 'pitch' && since < 0.35 ? since / 0.35 : null) : null });
      });
      goals.forEach((g, i) => { g.rotation.x += ((o.fallen[i] ? 1.45 : 0) - g.rotation.x) * Math.min(1, dt * 9); });
      for (const p of panes) p.m.material = m.used.has(p.id) ? BROKEN : GLASS;
      cloths.forEach((q, i) => { q.rotation.x = Math.sin(o.t * 1.7 + i * 0.8) * 0.16 - 0.08; });
      if (jet && S.quality) { wet += dt * 45; tan.set(0xd8f0f8); while (wet > 1) { wet--; S.dust.emit(jet.x, 1.75, jet.z, [(Math.random() - 0.5) * 1.5, 2.2 + Math.random(), (Math.random() - 0.5) * 1.5], tan, 0.09, 0.8); } }
      // bola, rastro e sombra
      const b = m.ball, hold = m.phase === 'aim', bx = hold ? m.fielders[0].x + 0.24 : b.x, by = hold ? 0.95 : Math.max(0.1, b.z + 0.08), bz = hold ? -m.fielders[0].y : -b.y; ball.position.set(bx, by, bz); ball.rotation.x += dt * 9; ball.visible = blob.visible = !o.idle || !hold;
      blob.position.set(bx, 0.03, bz); blob.scale.setScalar(1 + Math.min(2.5, by * 0.25)); blob.material.opacity = 0.5 / (1 + by * 0.25);
      ballMat.color.set(m.pitch.fire && m.phase === 'pitch' ? 0xff8030 : 0xe4f03c); /** @type {THREE.MeshBasicMaterial} */ (trail.material).color.set(m.pitch.fire && m.phase === 'pitch' ? 0xff7020 : 0xfff6c0);
      const fast = Math.hypot(b.vx, b.vy) > 4 && (m.phase === 'pitch' || m.phase === 'play'); if (fast) past.unshift(ball.position.clone()); else past.pop(); past.length = Math.min(past.length, TR);
      for (let i = 0; i < TR; i++) { if (past[i]) { dummy.position.copy(past[i]); dummy.scale.setScalar(1 - i / TR); dummy.updateMatrix(); trail.setMatrixAt(i, dummy.matrix); } else trail.setMatrixAt(i, zero); } trail.instanceMatrix.needsUpdate = true;
      if (fast && b.z < 0.12 && m.phase === 'play' && V.ground !== 'asfalto' && Math.random() < dt * 40) { tan.set(SOIL[V.ground][1]); S.dust.emit(bx, 0.08, bz, [(Math.random() - 0.5), 0.8, (Math.random() - 0.5)], tan, 0.25, 0.5); }
      for (const f of o.fx) if (!f.seen) { f.seen = true; if (f.color === '#f87171') { tan.set(0xd8ecf4); for (let i = 0; i < 26; i++) S.dust.emit(f.x, 0.6 + Math.random() * 1.6, -f.y, [(Math.random() - 0.5) * 5, 1 + Math.random() * 3, (Math.random() - 0.5) * 5], tan, 0.14, 0.9); } else if (/PERFEITA/.test(f.text)) { tan.set(0xfff0a0); for (let i = 0; i < 16; i++) S.dust.emit(bx, by, bz, [(Math.random() - 0.5) * 5, Math.random() * 3, (Math.random() - 0.5) * 5], tan, 0.12, 0.5); } }
      // câmera
      const tall = W < HH; let k = 5;
      if (o.idle) { spin += dt * 0.08; E.set(Math.sin(spin) * 7.5, 4.2, -V.L / 2 + Math.cos(spin) * (V.L / 2 + 5)); A.set(0, 0.6, -V.L / 2); k = 99; }
      else if (m.phase === 'play' || m.phase === 'dead' || m.phase === 'over') {
        const pts = [[b.x, -b.y], [0, 0], [0, -V.L], ...m.fielders.map((f) => [f.x, -f.y])], xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), sg = o.aimX !== null && !o.ring ? dir : -dir;
        const need = Math.max((x1 - x0 + 3) / Math.min(1.1, camera.aspect * 1.06), (z1 - z0) * 0.72 + 2, b.z * 1.6 + 6, 11); A.set((x0 + x1) / 2, 0, (z0 + z1) / 2 + sg * need * 0.1); E.set(A.x * 0.9, need * 0.86, A.z + sg * need * 0.78); k = 3; right = sg > 0 ? 1 : -1;
      } else if (o.aimX !== null && !o.ring) { E.set(-dir * 0.35 * -1, tall ? 2.9 : 2.5, -oY + dir * (tall ? 5.6 : 4.8)); A.set(0, tall ? 0.1 : 0.5, -tY); right = dir > 0 ? 1 : -1; } // atrás de quem arremessa
      else { E.set(0.35, tall ? 3.1 : 2.6, -tY - dir * (tall ? 5 : 4.6)); A.set(0, tall ? 0 : 0.4, -tY + dir * V.L * 0.36); right = dir < 0 ? 1 : -1; } // atrás de quem rebate
      const f = fresh ? 1 : 1 - Math.exp(-dt * k); eye.lerp(E, f); at.lerp(A, f); fresh = false;
      camera.position.copy(eye); camera.lookAt(at); for (const p of kids) if (p) p.k.root.visible = o.idle || p.k.root.position.distanceTo(eye) > 4.6; camera.updateMatrixWorld(); S.draw(dt, at, m.phase === 'play' || o.idle ? 22 : 13);
      // por cima: mira, anel da rebatida e textos
      c.setTransform(o.dpr, 0, 0, o.dpr, 0, 0); c.clearRect(0, 0, W, HH); if (o.idle) return;
      const P = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => S.toScreen(x, y, z), size = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => Math.hypot(P(x + 1, y, z).x - P(x, y, z).x, P(x + 1, y, z).y - P(x, y, z).y);
      if (o.aimX !== null && m.phase === 'aim') {
        const p = P(o.aimX, 0.32, -tY), q = P(0.3, 0.05, -oY + dir * 0.4), s = Math.max(15, size(o.aimX, 0.32, -tY) * 0.34);
        c.setLineDash([7, 8]); c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 3; c.beginPath(); c.moveTo(q.x, q.y); c.lineTo(p.x, p.y + s * 0.6); c.stroke(); c.setLineDash([]);
        for (const [w, col] of /** @type {[number, string][]} */ ([[7, 'rgba(20,14,8,0.55)'], [3.5, '#ffd23c']])) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(p.x, p.y, s, 0, 7); c.moveTo(p.x - s * 1.45, p.y); c.lineTo(p.x - s * 0.5, p.y); c.moveTo(p.x + s * 0.5, p.y); c.lineTo(p.x + s * 1.45, p.y); c.moveTo(p.x, p.y - s * 1.45); c.lineTo(p.x, p.y - s * 0.5); c.moveTo(p.x, p.y + s * 0.5); c.lineTo(p.x, p.y + s * 1.45); c.stroke(); }
      }
      if (o.ring && m.phase === 'pitch') {
        const iy = tY - dir * IDEAL, left = (m.ball.y - iy) * -dir, z = -iy, p = P(m.pitch.contact.x, 0.45, z), s = size(m.pitch.contact.x, 0.45, z), r = Math.max(5, s * (0.42 + Math.max(0, left) * 0.42)), on = Math.abs(left) < 0.5;
        c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 3; c.beginPath(); c.arc(p.x, p.y, s * 0.42, 0, 7); c.stroke(); if (on) { c.fillStyle = 'rgba(74,222,128,0.3)'; c.fill(); }
        c.strokeStyle = on ? '#4ade80' : left > 0 ? '#facc15' : '#f87171'; c.lineWidth = 6; c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.stroke();
      }
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
      for (const q of o.fx) { const p = P(q.x, 1.6 + q.age * 0.9, -q.y); if (!p.front) continue; c.globalAlpha = Math.max(0, 1 - q.age / q.life); c.font = "bold 32px 'Baloo 2', system-ui"; c.lineWidth = 7; c.strokeStyle = '#1a1410'; const x = Math.max(80, Math.min(W - 80, p.x)), y = Math.max(120, Math.min(HH - 210, p.y)); c.strokeText(q.text, x, y); c.fillStyle = q.color || '#fff'; c.fillText(q.text, x, y); c.globalAlpha = 1; }
    },
  };
}
