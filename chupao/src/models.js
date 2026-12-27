// models.js — máquinas, caminhões, pátio e plantas, feitos de peças em código.
// Máquinas olham para +z; caminhões, para +x.
import * as THREE from 'three';
import { kit, paint } from '../../tempestade/src/models.js';

/** @typedef {ReturnType<typeof kit>} Kit */
const M = paint(0.55, 0.2), DULL = paint(0.9, 0);
const GLASS = new THREE.MeshStandardMaterial({ color: 0x16242c, roughness: 0.08, metalness: 0.7 });
const LAMP = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffe2a8, emissiveIntensity: 2.5 });
const LOADED = new THREE.MeshStandardMaterial({ color: 0xc99a5e, roughness: 1 });
const steel = 0x6f7478, dark = 0x24221f, rubber = 0x1a1917, worn = 0x9a9184;
/** @typedef {(o: { c: number, busy: boolean, t: number, dt: number, depth: number, v: number, turn: number }) => void} Move turn: giro da casa para despejar na esteira; c: ciclo do balde (0 a 1); depth: metros até o fundo; v: velocidade */
/** @param {number} x @param {number} y @param {number} z @param {THREE.Object3D[]} parts */
const joint = (x, y, z, ...parts) => { const g = new THREE.Group(); g.position.set(x, y, z); g.add(...parts); return g; };
/** @param {[number, number, number, number, number, number][]} list [x, y, z, l, a, p] */
const glass = (list) => { const K = kit(); for (const b of list) K.box(0xffffff, ...b); const m = new THREE.Mesh(K.geometry(), GLASS); m.castShadow = true; return m; };

/** Esteira de aço. @param {Kit} K @param {number} x @param {number} len @param {number} h @param {number} w */
function track(K, x, len, h, w) {
  const r = h / 2, half = len / 2 - r;
  K.box(rubber, x, r, 0, w * 0.86, h * 0.86, half * 2);
  for (const z of [-half, half]) K.bar(rubber, [x - w * 0.43, r, z], [x + w * 0.43, r, z], r * 0.88, r * 0.88, 14).bar(steel, [x - w * 0.46, r, z], [x + w * 0.46, r, z], r * 0.4, r * 0.4, 10);
  const n = Math.round(half * 2 / 0.32);
  for (let i = 0; i <= n; i++) { const z = -half + (half * 2 * i) / n; K.box(0x3a3733, x, 0.05, z, w, 0.09, 0.22).box(0x3a3733, x, h - 0.05, z, w, 0.09, 0.22); }
  for (const s of [-1, 1]) for (let i = 1; i < 5; i++) { const a = (i / 5) * Math.PI; K.box(0x3a3733, x, r + Math.cos(a) * (r - 0.03), s * (half + Math.sin(a) * (r - 0.03)), w, 0.09, 0.22, [s * a, 0, 0]); }
  for (let i = 0; i < 4; i++) K.bar(steel, [x - w * 0.45, r * 0.6, -half + (half * 2 * (i + 0.5)) / 4], [x + w * 0.45, r * 0.6, -half + (half * 2 * (i + 0.5)) / 4], r * 0.24, r * 0.24, 8);
}
/** Concha com dentes, abrindo para +z. @param {number} w @param {number} s */
function scoop(w, s) {
  const K = kit();
  K.box(steel, 0, -0.45 * s, -0.42 * s, w, 0.95 * s, 0.09, [0.25, 0, 0]).box(steel, 0, -0.95 * s, 0.02 * s, w, 0.09, 0.95 * s, [0.12, 0, 0]).box(steel, 0, -0.68 * s, -0.42 * s, w, 0.09, 0.5 * s, [0.9, 0, 0]);
  for (const x of [-w / 2, w / 2]) K.box(0x565b5f, x, -0.55 * s, -0.02 * s, 0.07, 0.8 * s, 0.8 * s);
  for (let i = 0; i < 5; i++) K.box(worn, (i / 4 - 0.5) * (w - 0.14), -1.0 * s, 0.56 * s, 0.12, 0.07, 0.3 * s);
  return K.mesh(M);
}
/** Pneu com roda, girando em volta de x ou z. @param {number} r @param {number} w @param {boolean} [side] eixo em z (caminhão) */
function tyre(r, w, side = false) {
  const K = kit(), e = (/** @type {number} */ a) => (side ? [0, 0, a] : [a, 0, 0]);
  K.bar(rubber, e(-w / 2), e(w / 2), r, r, 18).bar(worn, e(-w / 2 - 0.02), e(w / 2 + 0.02), r * 0.52, r * 0.52, 12).bar(dark, e(-w / 2 - 0.05), e(w / 2 + 0.05), r * 0.2, r * 0.2, 8);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, c = Math.cos(a) * r, n = Math.sin(a) * r; if (side) K.box(0x2a2825, c, n, 0, 0.07, 0.12, w, [0, 0, a]); else K.box(0x2a2825, 0, c, n, w, 0.07, 0.12, [a, 0, 0]); }
  return K.mesh(M);
}
/** Cabine com vidros. @param {Kit} K @param {number} color @param {number} x @param {number} y @param {number} z @param {number} s */
function cab(K, color, x, y, z, s = 1) {
  for (const a of [-1, 1]) for (const b of [-1, 1]) K.bar(dark, [x + a * 0.68 * s, y, z + b * 0.78 * s], [x + a * 0.62 * s, y + 1.75 * s, z + b * 0.7 * s], 0.06 * s);
  K.box(color, x, y + 0.2 * s, z, 1.42 * s, 0.42 * s, 1.62 * s).box(color, x, y + 1.82 * s, z, 1.5 * s, 0.14 * s, 1.7 * s).box(0xe08a1c, x, y + 1.97 * s, z - 0.5 * s, 0.2 * s, 0.18 * s, 0.2 * s);
  return glass([[x, y + 1.06 * s, z, 1.26 * s, 1.36 * s, 1.44 * s]]);
}

/** Escavadeira de esteira com lança, braço e concha articulados. @param {number} color @param {number} size */
function digger(color, size) {
  const g = new THREE.Group(), U = kit(), B = kit();
  track(U, -1.45, 4.6, 1, 0.75); track(U, 1.45, 4.6, 1, 0.75); U.box(dark, 0, 0.75, 0, 2.3, 0.5, 2).bar(dark, [0, 0.8, 0], [0, 1.25, 0], 0.95, 0.95, 18);
  B.box(color, 0, 1.75, -0.6, 2.9, 0.95, 3.6).box(color, 0.15, 2.5, -1.35, 2.5, 0.65, 1.9).box(0x2b2926, 0, 1.75, -2.5, 2.8, 1.15, 0.5).box(dark, 0.15, 2.85, -1.35, 1.6, 0.08, 1.3).bar(dark, [1, 2.7, -1.6], [1, 3.5, -1.6], 0.09);
  for (let i = 0; i < 5; i++) B.box(dark, 1.46, 2, -1.7 + i * 0.22, 0.03, 0.5, 0.1);
  const win = cab(B, color, -0.8, 2.15, 0.35);
  const K = kit().bar(color, [0, 0, 0], [0, 2.3, 2], 0.3, 0.36, 4).bar(color, [0, 2.3, 2], [0, 1.9, 4.5], 0.36, 0.2, 4).bar(worn, [0.35, 0.1, 0.7], [0.35, 1.6, 1.7], 0.07).bar(worn, [-0.35, 0.1, 0.7], [-0.35, 1.6, 1.7], 0.07).bar(dark, [0, 2.75, 2], [0, 2.55, 3.6], 0.12);
  const S = kit().bar(color, [0, 0.45, -0.35], [0, -2.5, 0.5], 0.26, 0.16, 4).bar(worn, [0, 0.4, 0.2], [0, -1.5, 0.75], 0.07);
  const bucket = joint(0, -2.5, 0.5, scoop(1.25, 1.15)), stick = joint(0, 1.9, 4.5, S.mesh(M), bucket), boom = joint(0.45, 1.8, 0.9, K.mesh(M), stick), lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.06).translate(-0.8, 4.05, 1.22), LAMP);
  const top = joint(0, 0, 0, B.mesh(M), win, boom, lamp), full = new THREE.Mesh(heap(1.1, 1.1, 0.5).translate(0, -0.35, 0.1), LOADED); bucket.add(full);
  g.add(U.mesh(M), top); g.scale.setScalar(size);
  /** @type {Move} */
  const move = ({ c, turn, busy }) => { const p = Math.sin(c * 6.283 + 0.6), q = Math.sin(c * 6.283 + 2.2); top.rotation.y = turn; full.visible = busy && (c < 0.24 || c > 0.93); boom.rotation.x = 0.1 + p * 0.26; stick.rotation.x = 0.25 - q * 0.45; bucket.rotation.x = -0.25 + q * 0.55 - p * 0.25; };
  return { g, move, slews: true };
}
/** Pá carregadeira. */
function loader() {
  const color = 0xe89a1c, g = new THREE.Group(), K = kit();
  K.box(color, 0, 2, -1.7, 2.2, 1.4, 3).box(dark, 0, 1.3, -0.4, 1.8, 0.7, 5).box(color, 0, 1.6, 1.4, 1.8, 0.8, 1.6).box(dark, 0, 2.1, -3.23, 1.9, 1.1, 0.1).bar(dark, [0.7, 2.6, -2], [0.7, 3.6, -2], 0.1);
  for (const x of [-1.45, 1.45]) for (const z of [-2.2, 1.7]) K.box(color, x, 2.45, z, 0.8, 0.1, 2.2);
  const win = cab(K, color, 0, 2.4, -0.2, 1.1), wheels = [[-1.45, 1.7], [1.45, 1.7], [-1.45, -2.2], [1.45, -2.2]].map(([x, z]) => joint(x, 1.1, z, tyre(1.1, 0.75)));
  const A = kit(); for (const x of [-0.75, 0.75]) A.bar(color, [x, 0, 0], [x, -0.5, 2.6], 0.2, 0.17, 4).bar(worn, [x, -0.7, 0.2], [x, -0.7, 1.6], 0.08);
  const bucket = joint(0, -0.5, 2.6, scoop(3.3, 1.35)), arm = joint(0, 2, 1.7, A.mesh(M), bucket); bucket.children[0].position.y = 0.45;
  g.add(K.mesh(M), win, arm, ...wheels);
  /** @type {Move} */
  const move = ({ c, v, dt }) => { const p = Math.sin(c * 6.283 - 1.57); arm.rotation.x = 0.2 + p * 0.55; arm.rotation.x *= -1; arm.rotation.x += 0.35; bucket.rotation.x = -0.2 - p * 0.5; for (const w of wheels) w.rotation.x += (v * dt) / 1.1; };
  return { g, move };
}
/** Guindaste de arrasto. */
function dragline() {
  const g = new THREE.Group(), K = kit(), c = 0xb23a24;
  const U = kit(); track(U, -2.4, 6.6, 1.2, 1.1); track(U, 2.4, 6.6, 1.2, 1.1); K.bar(dark, [0, 0.9, 0], [0, 1.9, 0], 2.2, 2.2, 22);
  K.box(c, 0, 3.6, -1.6, 5, 3.4, 6.6).box(0x7d2818, 0, 5.4, -1.6, 5.2, 0.2, 6.9).box(dark, 0, 3.2, -5, 4.6, 2.2, 0.5).bar(dark, [1.6, 5.4, -3], [1.6, 6.8, -3], 0.2).bar(c, [-1.4, 5.4, -0.5], [0, 9.4, -1.6], 0.14).bar(c, [1.4, 5.4, -0.5], [0, 9.4, -1.6], 0.14);
  const a = [0, 2.6, 2], tip = [0, 12.4, 14.4], P = (/** @type {number} */ t, /** @type {number} */ x, /** @type {number} */ u) => [x * (1 - t * 0.6), a[1] + (tip[1] - a[1]) * t + u * 0.78, a[2] + (tip[2] - a[2]) * t - u * 0.62];
  for (const x of [-0.8, 0.8]) for (const u of [0, 1]) K.bar(0xd9b04a, P(0, x, u), P(1, x, u * 0.4), 0.1);
  for (let i = 0; i < 9; i++) for (const x of [-0.8, 0.8]) K.bar(0xd9b04a, P(i / 9, x, i % 2), P((i + 1) / 9, x, (i + 1) % 2), 0.055, 0.055, 5);
  K.bar(dark, [0, 9.4, -1.6], tip, 0.05, 0.05, 5);
  const win = cab(K, c, 1.7, 3.2, 2.2, 1.15), b = scoop(2.3, 1.9), rope = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 5).translate(0, 0.5, 0), M), drag = new THREE.Mesh(rope.geometry, M), bucket = joint(0, 4, 13, b);
  const top = joint(0, 0, 0, K.mesh(M), win, bucket, rope, drag); g.add(U.mesh(M), top);
  const up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), line = (/** @type {THREE.Mesh} */ m, /** @type {number[]} */ p, /** @type {number[]} */ q) => { d.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]); m.position.set(p[0], p[1], p[2]); m.scale.set(1, d.length(), 1); m.quaternion.setFromUnitVectors(up, d.normalize()); };
  /** @type {Move} */
  const move = ({ c: k, turn }) => { top.rotation.y = turn; const p = Math.sin(k * 6.283 + 1.57), y = 4.6 + p * 3.8, z = 12.4 + Math.cos(k * 6.283 + 1.57) * 2.2; bucket.position.set(0, y, z); bucket.rotation.x = -0.3 - p * 0.4; line(rope, [0, y, z], tip); line(drag, [0, 2.4, 2.4], [0, y - 1, z + 0.4]); };
  return { g, move, slews: true };
}
/** Roda de caçambas. */
function wheelDigger() {
  const g = new THREE.Group(), K = kit(), c = 0xd9641c, frame = 0xe8b04a;
  track(K, -3.4, 9.4, 1.9, 1.7); track(K, 3.4, 9.4, 1.9, 1.7);
  K.box(c, 0, 3.8, 0, 6.4, 2.6, 6.6).box(dark, 0, 2.2, 0, 5, 1, 5).box(0x8d3a12, 0, 5.2, -0.4, 5.4, 0.3, 5.6).box(dark, 0, 6.6, -14.4, 3, 2.2, 1.8);
  for (const x of [-1.2, 1.2]) {
    K.bar(frame, [x, 5, 2.4], [x * 0.7, 4.4, 14], 0.17).bar(frame, [x, 7, 2.4], [x * 0.7, 5.6, 13.4], 0.17).bar(frame, [x, 6, -2.4], [x, 7, -14.4], 0.17).bar(frame, [x, 7.8, -2.4], [x, 8, -13.6], 0.17).bar(frame, [x * 1.4, 5, 0], [0, 14, -1.4], 0.22).bar(dark, [0, 14, -1.4], [x * 0.7, 5.6, 13], 0.05).bar(dark, [0, 14, -1.4], [x, 8, -13.4], 0.05);
    for (let i = 0; i < 6; i++) { const s = (/** @type {number} */ k) => (k % 2 ? [x * (1 - k * 0.05), 5 - k * 0.1, 2.4 + k * 1.93] : [x * (1 - k * 0.05), 7 - k * 0.233, 2.4 + k * 1.83]); K.bar(frame, s(i), s(i + 1), 0.09, 0.09, 5).bar(frame, [x, i % 2 ? 6.2 : 7.8, -2.4 - i * 2], [x, i % 2 ? 7.9 : 6.4, -4.4 - i * 2], 0.09, 0.09, 5); }
  }
  K.box(0x2f2d2a, 0, 5.5, 8, 1, 0.12, 12, [0.09, 0, 0]);
  const win = cab(K, c, 2.4, 5.3, 2.4, 1.3), W = kit();
  W.add(new THREE.TorusGeometry(3.1, 0.24, 8, 30).rotateY(Math.PI / 2).translate(-0.55, 0, 0), steel).add(new THREE.TorusGeometry(3.1, 0.24, 8, 30).rotateY(Math.PI / 2).translate(0.55, 0, 0), steel).bar(dark, [-1, 0, 0], [1, 0, 0], 0.5, 0.5, 14);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283, y = Math.sin(a), z = Math.cos(a); W.bar(steel, [0, 0, 0], [0, y * 3, z * 3], 0.09).box(0xe0a030, 0, y * 3.65, z * 3.65, 1.7, 1.1, 1.2, [-a, 0, 0]).box(worn, 0, y * 4.1 + z * 0.55, z * 4.1 - y * 0.55, 1.7, 0.7, 0.14, [-a, 0, 0]); }
  const roll = joint(0, 4.2, 14.4, W.mesh(M)); g.add(K.mesh(M), win, roll);
  /** @type {Move} */
  const move = ({ busy, dt }) => { if (busy) roll.rotation.x += dt * 1.5; };
  return { g, move };
}
/** Chupão: balsa com bomba, lança de sucção e cabeça que gira. @param {number} color @param {number} size @param {boolean} king */
function dredge(color, size, king) {
  const g = new THREE.Group(), K = kit(), T = kit();
  for (const x of [-1.95, 1.95]) { K.bar(0x54616a, [x, 0.1, -4], [x, 0.1, 3.4], 0.75, 0.75, 16).add(new THREE.ConeGeometry(0.75, 1.1, 16).rotateX(Math.PI / 2).translate(x, 0.1, 3.95), 0x54616a).box(0xc4502c, x, 0.1, -0.3, 1.52, 0.16, 7.2); }
  K.box(0x7d5f3e, 0, 0.92, -0.3, 5, 0.16, 7.6); for (let i = 0; i < 12; i++) K.box(0x5f4629, 0, 1.01, -3.8 + i * 0.63, 5, 0.03, 0.06);
  K.box(color, 0, 1.75, -0.4, 1.9, 1.4, 2.5).box(dark, 0, 2.5, -0.4, 1.5, 0.1, 2.1).bar(dark, [0.6, 2.4, -0.9], [0.6, 3.9, -0.9], 0.11).bar(steel, [-0.55, 1.4, 1.1], [0.55, 1.4, 1.1], 0.62, 0.62, 18).tube(steel, [[0, 1.6, 1.2], [0.9, 2.3, 0.6], [1.3, 1.6, -1], [1.2, 1.3, -4.4]], 0.27);
  for (let i = 0; i < 5; i++) K.box(dark, 0.96, 1.8, -1.3 + i * 0.35, 0.04, 0.8, 0.16);
  K.box(0xe6e0d2, -0.4, 2, -2.9, 2.2, 1.9, 1.6).box(color, -0.4, 3.05, -2.9, 2.6, 0.16, 2);
  const win = glass([[-0.4, 2.35, -2.08, 1.7, 0.7, 0.06], [0.72, 2.35, -2.9, 0.06, 0.7, 1.1], [-1.52, 2.35, -2.9, 0.06, 0.7, 1.1]]);
  for (const x of [-1.2, 1.2]) K.bar(0xe0b03a, [x, 1, 3.2], [x * 0.55, 5, 3.2], 0.1).bar(0xe0b03a, [x * 0.55, 5, 3.2], [x, 1, 0.9], 0.07);
  K.bar(0xe0b03a, [-0.7, 5, 3.2], [0.7, 5, 3.2], 0.1);
  for (const x of [-2.45, 2.45]) { for (let z = -4; z <= 3; z += 1.4) K.bar(0xd8d2c4, [x, 1, z], [x, 1.9, z], 0.035, 0.035, 5); K.bar(0xd8d2c4, [x, 1.9, -4], [x, 1.9, 3], 0.035, 0.035, 5).bar(0xd8d2c4, [x, 1.5, -4], [x, 1.5, 3], 0.025, 0.025, 5); }
  if (king) { K.lathe(0xf0c030, [[0.75, 3.2], [0.8, 3.9]], 14); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; K.add(new THREE.ConeGeometry(0.2, 0.6, 5).translate(Math.cos(a) * 0.75, 4.1, Math.sin(a) * 0.75), 0xf0c030); } }
  const L = 9.5; T.bar(steel, [0, 0, 0], [0, 0, L], 0.27, 0.27, 12); for (const x of [-0.5, 0.5]) T.bar(0xe0b03a, [x, 0.1, 0], [x * 0.6, 0.1, L - 0.6], 0.08).bar(dark, [x, 0.1, 2], [x * -0.6, 0.1, 4.4], 0.05).bar(dark, [x, 0.1, 6.6], [x * -0.6, 0.1, 4.4], 0.05);
  const H = kit().add(new THREE.SphereGeometry(0.62, 12, 8).scale(1, 1, 1.15), 0x5a4a3a); for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; H.box(worn, Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0.1, 0.16, 0.34, 0.8, [0.3, 0, a]); }
  const head = joint(0, 0, L, H.mesh(M)), ladder = joint(0, 1.2, 2.2, T.mesh(M), head), rope = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 5).translate(0, 0.5, 0), M);
  g.add(K.mesh(M), win, ladder, rope); g.scale.setScalar(size);
  let a = 0.12; const up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
  /** @type {Move} */
  const move = ({ busy, depth, dt }) => {
    a += (Math.asin(Math.min(0.92, Math.max(0.1, (depth / size + 1) / L))) - a) * Math.min(1, dt * 1.5); ladder.rotation.x = a; if (busy) head.rotation.z += dt * 7;
    const y = 1.2 - Math.sin(a) * L * 0.7, z = 2.2 + Math.cos(a) * L * 0.7; d.set(0, 5 - y, 3.2 - z); rope.position.set(0, y, z); rope.scale.set(1, d.length(), 1); rope.quaternion.setFromUnitVectors(up, d.normalize());
  };
  return { g, move };
}
/** Ajudante com pá. */
function worker() {
  const g = new THREE.Group(), K = kit(), s = 1.5, skin = 0xa8744a;
  for (const x of [-0.13, 0.13]) K.bar(0x33455c, [x, 0.08, 0], [x, 0.85, -0.02], 0.085, 0.1).box(0x2e2219, x, 0.06, 0.05, 0.14, 0.13, 0.3);
  K.bar(0xe8641c, [0, 0.82, -0.02], [0, 1.4, 0.08], 0.19, 0.2, 12).box(0xe8dc8a, 0, 1.1, 0.03, 0.42, 0.07, 0.42).ball(skin, 0, 1.64, 0.12, 0.13).lathe(0xf0c22c, [[0.21, 1.7], [0.15, 1.72], [0.13, 1.83], [0, 1.87]], 14);
  const A = kit().bar(0xe8641c, [-0.22, 0, 0], [-0.1, -0.24, 0.42], 0.06).bar(0xe8641c, [0.22, 0, 0], [0.06, -0.4, 0.55], 0.06).ball(skin, -0.09, -0.25, 0.45, 0.06).ball(skin, 0.05, -0.41, 0.58, 0.06).bar(0x8a6238, [-0.12, -0.05, 0.25], [0.1, -0.75, 0.95], 0.028).box(steel, 0.13, -0.95, 1.1, 0.28, 0.4, 0.05, [-0.7, 0, 0]);
  const arm = joint(0, 1.36, 0.06, A.mesh(M)), body = joint(0, 0, 0, K.mesh(M), arm); g.add(body); g.scale.setScalar(s);
  /** @type {Move} */
  const move = ({ c, busy, t, v }) => { const p = Math.sin(c * 6.283 - 1.57); arm.rotation.x = 0.1 + p * 0.45; body.rotation.x = 0.12 + p * 0.14; body.position.y = v > 0.4 && !busy ? Math.abs(Math.sin(t * 8)) * 0.06 : 0; };
  return { g, move };
}
/** @param {string} k @returns {{ g: THREE.Group, move: Move, slews?: boolean }} */
export function machineModel(k) {
  if (k === 'ajudante') return worker();
  if (k === 'retro') return digger(0xe8b01c, 0.95);
  if (k === 'escavadeira') return digger(0xd9721c, 1.35);
  if (k === 'carregadeira') return loader();
  if (k === 'dragline') return dragline();
  if (k === 'roda') return wheelDigger();
  return k === 'chupao6' ? dredge(0x2c62a8, 1, false) : k === 'chupao12' ? dredge(0xb23426, 1.45, false) : dredge(0x7a2f86, 2.1, true);
}

/** Monte de areia de lado x comprimento, com altura h, para a caçamba. @param {number} l @param {number} w @param {number} h */
function heap(l, w, h) {
  const g = new THREE.PlaneGeometry(l, w, 14, 8).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = (p.getX(i) / l) * 2, v = (p.getZ(i) / w) * 2; p.setY(i, h * Math.sqrt(Math.max(0, (1 - u ** 4) * (1 - v * v))) + 0.05 * Math.sin(i * 7.3)); }
  g.computeVertexNormals(); return g;
}
/** @param {string} k @param {THREE.Material} sandMat */
export function truckModel(k, sandMat) {
  const g = new THREE.Group(), K = kit(), sand = new THREE.Group(), /** @type {THREE.Object3D[]} */ wheels = [];
  const load = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ l, /** @type {number} */ w, /** @type {number} */ h) => { const m = new THREE.Mesh(heap(l, w, h), sandMat); m.position.set(x, y, 0); m.castShadow = m.receiveShadow = true; sand.add(m); };
  const axle = (/** @type {number} */ x, r = 0.62, z = 1.02) => { for (const s of [-1, 1]) { const w = joint(x, r, s * z, tyre(r, 0.42, true)); wheels.push(w); g.add(w); } };
  if (k === 'kombi') {
    const c = 0x3a9aa8, w = 0xeee6d4;
    K.box(c, 0, 1.0, 0, 4.7, 0.85, 1.95).box(w, 1.25, 1.85, 0, 2, 0.85, 1.8).box(w, 1.2, 2.32, 0, 2.05, 0.12, 1.86).box(c, -1.1, 1.62, 0.93, 2.4, 0.45, 0.07).box(c, -1.1, 1.62, -0.93, 2.4, 0.45, 0.07).box(c, -2.3, 1.62, 0, 0.07, 0.45, 1.9).box(dark, 0, 0.55, 0, 4.6, 0.14, 1.7).box(w, 2.38, 0.75, 0, 0.12, 0.18, 1.9).bar(w, [2.3, 1.2, 0], [2.4, 1.2, 0], 0.22, 0.22, 16);
    g.add(K.mesh(M), glass([[2.2, 1.95, 0, 0.12, 0.55, 1.55], [1.3, 1.95, 0, 1.5, 0.5, 1.84]])); load(-1.1, 1.6, 2.3, 1.75, 0.7); axle(-1.45, 0.4, 0.85); axle(1.4, 0.4, 0.85);
  } else if (k === 'trem') {
    const c = 0x8a2a1e;
    K.box(c, 14, 2.9, 0, 8, 2.6, 2.7).box(0xe0b03a, 14, 1.75, 0, 8.3, 0.3, 2.9).box(dark, 14, 1.2, 0, 8.6, 0.5, 2.5).box(c, 11.4, 4.7, 0, 2.4, 1.3, 2.7).box(dark, 11.4, 5.42, 0, 2.7, 0.14, 2.9).box(0xe0b03a, 18.05, 2.6, 0, 0.1, 0.4, 2.5).bar(dark, [15.6, 4.2, 0], [15.6, 5, 0], 0.22);
    for (let i = 0; i < 6; i++) K.box(dark, 13.4 + i * 0.6, 3.2, 1.37, 0.3, 1.2, 0.05);
    g.add(glass([[11.4, 4.75, 0, 2.46, 0.7, 2.1], [11.4, 4.75, 0, 1.6, 0.7, 2.76]]));
    for (let i = 0; i < 4; i++) { const x = 5 - i * 9; K.box(0x5f666a, x, 2.3, 1.32, 8, 1.7, 0.1).box(0x5f666a, x, 2.3, -1.32, 8, 1.7, 0.1).box(0x5f666a, x + 4, 2.3, 0, 0.1, 1.7, 2.7).box(0x5f666a, x - 4, 2.3, 0, 0.1, 1.7, 2.7).box(dark, x, 1.35, 0, 8, 0.25, 2.5).box(dark, x + 4.5, 1.1, 0, 1, 0.16, 0.2); for (let r = 0; r < 6; r++) K.box(0x474d50, x - 3.5 + r * 1.4, 2.3, 1.4, 0.13, 1.7, 0.08).box(0x474d50, x - 3.5 + r * 1.4, 2.3, -1.4, 0.13, 1.7, 0.08); load(x, 2.8, 7.8, 2.6, 0.9); for (const a of [-2.7, -1.7, 1.7, 2.7]) axle(x + a, 0.45, 1); }
    for (const a of [11.4, 12.6, 15.4, 16.6]) axle(a, 0.5, 1); g.add(K.mesh(M));
  } else {
    const len = k === 'toco' ? 5 : k === 'truck' ? 7 : 12, c = k === 'toco' ? 0x4a7d3a : k === 'truck' ? 0xd0601e : 0x2f4f8a, mid = -1.2 - len / 2 + 1.4, end = mid - len / 2;
    K.box(c, 1.95, 1.75, 0, 2.1, 1.5, 2.35).box(c, 1.75, 2.85, 0, 1.65, 0.9, 2.2).box(c, 1.7, 3.36, 0, 1.75, 0.12, 2.3).box(dark, 3.02, 1.35, 0, 0.12, 0.8, 1.7).box(0xd8d2c4, 3.08, 0.85, 0, 0.2, 0.32, 2.4).box(dark, mid + 1, 1.05, 0, len + 3.4, 0.24, 1).bar(worn, [0.72, 1.4, 1.05], [0.72, 3.9, 1.05], 0.09);
    for (const s of [-1, 1]) { K.box(0x596066, mid, 2.25, s * 1.2, len, 1.5, 0.09).box(dark, 2.62, 2.75, s * 1.38, 0.12, 0.5, 0.26); for (let i = 0; i <= len; i += 1) K.box(0x454b50, end + 0.1 + i * ((len - 0.2) / len), 2.25, s * 1.28, 0.11, 1.5, 0.1); }
    K.box(0x596066, mid + len / 2, 2.35, 0, 0.09, 1.7, 2.4).box(0x596066, end, 2.2, 0, 0.09, 1.4, 2.4).box(0x3c4246, mid, 1.45, 0, len, 0.12, 2.4).box(0xa83020, end - 0.03, 1.32, 0, 0.06, 0.16, 2.2);
    g.add(K.mesh(M), glass([[2.62, 2.88, 0, 0.1, 0.7, 2.02], [1.9, 2.85, 0, 1.2, 0.62, 2.26]]));
    const lamps = kit().box(0xffffff, 3.1, 1.3, 0.95, 0.06, 0.22, 0.32).box(0xffffff, 3.1, 1.3, -0.95, 0.06, 0.22, 0.32).geometry(); g.add(new THREE.Mesh(lamps, LAMP));
    load(mid, 2.75, len - 0.15, 2.25, 0.95); axle(2.2); axle(end + 1.6); if (k !== 'toco') axle(end + 2.95); if (k === 'carreta') { axle(end + 4.3); axle(-0.2); }
  }
  g.add(sand);
  return { g, sand, wheels };
}

/** Pátio: peneira com tambor e esteiras; `belts` são as faixas que correm. */
export function plant() {
  const g = new THREE.Group(), K = kit(), y = 0xe0a82c;
  for (const x of [-3, 3]) for (const z of [-1.5, 1.5]) K.bar(y, [x, 0, z], [x, 4.6, z * 0.85], 0.16);
  for (const z of [-1.5, 1.5]) K.bar(y, [-3, 1, z], [3, 4, z * 0.88], 0.08).bar(y, [3, 1, z], [-3, 4, z * 0.88], 0.08).bar(y, [-3.6, 4.5, z * 0.86], [3.6, 4.5, z * 0.86], 0.13);
  K.box(0x47505a, 0, 7.4, 0, 5.4, 0.18, 3.8).box(0x2c62a8, -3.6, 2.2, 2.1, 1.3, 1.5, 0.8).bar(steel, [3.4, 7, 1.4], [3.4, 0.2, 2.2], 0.14);
  for (const x of [-2.5, 2.5]) for (const z of [-1.7, 1.7]) K.bar(steel, [x, 4.5, z], [x, 7.4, z], 0.08);
  for (const s of [-1, 1]) { const a = [s * 10.4, s < 0 ? 1.2 : 5.2, 0], b = [s * 2.7, s < 0 ? 6.2 : 3.3, 0]; for (const z of [-0.65, 0.65]) K.bar(steel, [a[0], a[1], z], [b[0], b[1], z], 0.1).bar(steel, [s * 7.6, 0, z * 1.4], [s * 7.6, a[1] + (b[1] - a[1]) * 0.36 - 0.1, z], 0.08); }
  const drum = kit().add(new THREE.CylinderGeometry(1.55, 1.55, 6, 24, 1, true).rotateZ(Math.PI / 2), 0x3f6f9c); for (const x of [-2.9, -1, 1, 2.9]) drum.add(new THREE.TorusGeometry(1.6, 0.11, 8, 28).rotateY(Math.PI / 2).translate(x, 0, 0), 0xd8d2c4); for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283; drum.box(0x28465f, 0, Math.cos(a) * 1.57, Math.sin(a) * 1.57, 5.9, 0.05, 0.12, [a, 0, 0]); }
  const roll = joint(0, 5.6, 0, drum.mesh(M)); g.add(K.mesh(M), roll);
  const px = new Uint8Array(32 * 4); for (let i = 0; i < 32; i++) { const v = i % 8 < 2 ? 40 : 150; px.set([v, v * 0.78, v * 0.5, 255], i * 4); }
  const tex = new THREE.DataTexture(px, 32, 1); tex.wrapS = THREE.RepeatWrapping; tex.repeat.x = 3; tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(7.7, s < 0 ? 5 : 1.9), 0.1, 1.15), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 })); m.position.set(s * 6.55, s < 0 ? 3.75 : 4.3, 0); m.rotation.z = Math.atan2(s < 0 ? 5 : 1.9, 7.7); m.castShadow = true; g.add(m); }
  return { g, /** @param {number} dt */ run(dt) { roll.rotation.x += dt * 3; tex.offset.x -= dt * 0.5; } };
}
/** Escritório, tanque, pneus e cerca. */
export function yardStuff() {
  const K = kit();
  K.box(0xb8c0b4, 37, 1.45, 53, 7, 2.6, 3).box(0x7d3a22, 37, 2.85, 53, 7.6, 0.18, 3.8).box(0x4a3a2c, 35, 1.2, 54.55, 1, 2.1, 0.1).box(0x2a3a44, 38.4, 1.7, 54.55, 2, 1, 0.08).bar(0xc8c0b0, [-35, 1.9, 51.4], [-35, 1.9, 56], 1.15, 1.15, 18);
  for (const z of [52, 55.4]) K.box(steel, -35, 0.5, z, 1.6, 1, 0.3);
  for (let i = 0; i < 5; i++) K.add(new THREE.TorusGeometry(0.62, 0.27, 8, 18).rotateX(Math.PI / 2).translate(30.5 + (i % 2) * 0.2, 0.27 + i * 0.52, 57), rubber);
  for (const x of [-41, 41]) K.bar(0x6a5a48, [x, 0, 60], [x, 7.6, 60], 0.14, 0.09).bar(0x6a5a48, [x, 7.5, 60], [x * 0.94, 7.8, 59], 0.07).box(0xffe2a8, x * 0.935, 7.7, 58.9, 0.6, 0.1, 0.4);
  for (let x = -62; x <= 62; x += 4) if (Math.abs(x) > 42) K.bar(0x7a6248, [x, 0, 61.6], [x, 1.3, 61.6], 0.09).bar(0x8a7258, [x, 1.05, 61.6], [x + 4, 1.05, 61.6], 0.05).bar(0x8a7258, [x, 0.6, 61.6], [x + 4, 0.6, 61.6], 0.05);
  return K.mesh(M);
}

const rnd = (/** @type {number} */ n) => { const v = Math.sin(n * 91.7 + 3.1) * 43758.5; return v - Math.floor(v); };
/** Bolota irregular: folhas (soft: luz macia) ou pedra. @param {number} r @param {number} seed @param {boolean} [soft]  @param {number} [fine] */
export function leaf(r, seed, soft = true, fine = 2) { const g = new THREE.IcosahedronGeometry(r, fine), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.78 + 0.4 * rnd(Math.round(p.getX(i) * 40 / r) * 3 + Math.round(p.getY(i) * 40 / r) * 7 + Math.round(p.getZ(i) * 40 / r) * 11 + seed); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.85, p.getZ(i) * k); } g.computeVertexNormals(); if (soft) { const n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const l = Math.hypot(p.getX(i), p.getY(i), p.getZ(i)); n.setXYZ(i, p.getX(i) / l, p.getY(i) / l + 0.15, p.getZ(i) / l); } } return g; }
/** @param {number} low cor de baixo @param {number} top cor de cima @param {number} [fine] */
export function treeGeo(low, top, fine = 2) {
  const K = kit().bar(0x5f4530, [0, -0.3, 0], [0.15, 2.6, 0.1], 0.34, 0.2).bar(0x5f4530, [0.1, 2, 0], [1.1, 3.2, 0.4], 0.13, 0.07).bar(0x5f4530, [0.1, 2.1, 0], [-0.9, 3.3, -0.5], 0.13, 0.07), a = new THREE.Color(low), b = new THREE.Color(top);
  for (const [x, y, z, r] of [[0, 3.3, 0, 1.6], [1.2, 3.5, 0.5, 1.15], [-1.1, 3.6, -0.5, 1.2], [0.2, 4.6, -0.3, 1.35], [-0.3, 4, 1, 1], [0.5, 3.9, -1.1, 1]]) K.add(leaf(r, x * 9 + y, true, fine).translate(x, y, z), a.clone().lerp(b, Math.min(1, (y - 3) / 1.6)).getHex());
  return K.geometry();
}
export function palmGeo() {
  const K = kit().tube(0x8a6a48, [[0, -0.3, 0], [0.35, 2.4, 0], [0.95, 4.6, 0.1], [1.7, 6.6, 0.2]], 0.2).ball(0x6a4a2c, 1.7, 6.5, 0.2, 0.3);
  for (let i = 0; i < 9; i++) { const a = i * 0.698 + 0.2, c = Math.cos(a), s = Math.sin(a), q = (/** @type {number} */ r, /** @type {number} */ y) => [1.7 + c * r, 6.7 + y, 0.2 + s * r]; for (let k = 0; k < 4; k++) { const A = q(k * 0.85, 0.5 * k - 0.24 * k * k), B = q((k + 1) * 0.85, 0.5 * (k + 1) - 0.24 * (k + 1) ** 2), w = 0.52 - k * 0.11; const g = new THREE.BufferGeometry(); const n = [-s, c], v = (/** @type {number[]} */ p, /** @type {number} */ u, /** @type {number} */ d) => [p[0] + n[0] * u, p[1] - d, p[2] + n[1] * u]; const t = [v(A, 0, 0), v(A, w, 0.2), v(B, 0, 0), v(A, w, 0.2), v(B, w * 0.75, 0.2), v(B, 0, 0), v(A, 0, 0), v(B, 0, 0), v(A, -w, 0.2), v(A, -w, 0.2), v(B, 0, 0), v(B, -w * 0.75, 0.2)].flat(); g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(24).fill(0), 2)); g.computeVertexNormals(); K.add(g, k % 2 ? 0x5f8a3c : 0x4a7a34); } }
  return K.geometry();
}
export function cactusGeo() { const K = kit().bar(0x4f7a44, [0, -0.3, 0], [0, 5, 0], 0.55, 0.5, 12).ball(0x4f7a44, 0, 5, 0, 0.5); for (const [s, y] of [[1, 2.4], [-1, 3]]) K.tube(0x5a854c, [[0, y, 0], [s * 1.1, y, 0], [s * 1.4, y + 0.5, 0], [s * 1.4, y + 1.7, 0]], 0.33).ball(0x5a854c, s * 1.4, y + 1.7, 0, 0.33); return K.geometry(); }
export function rockGeo() { return kit().add(leaf(1.2, 5, false), 0xffffff).geometry(); }
export function umbrellaGeo() { const K = kit().bar(0xe8e2d4, [0, 0, 0], [0.2, 2.9, 0], 0.06); for (let i = 0; i < 8; i++) K.add(new THREE.ConeGeometry(1.9, 0.75, 3, 1, true, (i / 8) * 6.283, 0.786).translate(0.2, 2.8, 0), i % 2 ? 0xf0e8d8 : 0xc8402c); return K.box(0xd8b060, 1.6, 0.35, 0.6, 1.9, 0.12, 0.7, [0, 0, 0.2]).geometry(); }
export function grassGeo() { const K = kit(); for (let i = 0; i < 9; i++) { const a = rnd(i) * 6.28, r = 0.1 + rnd(i + 20) * 0.3; K.add(new THREE.ConeGeometry(0.07, 0.75 + rnd(i + 9) * 0.6, 3).translate(0, 0.35, 0).rotateZ((rnd(i + 5) - 0.5) * 0.9).translate(Math.cos(a) * r, 0, Math.sin(a) * r), i % 2 ? 0xffffff : 0xc8c8c8); } return K.geometry(); }
/** Capivara. */
export function capybara() { const K = kit().ball(0x8a6238, 0, 1.05, 0, 0.72, 0.68, 1.2).ball(0x7d5730, 0, 1.6, 1.25, 0.42, 0.45, 0.62).box(0x4f3820, 0, 1.55, 1.85, 0.4, 0.4, 0.14); for (const x of [-0.25, 0.25]) K.ball(0x5a3f24, x, 2.02, 1.0, 0.1).ball(0x111111, x * 1.5, 1.75, 1.45, 0.06); for (const x of [-0.4, 0.4]) for (const z of [-0.7, 0.7]) K.bar(0x5a3f24, [x, 0.05, z], [x, 0.7, z], 0.14, 0.18); return K.mesh(DULL); }
export { M, DULL };
