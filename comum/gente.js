// gente.js — crianças em 3D com braços e pernas que dobram: correm, param,
// rebatem e arremessam. A frente do boneco é +z.
import * as THREE from 'three';
import { kit, paint } from '../tempestade/src/models.js';

const SKIN = paint(0.75, 0);
const ease = (/** @type {number} */ t) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
/**
 * @param {{ shirt: number | string, shorts?: number | string, skin?: number, hair?: number, cap?: number | string | null, pack?: number | null, shoe?: number, tall?: number, bat?: boolean }} o
 */
export function kid(o) {
  const skin = o.skin ?? 0xd9a074, hair = o.hair ?? 0x3a2416, shirt = /** @type {any} */ (o.shirt), shorts = /** @type {any} */ (o.shorts ?? 0x2c3a5c), shoe = o.shoe ?? 0xf0ece4;
  const root = new THREE.Group(), body = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group();
  const part = (/** @type {ReturnType<typeof kit>} */ k) => { const m = new THREE.Mesh(k.geometry(), SKIN); m.castShadow = m.receiveShadow = true; return m; };
  body.position.y = 0.62; root.add(body); body.add(torso);
  torso.add(part((() => { const k = kit().lathe(shirt, [[0.02, 0.5], [0.09, 0.49], [0.17, 0.43], [0.19, 0.3], [0.175, 0.1], [0.185, -0.02], [0.02, -0.03]], 14).bar(skin, [0, 0.46, 0], [0, 0.56, 0], 0.06); if (o.pack) k.box(o.pack, 0, 0.26, -0.21, 0.27, 0.34, 0.15).box(0x20242c, 0, 0.2, -0.29, 0.19, 0.14, 0.04); return k; })()));
  body.add(part(kit().ball(shorts, 0, -0.02, 0, 0.18, 0.13, 0.15)));
  head.position.y = 0.74; torso.add(head);
  head.add(part((() => {
    const k = kit().ball(skin, 0, 0, 0, 0.2, 0.215, 0.2).ball(skin, 0.2, -0.02, 0, 0.035, 0.05, 0.03).ball(skin, -0.2, -0.02, 0, 0.035, 0.05, 0.03).ball(skin, 0, -0.03, 0.2, 0.025);
    for (const s of [-1, 1]) k.ball(0xffffff, s * 0.075, 0.015, 0.172, 0.036, 0.044, 0.022).ball(0x1c120c, s * 0.075, 0.013, 0.19, 0.019, 0.026, 0.012);
    k.box(0x8a3a30, 0, -0.105, 0.178, 0.075, 0.014, 0.02);
    if (o.cap) k.add(new THREE.SphereGeometry(0.218, 18, 9, 0, 6.283, 0, 1.45).translate(0, 0.035, -0.005), /** @type {any} */ (o.cap)).add(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 14).scale(1, 1, 0.9).translate(0, 0.075, 0.2), /** @type {any} */ (o.cap)).ball(hair, 0, -0.03, -0.09, 0.19, 0.15, 0.14);
    else { k.add(new THREE.SphereGeometry(0.222, 18, 10, 0, 6.283, 0, 1.4).rotateX(-0.42).translate(0, 0.02, -0.012), hair); for (let i = 0; i < 7; i++) k.ball(hair, -0.13 + i * 0.044, 0.165 - Math.abs(i - 3) * 0.012, 0.115, 0.045, 0.04, 0.05); }
    return k;
  })()));
  const limb = (/** @type {THREE.Object3D} */ to, /** @type {number} */ x, /** @type {number} */ y, /** @type {THREE.Mesh} */ a, /** @type {number} */ drop, /** @type {THREE.Mesh} */ b) => { const hip = new THREE.Group(), knee = new THREE.Group(); hip.position.set(x, y, 0); hip.add(a); knee.position.y = -drop; knee.add(b); hip.add(knee); to.add(hip); return { hip, knee }; };
  const arms = [-1, 1].map((s) => limb(torso, s * 0.2, 0.42, part(kit().ball(shirt, 0, -0.03, 0, 0.075, 0.09, 0.075).bar(shirt, [0, 0, 0], [0, -0.12, 0], 0.07, 0.066).bar(skin, [0, -0.1, 0], [0, -0.22, 0], 0.045)), 0.22, part(kit().ball(skin, 0, 0, 0, 0.046).bar(skin, [0, 0, 0], [0, -0.18, 0], 0.045, 0.036).ball(skin, 0, -0.21, 0, 0.052))));
  const legs = [-1, 1].map((s) => limb(body, s * 0.095, -0.05, part(kit().bar(shorts, [0, 0.03, 0], [0, -0.17, 0], 0.095, 0.092).bar(skin, [0, -0.15, 0], [0, -0.27, 0], 0.06)), 0.27, part(kit().ball(skin, 0, 0, 0, 0.06).bar(skin, [0, 0, 0], [0, -0.16, 0], 0.058, 0.045).bar(0xf6f2ea, [0, -0.13, 0], [0, -0.23, 0], 0.052, 0.05).ball(shoe, 0, -0.262, 0.04, 0.068, 0.05, 0.12).box(0x3a3632, 0, -0.292, 0.04, 0.125, 0.018, 0.22))));
  /** @type {THREE.Mesh | null} */ let bat = null;
  if (o.bat) { bat = part(kit().bar(0x5a3a20, [0, 0, 0], [0, 0.24, 0], 0.022).box(0xc88f4c, 0, 0.55, 0, 0.115, 0.66, 0.035).box(0xe0b070, 0, 0.55, 0.019, 0.085, 0.62, 0.004).box(shirt, 0, 0.3, 0, 0.12, 0.05, 0.04)); torso.add(bat); }
  root.scale.setScalar(o.tall ?? 1.1);
  let phase = Math.random() * 6;
  return {
    root, head, torso,
    /**
     * @param {number} dt @param {{ v?: number, swing?: number | null, side?: number, throwing?: number | null, sneak?: boolean, cheer?: boolean, scared?: boolean }} p
     * v = velocidade (m/s); swing = 0 a 1 durante a rebatida, negativo = pronto para rebater; throwing = 0 a 1
     */
    pose(dt, p) {
      const v = p.v || 0, k = Math.min(1, v / 1.2), fast = Math.min(1, v / 4.5); phase += dt * (v > 0.05 ? 5 + v * 2.1 : 2);
      const s = Math.sin(phase), c = Math.cos(phase), rest = 1 - k;
      [[legs[0], s, c], [legs[1], -s, -c]].forEach(([l, a, b]) => { const L = /** @type {any} */ (l); L.hip.rotation.x = -(/** @type {number} */ (a)) * (0.45 + 0.5 * fast) * k - (p.sneak ? 0.35 : 0); L.knee.rotation.x = k * (0.25 + Math.max(0, /** @type {number} */ (b)) * (0.8 + 0.7 * fast)) + (p.sneak ? 0.6 : 0); });
      body.position.y = 0.62 + Math.abs(c) * 0.045 * k - (p.sneak ? 0.07 : 0) + rest * Math.sin(phase * 0.8) * 0.005; torso.rotation.set(0.08 + 0.2 * fast * k + (p.sneak ? 0.35 : 0), s * 0.13 * k, 0); head.rotation.set(-0.06 - 0.12 * fast * k - (p.sneak ? 0.3 : 0), 0, 0);
      const A = arms[0], B = arms[1];
      A.hip.rotation.set(s * (0.5 + 0.45 * fast) * k, 0, -0.14); B.hip.rotation.set(-s * (0.5 + 0.45 * fast) * k, 0, 0.14); A.knee.rotation.x = B.knee.rotation.x = -(0.25 + (0.7 + 0.5 * fast) * k);
      if (p.cheer) { A.hip.rotation.set(0, 0, -2.6 + s * 0.2); B.hip.rotation.set(0, 0, 2.6 - s * 0.2); A.knee.rotation.x = B.knee.rotation.x = -0.2; body.position.y += Math.abs(Math.sin(phase * 2)) * 0.1; }
      if (p.scared) { A.hip.rotation.set(-2.2, 0, 0.3); B.hip.rotation.set(-2.2, 0, -0.3); A.knee.rotation.x = B.knee.rotation.x = -1; }
      if (bat) {
        if (p.swing != null) { // taco nas duas mãos: atrás do ombro, depois varre para a frente
          const q = p.side || 1, w = p.swing < 0 ? 0 : ease(p.swing / 0.45), turn = -0.95 + 2.3 * w, wait = p.swing < 0 ? Math.sin(phase * 1.6) * 0.05 : 0;
          torso.rotation.set(0.16, q * (turn + wait), 0); head.rotation.y = q * (0.9 - turn);
          A.hip.rotation.set(-1.25, 0, 0.42); B.hip.rotation.set(-1.25, 0, -0.42); A.knee.rotation.x = B.knee.rotation.x = -0.35;
          bat.position.set(0, 0.28, 0.4); bat.rotation.set(0.35 + 1.1 * w, 0, -q * 0.35 * (1 - w)); legs[0].hip.rotation.z = -0.22; legs[1].hip.rotation.z = 0.22; legs[0].knee.rotation.x = legs[1].knee.rotation.x = 0.3; legs[0].hip.rotation.x = legs[1].hip.rotation.x = -0.18;
        } else { bat.position.set(0.24, 0.1, 0.14 - s * 0.12 * k); bat.rotation.set(1.1 - s * 0.25 * k, 0, -0.2); legs[0].hip.rotation.z = legs[1].hip.rotation.z = 0; }
      }
      if (p.throwing != null) { const w = p.throwing < 0 ? 0 : ease(p.throwing); B.hip.rotation.set(p.throwing < 0 ? -0.5 + Math.sin(phase) * 0.12 : 1.9 - 4.2 * w + (w > 0.5 ? (w - 0.5) * 3 : 0), 0, 0.2); B.knee.rotation.x = -0.9 + 0.7 * w; torso.rotation.y = p.throwing < 0 ? 0 : 0.7 - 1.2 * w; if (p.throwing >= 0) legs[0].hip.rotation.x = -0.6 * Math.sin(w * Math.PI); }
    },
  };
}
/** @typedef {ReturnType<typeof kid>} Kid */
