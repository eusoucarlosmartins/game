// figures.js — modelos 3D da fábrica: monstros, coisas para pegar, gerador, armário.
import * as THREE from 'three';
import { kit } from '../../tempestade/src/models.js';

const star = (/** @type {number} */ n, /** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ d) => { const s = new THREE.Shape(); for (let i = 0; i < n * 2; i++) { const q = (i / n) * Math.PI, r = i % 2 ? b : a; s[i ? 'lineTo' : 'moveTo'](Math.sin(q) * r, Math.cos(q) * r); } s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2); };
/** Engrenagem deitada no plano xy. */
export const gear = (/** @type {number} */ r, /** @type {number} */ color, hub = 0x4a4440) => { const k = kit().add(new THREE.CylinderGeometry(r * 0.8, r * 0.8, 0.12, 20).rotateX(Math.PI / 2), color); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.box(color, Math.cos(a) * r * 0.88, Math.sin(a) * r * 0.88, 0, r * 0.3, r * 0.28, 0.12, [0, 0, a]); } return k.bar(hub, [0, 0, -0.1], [0, 0, 0.1], r * 0.26, r * 0.26, 14); };
const mouse = () => { const k = kit().ball(0xb4b0b8, 0, 0.17, 0, 0.17, 0.15, 0.26).ball(0xb4b0b8, 0, 0.2, 0.25, 0.11).ball(0xf08aa8, 0, 0.19, 0.36, 0.035).tube(0xf08aa8, [[0, 0.13, -0.24], [0.08, 0.14, -0.4], [-0.04, 0.2, -0.55]], 0.02).bar(0xe8b830, [0, 0.3, -0.05], [0, 0.45, -0.05], 0.02).box(0xe8b830, 0, 0.48, -0.05, 0.2, 0.09, 0.03); for (const s of [-1, 1]) k.ball(0xf08aa8, s * 0.11, 0.32, 0.2, 0.08, 0.08, 0.03).ball(0x141018, s * 0.055, 0.24, 0.335, 0.022); return k; };
/** Coisas para pegar, com o centro na origem. @type {Record<string, () => THREE.BufferGeometry>} */
export const THING = {
  note: () => { const k = kit().box(0xf6e8bc, 0, 0, 0, 0.42, 0.5, 0.03).bar(0xe0c888, [-0.25, 0.27, 0], [0.25, 0.27, 0], 0.055).bar(0xe0c888, [-0.25, -0.27, 0], [0.25, -0.27, 0], 0.055); for (let i = 0; i < 4; i++) k.box(0x7a5a34, -0.02, 0.14 - i * 0.1, 0, i === 3 ? 0.18 : 0.3, 0.025, 0.05); return k.ball(0xc83028, 0.12, -0.2, 0, 0.055, 0.055, 0.035).geometry(); },
  '⚙️': () => gear(0.3, 0xf6c21c, 0x9a6a10).geometry(),
  '🔋': () => kit().bar(0x2a2c34, [0, -0.28, 0], [0, 0.1, 0], 0.16, 0.16, 18).bar(0xf0a020, [0, 0.08, 0], [0, 0.26, 0], 0.162, 0.162, 18).bar(0xd8dce0, [0, 0.26, 0], [0, 0.34, 0], 0.06, 0.06, 12).box(0xf6f0dc, 0, -0.08, 0.155, 0.14, 0.04, 0.02).box(0xf6f0dc, 0, -0.08, 0.155, 0.04, 0.14, 0.02).geometry(),
  '🔩': () => kit().bar(0xc0c6cc, [0, 0.14, 0], [0, 0.3, 0], 0.22, 0.22, 6).bar(0x9aa2aa, [0, -0.32, 0], [0, 0.16, 0], 0.1, 0.1, 12).bar(0xc0c6cc, [0, -0.2, 0], [0, -0.14, 0], 0.13, 0.13, 12).bar(0xc0c6cc, [0, -0.08, 0], [0, -0.02, 0], 0.13, 0.13, 12).geometry(),
  '🧸': () => { const k = kit().ball(0xb07440, 0, -0.12, 0, 0.2, 0.22, 0.17).ball(0xe6c090, 0, -0.12, 0.09, 0.12, 0.14, 0.1).ball(0xb07440, 0, 0.18, 0, 0.17).ball(0xe6c090, 0, 0.14, 0.13, 0.075, 0.06, 0.06).ball(0x1c1210, 0, 0.17, 0.19, 0.025); for (const s of [-1, 1]) k.ball(0xb07440, s * 0.13, 0.32, 0, 0.065).ball(0x1c1210, s * 0.065, 0.22, 0.15, 0.022).ball(0xb07440, s * 0.21, -0.05, 0.05, 0.075, 0.12, 0.075).ball(0xb07440, s * 0.12, -0.31, 0.08, 0.085); return k.geometry(); },
  '⭐': () => kit().add(star(5, 0.36, 0.16, 0.12), 0xffd42c).geometry(),
  '🍬': () => { const k = kit().ball(0xf0508c, 0, 0, 0, 0.19).add(new THREE.TorusGeometry(0.17, 0.035, 8, 20).rotateY(0.6), 0xffffff); for (const s of [-1, 1]) k.add(new THREE.ConeGeometry(0.15, 0.2, 8).rotateZ(s * Math.PI / 2).translate(s * 0.27, 0, 0), 0xffa8cc); return k.geometry(); },
  key: () => kit().box(0xffffff, 0, 0, 0, 0.56, 0.36, 0.05).box(0x222630, 0, 0.09, 0, 0.56, 0.07, 0.06).box(0xf6d66a, -0.15, -0.05, 0, 0.12, 0.1, 0.07).box(0xf4f6f8, 0.12, -0.08, 0, 0.2, 0.03, 0.06).geometry(),
  fuse: () => kit().bar(0xffe08a, [0, -0.17, 0], [0, 0.17, 0], 0.1, 0.1, 14).bar(0xb0b8c0, [0, 0.15, 0], [0, 0.28, 0], 0.13, 0.13, 14).bar(0xb0b8c0, [0, -0.28, 0], [0, -0.15, 0], 0.13, 0.13, 14).bar(0xe86a18, [0, -0.17, 0.09], [0, 0.17, 0.09], 0.03).geometry(),
  toy: () => mouse().geometry().translate(0, -0.2, 0),
  crate: () => { const k = kit().box(0x8a5a30, 0, 0.5, 0, 1.22, 1, 1.22); for (const s of [-1, 1]) for (const y of [0.09, 0.91]) k.box(0xb27c44, 0, y, s * 0.62, 1.32, 0.18, 0.08).box(0xb27c44, s * 0.62, y, 0, 0.08, 0.18, 1.32); for (const s of [-1, 1]) { k.box(0xb27c44, s * 0.6, 0.5, 0.62, 0.14, 0.9, 0.09).box(0xa06c38, 0, 0.5, 0.63, 1.3, 0.13, 0.05, [0, 0, s * 0.62]); for (const q of [-0.45, 0, 0.45]) k.box(0xa87440, q, 1.01, 0, 0.36, 0.05, 1.28); } return k.geometry(); },
  barrels: () => { const k = kit(); for (const [x, z, c, h] of [[-0.34, -0.3, 0x2f6fa8, 0.95], [0.34, -0.28, 0xc8772a, 0.95], [0.02, 0.33, 0x3c8a5a, 0.95]]) { k.bar(c, [x, 0, z], [x, h, z], 0.31, 0.31, 18).bar(0xd0d4d8, [x, h, z], [x, h + 0.02, z], 0.27, 0.27, 18); for (const y of [0.3, 0.64]) k.bar(0x50565e, [x, y, z], [x, y + 0.05, z], 0.33, 0.33, 18); } return k.geometry(); },
};
export { mouse };

/** @typedef {{ skin: THREE.Material, glow: (c: number) => THREE.MeshBasicMaterial, slime: THREE.Material }} Mats */
/** Gosma: treme, estica quando anda e fica de olhos vermelhos quando persegue. @param {Mats} M */
export function slime(M) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const g = new THREE.SphereGeometry(0.66, 28, 20), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = y < 0 ? 1 + y * -0.35 : 1 - y * 0.18, a = Math.atan2(p.getZ(i), p.getX(i)), w = y < -0.1 ? 1 + Math.sin(a * 6) * 0.07 : 1; p.setXYZ(i, p.getX(i) * k * w, Math.max(-0.36, y * 1.1), p.getZ(i) * k * w); } g.translate(0, 0.38, 0); g.computeVertexNormals();
  const m = new THREE.Mesh(g, M.slime); m.castShadow = true; body.add(m);
  const eye = M.glow(0xffffff), pupil = M.glow(0x101418), face = new THREE.Group(); body.add(face);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), eye); e.position.set(s * 0.22, 0.82, 0.42); const q = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), pupil); q.position.set(s * 0.22, 0.83, 0.55); face.add(e, q); }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 8, 16, Math.PI).rotateZ(Math.PI), pupil); mouth.position.set(0, 0.55, 0.62); face.add(mouth);
  let t = Math.random() * 9;
  return { root, /** @param {number} dt @param {number} v @param {boolean} angry @param {boolean} sleep */ pose(dt, v, angry, sleep) { t += dt * (sleep ? 0.4 : 1 + v * 0.5); const w = Math.sin(t * 5) * (0.05 + Math.min(0.09, v * 0.03)); body.scale.set(1 + w, 1 - w * 1.4 - (sleep ? 0.25 : 0), 1 + w); eye.color.set(angry ? 0xffb0a0 : 0xffffff); face.scale.y = sleep ? 0.25 : 1; face.position.y = sleep ? 0.6 : 0; mouth.scale.set(1, angry ? -1 : 1, 1); mouth.position.y = angry ? 0.47 : 0.55; } };
}
/** Robô Lata: rodinhas, antena que acende e visor que varre a sala. @param {Mats} M */
export function robot(M) {
  const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), arms = /** @type {THREE.Group[]} */ ([]), wheels = /** @type {THREE.Mesh[]} */ ([]); root.add(body);
  const steel = 0xa4acb4, dark = 0x4c545e, rust = 0xb0683c, add = (/** @type {THREE.Object3D} */ to, /** @type {ReturnType<typeof kit>} */ k) => { const m = k.mesh(M.skin); to.add(m); return m; };
  add(body, kit().box(dark, 0, 0.34, 0, 0.72, 0.2, 0.62).lathe(steel, [[0.02, 0.42], [0.42, 0.42], [0.45, 0.5], [0.42, 0.98], [0.3, 1.06], [0.02, 1.06]], 22).bar(rust, [0, 0.62, 0], [0, 0.7, 0], 0.46, 0.45, 22).box(0x2a3038, 0, 0.84, 0.4, 0.34, 0.2, 0.06).box(0xe8b830, -0.08, 0.84, 0.435, 0.08, 0.08, 0.02).box(0x4ade80, 0.08, 0.84, 0.435, 0.08, 0.08, 0.02));
  head.position.y = 1.24; body.add(head); add(head, kit().box(steel, 0, 0, 0, 0.74, 0.42, 0.56).box(dark, 0, -0.23, 0, 0.4, 0.08, 0.36).box(0x14181e, 0, 0.02, 0.27, 0.6, 0.2, 0.06).box(rust, 0, 0.2, 0, 0.78, 0.05, 0.6).bar(dark, [0, 0.2, 0], [0, 0.5, 0], 0.025).ball(dark, -0.4, 0, 0, 0.07, 0.11, 0.11).ball(dark, 0.4, 0, 0, 0.07, 0.11, 0.11));
  const eye = M.glow(0xffe24a), tip = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), eye); tip.position.y = 0.54; head.add(tip); for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), eye); e.position.set(s * 0.15, 0.02, 0.3); head.add(e); }
  for (const s of [-1, 1]) { const a = new THREE.Group(); a.position.set(s * 0.5, 0.9, 0); add(a, kit().ball(dark, 0, 0, 0, 0.11).bar(steel, [0, 0, 0], [s * 0.06, -0.3, 0.12], 0.06).bar(dark, [s * 0.06, -0.3, 0.12], [0, -0.36, 0.4], 0.05).box(rust, -0.06, -0.36, 0.48, 0.05, 0.12, 0.18).box(rust, 0.06, -0.36, 0.48, 0.05, 0.12, 0.18)); body.add(a); arms.push(a); for (const z of [-0.2, 0.2]) { const w = kit().bar(0x22262c, [-0.07, 0, 0], [0.07, 0, 0], 0.17, 0.17, 14).box(0x8a929a, 0, 0, 0, 0.15, 0.2, 0.06).mesh(M.skin); w.position.set(s * 0.36, 0.17, z); root.add(w); wheels.push(w); } }
  let t = Math.random() * 9;
  return { root, /** @param {number} dt @param {number} v @param {boolean} angry @param {boolean} sleep */ pose(dt, v, angry, sleep) { t += dt; for (const w of wheels) w.rotation.x += (v * dt) / 0.17; body.position.y = Math.abs(Math.sin(t * 9)) * 0.02 * Math.min(1, v); body.rotation.x = angry ? 0.12 : 0; head.rotation.set(sleep ? 0.45 : 0, angry || sleep ? 0 : Math.sin(t * 1.4) * 0.35, 0); eye.color.set(sleep ? 0x4a4420 : angry ? 0xff4030 : 0xffe24a); arms.forEach((a, i) => { a.rotation.x = angry ? -1.1 + Math.sin(t * 16 + i * 3) * 0.2 : Math.sin(t * 2 + i * 3) * 0.12; }); } };
}
/** Armário encostado na parede (atrás é -z). @param {Mats} M */
export function locker(M) {
  const g = new THREE.Group(), door = new THREE.Group(), w = 1.04, h = 1.62, d = 0.42, z = -0.75 + d / 2 + 0.02, c = 0x2f5fb4;
  g.add(kit().box(c, 0, h / 2, z - d / 2 + 0.03, w, h, 0.05).box(c, -w / 2, h / 2, z, 0.05, h, d).box(c, w / 2, h / 2, z, 0.05, h, d).box(0x5080d0, 0, h, z, w + 0.08, 0.07, d + 0.06).box(c, 0, 0.04, z, w, 0.08, d).box(0x10182a, 0, h / 2, z - d / 2 + 0.07, w - 0.08, h - 0.1, 0.02).mesh(M.skin));
  door.position.set(-w / 2, 0, z + d / 2); const k = kit().box(0x3f74cc, w / 2, h / 2, 0, w - 0.04, h - 0.08, 0.05).ball(0xe8d060, w - 0.14, h * 0.48, 0.05, 0.045); for (let i = 0; i < 3; i++) k.box(0x16264a, w / 2, h - 0.28 - i * 0.12, 0.028, 0.5, 0.05, 0.01); door.add(k.mesh(M.skin)); g.add(door);
  const eyes = new THREE.Group(), white = M.glow(0xffffff), black = M.glow(0x101010); for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), white), q = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), black); e.position.set(s * 0.1, h - 0.4, z + d / 2 + 0.05); q.position.set(s * 0.1, h - 0.4, z + d / 2 + 0.1); eyes.add(e, q); } g.add(eyes); eyes.visible = false;
  return { g, door, eyes };
}
/** Gerador. @param {Mats} M @param {number} fuses */
export function generator(M, fuses) {
  const g = new THREE.Group(), fan = gear(0.3, 0xd8b040).mesh(M.skin), light = M.glow(0xff5040), slots = /** @type {THREE.MeshBasicMaterial[]} */ ([]);
  const k = kit().box(0x3a424c, 0, 0.5, 0, 1.4, 1, 1.3).box(0xe0a828, 0, 0.1, 0, 1.46, 0.16, 1.36).bar(0x78828c, [-0.45, 1.12, 0], [0.45, 1.12, 0], 0.34, 0.34, 18); for (const x of [-0.3, 0, 0.3]) k.add(new THREE.TorusGeometry(0.35, 0.04, 6, 20).rotateY(Math.PI / 2).translate(x, 1.12, 0), 0xc87830); k.box(0x1c2228, 0, 0.6, 0.66, 1.1, 0.5, 0.04); g.add(k.mesh(M.skin)); fan.position.set(-0.3, 0.6, 0.72); g.add(fan);
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), light); b.position.set(0, 1.52, 0); g.add(b); for (let i = 0; i < fuses; i++) { const m = M.glow(0x20242a), s = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.24, 0.05), m); s.position.set(0.08 + i * 0.14, 0.6, 0.69); slots.push(m); g.add(s); }
  return { g, fan, light, slots };
}
