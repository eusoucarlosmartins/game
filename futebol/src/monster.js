// monster.js — os monstrinhos em 3D: corpo que balança, pés que correm, chutam e
// comemoram, e o enfeite de cada um (raio, gota, fogo, folha). A frente é +z.
import * as THREE from 'three';
import { kit, paint } from '../../tempestade/src/models.js';
import { CREATURE_BY_ID } from './creatures.js';

const SKIN = paint(0.45, 0), GLOW = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: 0xff6a10, emissiveIntensity: 0.55 });
const near = (/** @type {number} */ dt, /** @type {number} */ k) => 1 - Math.exp(-dt * k);

/** @param {string} id @param {string} shirt @param {string} trim */
export function monster(id, shirt, trim) {
  const cr = CREATURE_BY_ID[id], C = (/** @type {string} */ s) => /** @type {any} */ (s), main = C(cr.color), dark = C(cr.dark), light = C(cr.light);
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const part = (/** @type {ReturnType<typeof kit>} */ k, mat = /** @type {THREE.Material} */ (SKIN)) => k.mesh(mat);
  // corpo de ovo com a camisa do time
  body.add(part(kit().lathe(main, [[0.02, 0], [0.4, 0.03], [0.6, 0.24], [0.66, 0.5], [0.63, 0.8], [0.48, 1.08], [0.25, 1.23], [0.02, 1.27]], 26)
    .lathe(C(shirt), [[0.42, 0.02], [0.63, 0.23], [0.695, 0.42], [0.69, 0.56], [0.655, 0.58]], 26).lathe(C(trim), [[0.655, 0.52], [0.705, 0.53], [0.7, 0.6], [0.65, 0.61]], 26)
    .box(0xffffff, 0, 0.36, -0.68, 0.09, 0.3, 0.05).box(0xffffff, 0, 0.36, 0.67, 0.2, 0.08, 0.05)));
  const eyes = new THREE.Group(), k = kit(); eyes.position.set(0, 0.86, 0.5); body.add(eyes);
  for (const s of [-1, 1]) k.ball(0xffffff, s * 0.2, 0, 0, 0.165, 0.2, 0.12).ball(0x141018, s * 0.18, -0.01, 0.085, 0.09, 0.12, 0.06).ball(0xffffff, s * 0.18 + 0.035, 0.05, 0.135, 0.032);
  eyes.add(part(k));
  const m = kit().add(new THREE.TorusGeometry(0.1, 0.024, 6, 14, Math.PI).rotateZ(Math.PI).translate(0, 0.7, 0.61), 0x3a1420); for (const s of [-1, 1]) m.ball(light, s * 0.42, 0.72, 0.42, 0.09, 0.06, 0.05); body.add(part(m));
  // enfeite
  const top = new THREE.Group(); top.position.y = 1.1; body.add(top);
  const spike = (/** @type {number} */ r, /** @type {number} */ h, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z, rx = 0, rz = 0) => new THREE.ConeGeometry(r, h, 9).translate(0, h / 2, 0).rotateX(rx).rotateZ(rz).translate(x, y, z);
  const leaf = (/** @type {number} */ s) => new THREE.SphereGeometry(1, 12, 8).scale(0.4, 0.05, 0.19).translate(0.4, 0, 0).rotateZ(0.45).rotateY(s > 0 ? 0.3 : Math.PI - 0.3).translate(0, 0.3, 0);
  if (id === 'faisca') { const h = kit(); for (const s of [-1, 1]) h.bar(main, [s * 0.26, -0.08, 0], [s * 0.46, 0.28, 0], 0.13, 0.1).bar(main, [s * 0.5, 0.26, 0], [s * 0.3, 0.38, 0], 0.09, 0.09).bar(dark, [s * 0.3, 0.36, 0], [s * 0.58, 0.82, 0], 0.1, 0.01); for (let i = 0; i < 3; i++) h.add(spike(0.12, 0.34, 0, 0.1 - i * 0.24, -0.2 - i * 0.2, -0.7 - i * 0.35), dark); top.add(part(h)); }
  else if (id === 'gotinha') { top.add(part(kit().lathe(main, [[0.44, 0], [0.3, 0.16], [0.17, 0.38], [0.07, 0.62], [0.01, 0.72]], 22).ball(light, 0.13, 0.22, 0.2, 0.05, 0.1, 0.04))); const f = kit(); for (const s of [-1, 1]) f.add(new THREE.SphereGeometry(1, 12, 8).scale(0.26, 0.17, 0.05).rotateZ(s * 0.5).translate(s * 0.74, 0.85, -0.05), light); body.add(part(f)); }
  else if (id === 'brasinha') { top.add(part(kit().add(spike(0.27, 0.72, 0, 0, 0), 0xff7a1c).add(spike(0.2, 0.5, 0.2, -0.02, 0, 0, -0.45), 0xff5a10).add(spike(0.2, 0.5, -0.2, -0.02, 0, 0, 0.45), 0xff5a10).add(spike(0.2, 0.48, 0, -0.04, -0.2, -0.6), 0xe8401c).add(spike(0.16, 0.46, 0, 0.02, 0.13, 0.15), 0xffd23c), GLOW)); }
  else top.add(part(kit().bar(dark, [0, 0, 0], [0, 0.34, 0], 0.05, 0.04).add(leaf(1), 0x35b85a).add(leaf(-1), 0x35b85a).ball(0xf27aa8, 0, 0.42, 0, 0.13, 0.15, 0.13).ball(0xffe07a, 0, 0.55, 0, 0.05)));
  // braços e pés
  const limb = (/** @type {number} */ x, /** @type {number} */ y, /** @type {ReturnType<typeof kit>} */ q, to = body) => { const g = new THREE.Group(); g.position.set(x, y, 0); g.add(part(q)); to.add(g); return g; };
  const arms = [-1, 1].map((s) => limb(s * 0.62, 0.62, kit().bar(main, [0, 0, 0], [s * 0.16, -0.2, 0.04], 0.1, 0.11).ball(main, s * 0.18, -0.25, 0.05, 0.135)));
  const legs = [-1, 1].map((s) => limb(s * 0.27, 0.42, kit().bar(dark, [0, 0, 0], [0, -0.28, 0], 0.13, 0.11).ball(0x20242e, 0, -0.31, 0.09, 0.16, 0.11, 0.25).box(0xffffff, 0, -0.29, 0.1, 0.3, 0.03, 0.2), root));
  let step = 0, sp = 0, kick = 0, t = Math.random() * 9, blink = 2;
  return {
    root, body,
    kick() { kick = 1; },
    /** @param {number} dt @param {{ v?: number, cheer?: boolean, sad?: boolean, dash?: boolean, still?: boolean }} o v em metros por segundo */
    pose(dt, o) {
      t += dt; const v = o.v || 0; sp += (v - sp) * near(dt, 12); const go = Math.min(1, sp / 3), s = Math.sin(step); step += dt * (4 + sp * 2.6) * (go > 0.05 ? 1 : 0); kick = Math.max(0, kick - dt * 3.6);
      const hop = o.cheer ? Math.abs(Math.sin(t * 7)) * 0.6 : 0, idle = Math.sin(t * 2.6) * 0.02, w = kick > 0 ? Math.sin((1 - kick) * Math.PI * 1.5) : 0;
      root.children.forEach((c) => { if (c !== body) c.position.y = 0.42 + hop; });
      body.position.y = 0.3 + hop + Math.abs(Math.cos(step)) * 0.12 * go + idle; body.scale.set(1 - idle, 1 + idle * 2 - (o.sad ? 0.08 : 0), 1 - idle);
      body.rotation.set((o.dash ? 0.5 : 0.2 * go) + (o.sad ? 0.3 : 0) - w * 0.25, 0, s * 0.09 * go);
      legs[0].rotation.x = -s * 0.95 * go; legs[1].rotation.x = kick > 0 ? 0.9 - w * 2.2 : s * 0.95 * go;
      arms.forEach((a, i) => { const q = i ? 1 : -1; a.rotation.set(o.dash ? 1.2 : q * s * 0.9 * go, 0, o.cheer ? q * (2.3 + Math.sin(t * 14) * 0.25) : q * (0.15 + go * 0.35)); });
      top.rotation.set(-0.22 * go - w * 0.2, 0, Math.sin(t * 3.1) * 0.05 + s * 0.08 * go); if (id === 'brasinha') top.scale.set(1 + Math.sin(t * 17) * 0.05, 1 + Math.sin(t * 13) * 0.12, 1 + Math.cos(t * 15) * 0.05);
      blink -= dt; if (blink < 0) blink = 1.5 + Math.random() * 3; eyes.scale.y = o.sad ? 0.55 : blink < 0.12 ? 0.1 : 1;
    },
  };
}
