// trackside.js — tudo o que fica à beira da pista: arquibancadas com torcida,
// placas de patrocínio (inventadas), pneus e brita nas curvas, boxes, balões e árvores variadas.
import * as THREE from 'three';
import { kit } from '../../tempestade/src/models.js';
import { model } from '../../comum/enfeites.js';
import { clearance } from './looks.js';

/** @typedef {{ x: number, z: number, a: number }} Spot */
const rnd = (/** @type {number} */ i, /** @type {number} */ k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
const FRONT = -1; // os modelos olham para -z, que é o lado da pista
const ADS = [['VENTANIA', '#e8372c', '#fff'], ['PNEUS JUCA', '#f5c518', '#111'], ['ÓLEO TURBO', '#1f5fd0', '#fff'], ['CAFÉ BOX', '#f4efe4', '#5a2f12'], ['RÁDIO PISTA', '#101319', '#c8f31d'], ['FREIO BOM', '#168a4a', '#fff'], ['PASTEL DA NANDA', '#ff7a1a', '#fff'], ['TIÃO AUTO', '#5b2bb8', '#fff']];

/** Arquibancada de 24 m, com degraus e cobertura. */
function stand() {
  const K = kit();
  for (let r = 0; r < 6; r++) K.box(r % 2 ? 0x8d929c : 0x9ca1ab, 0, 0.5 + r * 0.3, 1 + r * 1.1, 24, 1 + r * 0.6, 1.1);
  K.box(0x2f5fb4, 0, 0.75, 0.3, 24, 1.1, 0.12).box(0x5c626e, 0, 3.4, 7, 24, 6.8, 0.3).box(0xe9ecf2, 0, 6.9, 3.6, 25, 0.22, 7.6, [0.09, 0, 0]).box(0xe8372c, 0, 6.65, -0.18, 25, 0.5, 0.14);
  for (const x of [-11.6, -3.9, 3.9, 11.6]) K.bar(0x6a717e, [x, 0, 6.7], [x, 7, 6.7], 0.16).bar(0x6a717e, [x, 4, 6.7], [x, 6.6, 0.6], 0.09);
  return K.geometry();
}
/** Boxes: garagens com portão colorido. */
function pits() {
  const K = kit().box(0xd8dce4, 0, 2.2, 4, 40, 4.4, 7).box(0x2a2f3a, 0, 4.6, 3.6, 41, 0.4, 8.4).box(0x9fc4e0, 0, 5.7, 5, 30, 1.8, 5).box(0xe9ecf2, 0, 6.75, 4.8, 32, 0.25, 6.4);
  [0xe8372c, 0x1f5fd0, 0xf5c518, 0x168a4a, 0xff7a1a, 0x5b2bb8, 0x20c0c0].forEach((c, i) => { const x = -17.1 + i * 5.7; K.box(c, x, 3.75, 0.42, 5.2, 0.7, 0.12).box(0x15181f, x, 1.7, 0.45, 4.4, 3.2, 0.1).box(0xfff0c8, x, 3.1, 0.38, 3.6, 0.12, 0.05); });
  return K.geometry();
}
const tyres = () => { const K = kit(); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) K.add(new THREE.TorusGeometry(0.3, 0.14, 5, 12).rotateX(Math.PI / 2).translate(-1.13 + i * 0.75, 0.14 + j * 0.27, 0), j === 2 ? (i % 2 ? 0xe8e8e8 : 0xd92d20) : 0x1a1b1f); return K.geometry(); };
const balloon = (/** @type {number} */ a, /** @type {number} */ b) => { const K = kit(); for (let i = 0; i < 12; i++) K.add(new THREE.SphereGeometry(6, 3, 14, (i / 12) * Math.PI * 2, Math.PI / 6).scale(1, 1.15, 1), i % 2 ? a : b); return K.add(new THREE.ConeGeometry(4.6, 5, 14, 1, true).rotateX(Math.PI).translate(0, -6.6, 0), b).box(0x7a5230, 0, -11.5, 0, 1.8, 1.4, 1.8).bar(0x4a4038, [-0.8, -10.9, 0], [-2, -8.6, 0], 0.05).bar(0x4a4038, [0.8, -10.9, 0], [2, -8.6, 0], 0.05).geometry(); };
/** Fiscal de pista na casinha laranja. */
const marshal = () => kit().box(0xff7a1a, 0, 1.7, 0.9, 2.2, 0.16, 2).box(0xe9ecf2, 0, 0.55, 0, 2.2, 1.1, 0.1).bar(0x6a717e, [-1, 0, 1.7], [-1, 1.7, 1.7], 0.05).bar(0x6a717e, [1, 0, 1.7], [1, 1.7, 1.7], 0.05).bar(0x6a717e, [-1, 0, 0.1], [-1, 1.7, 0.1], 0.05).bar(0x6a717e, [1, 0, 0.1], [1, 1.7, 0.1], 0.05).bar(0xff7a1a, [0, 0.4, 0.6], [0, 1.15, 0.6], 0.2, 0.15).ball(0xffffff, 0, 1.36, 0.6, 0.17).geometry();
/** Canteiro leve: florzinhas de poucas faces. */
const flowers = () => { const K = kit(); for (let i = 0; i < 12; i++) { const a = i * 2.4, r = 0.2 + (i % 5) * 0.2; K.add(new THREE.IcosahedronGeometry(0.1, 0).translate(Math.cos(a) * r, 0.28 + (i % 3) * 0.09, Math.sin(a) * r), 0xffffff); } return K.geometry(); };
/** Placa em pé: painel de 6 m com quatro anúncios numa textura só. */
function board(/** @type {number} */ k) {
  const g = new THREE.PlaneGeometry(6, 1.1), uv = g.attributes.uv; g.rotateY(Math.PI);
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (k + 1 - uv.getY(i)) / ADS.length);
  return g;
}
function adsMap() {
  const cv = document.createElement('canvas'), w = 512, h = 94; cv.width = w; cv.height = h * ADS.length;
  const c = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d'));
  ADS.forEach(([t, bg, fg], i) => { c.fillStyle = bg; c.fillRect(0, i * h, w, h); c.fillStyle = fg; c.globalAlpha = 0.25; c.fillRect(0, i * h + h - 9, w, 9); c.globalAlpha = 1; c.font = "italic 800 64px 'Barlow Condensed', 'Arial Narrow', sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, w / 2, i * h + h / 2 - 1, w - 40); });
  const m = new THREE.CanvasTexture(cv); m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 4; return m;
}

/**
 * Onde cabem as arquibancadas e os boxes, sem invadir outro trecho da pista nem o lago.
 * @param {import('./looks.js').Path & { corners: { start: number, apex: number, end: number, side: number }[] }} T
 * @param {{ x: number, y: number }[]} water @param {(s: number, off: number) => Spot} side @param {boolean} strip reta da arrancada
 */
export function plots(T, water, side, strip) {
  /** @type {{ s: number, off: number, kind: 'stand' | 'pits' }[]} */
  const out = [];
  const fits = (/** @type {number} */ s, /** @type {number} */ off, /** @type {number} */ half) => {
    for (const ds of [-half, 0, half]) for (const o of [off, off + Math.sign(off) * 8]) { const p = side(s, o), a = p.a, x = p.x + Math.cos(a) * ds, z = p.z + Math.sin(a) * ds; if (clearance(T, x, z) < 14.6 || water.some((w) => Math.hypot(w.x - x, w.y - z) < 32)) return false; }
    return !out.some((q) => q.off * off > 0 && Math.abs(q.s - s) < half + 24);
  };
  const put = (/** @type {number} */ s, /** @type {number} */ off, /** @type {'stand' | 'pits'} */ kind) => { if (s > 0 && s < T.length && fits(s, off, kind === 'pits' ? 21 : 13)) out.push({ s, off, kind }); };
  put(38, -16, 'pits'); for (const s of [22, 50, 78]) put(s, 16, 'stand');
  if (strip) for (let s = 120; s < T.length; s += 42) { put(s, 16, 'stand'); put(s, -16, 'stand'); }
  else for (const c of T.corners) { put(c.start - 14, -c.side * 17, 'stand'); put(c.end + 26, -c.side * 17, 'stand'); if (out.length > 20) break; }
  return out;
}

/**
 * @param {THREE.Scene} scene @param {any} T @param {{ x: number, y: number }[]} water
 * @param {(s: number, off: number) => Spot} side @param {import('./looks.js').Look} L @param {boolean} strip
 */
export function trackside(scene, T, water, side, L, strip) {
  const group = new THREE.Group(), o = new THREE.Object3D(), clock = { value: 0 }, tan = new THREE.Color(); scene.add(group);
  const solid = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  /** @param {THREE.BufferGeometry} g @param {{ x: number, y?: number, z: number, a: number, k?: number, c?: number }[]} list @param {THREE.Material} mat @param {boolean} [cast] */
  const field = (g, list, mat = solid, cast = true) => {
    // em pedaços de um trecho da pista: longe ou fora da tela, nem é desenhado
    if (!list.length) return; let from = 0;
    for (let i = 1; i <= list.length; i++) if (i === list.length || Math.hypot(list[i].x - list[from].x, list[i].z - list[from].z) > 110) { patch(g, list.slice(from, i), mat, cast); from = i; }
  };
  /** @type {THREE.InstancedMesh[]} */ const patches = [];
  /** @param {THREE.BufferGeometry} g @param {{ x: number, y?: number, z: number, a: number, k?: number, c?: number }[]} list @param {THREE.Material} mat @param {boolean} cast */
  const patch = (g, list, mat, cast) => {
    const m = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach((p, i) => { o.position.set(p.x, p.y || 0, p.z); o.rotation.set(0, p.a, 0); o.scale.setScalar(p.k || 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (p.c !== undefined) m.setColorAt(i, tan.set(p.c)); });
    m.castShadow = cast; m.receiveShadow = true; m.computeBoundingSphere(); group.add(m); patches.push(m);
  };
  /** na pista em s, olhando para ela */
  const face = (/** @type {number} */ s, /** @type {number} */ off) => { const p = side(s, off); return { x: p.x, z: p.z, a: -p.a + (off * FRONT < 0 ? 0 : Math.PI) }; };
  const places = plots(T, water, side, strip);
  /** @type {{ x: number, y: number, z: number, a: number, k: number, c: number }[]} */
  const crowd = [];
  const SHIRT = [0xe8372c, 0xf5c518, 0x1f5fd0, 0xf4efe4, 0x168a4a, 0xff7a1a, 0xc8f31d, 0xd860a8];
  // cada arquibancada é separada para a câmera só desenhar as que estão à vista
  const seat = stand(), man = new THREE.CapsuleGeometry(0.2, 0.42, 2, 6).translate(0, 0.42, 0), fan = kit().add(man, 0xffffff).ball(0xc98a62, 0, 0.98, 0, 0.17).geometry();
  const cheer = new THREE.MeshLambertMaterial({ vertexColors: true });
  cheer.onBeforeCompile = (s) => { s.uniforms.clock = clock; s.vertexShader = 'uniform float clock;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\ntransformed.y += max(0., sin(clock * 7. + instanceMatrix[3].x * 3.7 + instanceMatrix[3].z * 2.3)) * .22;\n#endif'); };
  places.forEach((q, n) => {
    const f = face(q.s, q.off);
    if (q.kind === 'pits') { field(pits(), [f]); return; }
    field(seat, [f]); crowd.length = 0;
    for (let r = 0; r < 6; r++) for (let i = 0; i < 30; i++) { const id = n * 997 + r * 31 + i; if (rnd(id, 1) < 0.26) continue; const lx = -11.4 + i * 0.78 + rnd(id, 2) * 0.2, lz = 1 + r * 1.1, c = Math.cos(f.a), s = Math.sin(f.a); crowd.push({ x: f.x + lx * c + lz * s, y: 1 + r * 0.6, z: f.z - lx * s + lz * c, a: f.a + Math.PI, k: 0.95 + rnd(id, 3) * 0.2, c: SHIRT[Math.floor(rnd(id, 4) * SHIRT.length)] }); }
    field(fan, crowd, cheer, false);
  });
  const busy = (/** @type {number} */ s, /** @type {number} */ off) => places.some((q) => q.off * off > 0 && Math.abs(q.s - s) < 26);
  // placas presas na mureta
  const ads = new THREE.MeshBasicMaterial({ map: adsMap(), color: L.night ? 0xb0b4c0 : 0xd8d8d8, side: THREE.DoubleSide }), rows = ADS.map(() => /** @type {any[]} */ ([]));
  for (let s = 3, i = 0; s < T.length; s += 6, i++) for (const off of [-11.8, 11.8]) { const zone = T.corners.some((/** @type {any} */ c) => s > c.start - 60 && s < c.end + 30); if (!zone && s > 90 && Math.floor(i / 6) % 3) continue; rows[(i + (off > 0 ? 3 : 0)) % ADS.length].push({ ...face(s, off), y: 0.62 }); }
  rows.forEach((l, k) => field(board(k), l, ads, false));
  // pneus empilhados e setas do lado de fora das curvas
  const wall = [], posts = [], arrows = [];
  for (const c of T.corners) { const out = -c.side; for (let s = c.start; s < c.end + 12; s += 3) wall.push(face(s, out * 11.2)); if (!busy(c.start - 30, out * 14)) posts.push(face(c.start - 30, out * 13.4)); for (let s = c.start + 4; s < c.end; s += 9) arrows.push({ p: face(s, out * 12.6), flip: c.side }); }
  field(tyres(), wall); field(marshal(), posts);
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d')); x.fillStyle = '#e8372c'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#fff'; x.beginPath(); for (const [a, b] of [[14, 6], [32, 6], [52, 32], [32, 58], [14, 58], [34, 32]]) x.lineTo(a, b); x.fill();
  const am = new THREE.CanvasTexture(cv); am.colorSpace = THREE.SRGBColorSpace; const ag = new THREE.PlaneGeometry(1.7, 1.7).translate(0, 2.1, 0);
  // vista da pista, a seta aponta para o lado da curva
  for (const dir of [1, -1]) field(dir > 0 ? ag.clone().rotateY(Math.PI) : ag.clone().scale(-1, 1, 1).rotateY(Math.PI), arrows.filter((q) => q.flip === dir).map((q) => q.p), new THREE.MeshBasicMaterial({ map: am, side: THREE.DoubleSide, color: L.night ? 0xc0c0c0 : 0xf0f0f0 }), false);
  // árvores de copa, arbustos, pedras e capim
  const free = (/** @type {{ x: number, z: number }} */ p, /** @type {number} */ s, /** @type {number} */ off, d = 15) => clearance(T, p.x, p.z) > d && !busy(s, off) && !water.some((w) => Math.hypot(w.x - p.x, w.y - p.z) < 29);
  const mix = /** @type {Record<string, any[]>} */ ({ tree: [], bush: [], rock: [], tuft: [], flowers: [] });
  for (let s = 5, i = 0; s < T.length; s += 7, i++) { const sg = i % 2 ? 1 : -1, n = i * 13; for (const [k, near, far] of /** @type {[string, number, number][]} */ ([[L.snow ? 'rock' : i % 3 ? 'tree' : 'rock', 19, 30], ['bush', 14.5, 14], ['tuft', 13.6, 9], [L.snow || L.night ? 'tuft' : 'flowers', 13.6, 6]])) { const off = sg * (near + rnd(n, near + k.length) * far), p = side(s + rnd(n, 5) * 6, off); if (free(p, s, off, k === 'tree' ? 17 : 13.2) && rnd(n, k.length + 9) < 0.7) mix[k].push({ x: p.x, z: p.z, a: rnd(n, 6) * 6.3, k: (k === 'tree' ? 1.5 : 0.9) + rnd(n, 7) * 0.7, c: k === 'flowers' ? [0xf04468, 0xf8c820, 0xffffff][i % 3] : L.snow ? 0xdfe8f6 : L.night ? 0x7f94a0 : [0xffffff, 0xffe2a8, 0xe8f0c0][i % 3] }); } }
  for (const k in mix) if (mix[k].length) field(k === 'flowers' ? flowers() : model(k).clone(), mix[k], solid, k === 'tree');
  // balões no céu
  /** @type {THREE.Mesh[]} */ const sky = [];
  if (!L.night) [[0xe8372c, 0xf4efe4], [0x1f5fd0, 0xf5c518], [0x168a4a, 0xffffff]].forEach(([a, b], i) => { const p = side((i + 0.6) * Math.min(T.length / 3, 420), (i % 2 ? 1 : -1) * 95), m = new THREE.Mesh(balloon(a, b), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false })); m.position.set(p.x, 48 + i * 9, p.z); group.add(m); sky.push(m); });
  return { group, places, busy, /** @param {number} t @param {THREE.Vector3} eye */ tick(t, eye) { clock.value = t; for (const m of patches) { const b = /** @type {THREE.Sphere} */ (m.boundingSphere); m.visible = b.center.distanceTo(eye) - b.radius < L.far * 0.72; } sky.forEach((m, i) => { m.position.y = 48 + i * 9 + Math.sin(t * 0.3 + i) * 2; m.rotation.y = t * 0.05; }); } };
}
