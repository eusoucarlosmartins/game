// belts.js — as esteiras. A areia entra num gomo e anda de gomo em gomo até o monte, então
// o que aparece na tela é o que a máquina (ou o dedo) cavou alguns segundos antes.
import * as THREE from 'three';
import { GROUND, RADIUS } from './terrain.js';
import { BELT } from './sim.js';
import { M } from './models.js';
import { kit } from '../../tempestade/src/models.js';

const SEG = 2.5, NORTH = -RADIUS, INNER = Math.round((BELT.exit - NORTH) / SEG), OUTER = 7, TRUNK = INNER + OUTER; // gomos
const MAX = 620, FLY = 90;
const ease = (/** @type {number} */ t) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

/**
 * @param {THREE.Scene} scene @param {THREE.Material} sandMat
 * @param {{ clean: { x: number, z: number }, bay: number, rail: number }} at
 */
export function belts(scene, sandMat, at) {
  const K = kit().box(0x2b2926, 0, 0, 0, 1.3, 0.1, 1.02);
  for (const x of [-0.75, 0.75]) K.box(0xe0a82c, x, 0.05, 0, 0.12, 0.34, 1.02);
  for (const z of [-0.33, 0, 0.33]) K.box(0x6f7478, 0, -0.1, z, 1.5, 0.08, 0.05);
  const mound = new THREE.SphereGeometry(0.5, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.15, 0.9, 1.5), lump = new THREE.IcosahedronGeometry(0.42, 1);
  const inst = (/** @type {THREE.BufferGeometry} */ g, /** @type {THREE.Material} */ m, /** @type {number} */ n) => { const i = new THREE.InstancedMesh(g, m, n); i.count = 0; i.frustumCulled = false; i.castShadow = i.receiveShadow = true; scene.add(i); return i; };
  const frame = inst(K.geometry(), M, MAX), legs = inst(kit().box(0x6f7478, 0, -0.5, 0, 1, 1, 1).geometry(), M, MAX), sand = inst(mound, sandMat, MAX), flying = inst(lump, sandMat, FLY);
  const o = new THREE.Object3D(), trunk = new Float32Array(TRUNK), px = new Float32Array(TRUNK + 1), py = new Float32Array(TRUNK + 1), pz = new Float32Array(TRUNK + 1);
  /** esteira de cada máquina @type {Map<any, { cells: Float32Array, k: number }>} */
  const feeders = new Map();
  const load = new Float32Array(32), rail = new Float32Array(14);
  /** @type {{ x: number, y: number, z: number, tz: number, t: number, a: number }[]} */
  const air = [];
  let phase = 0, tail = RADIUS, nf = 0, nl = 0, ns = 0, spill = 0;

  /** Um gomo de (a) até (b), com a areia que está nele. */
  const piece = (/** @type {number} */ ax, /** @type {number} */ ay, /** @type {number} */ az, /** @type {number} */ bx, /** @type {number} */ by, /** @type {number} */ bz, /** @type {number} */ w, /** @type {number} */ fill, /** @type {number} */ foot) => {
    if (nf >= MAX) return;
    const len = Math.hypot(bx - ax, by - ay, bz - az);
    o.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); o.lookAt(bx, by, bz); o.scale.set(w, w, len); o.updateMatrix(); frame.setMatrixAt(nf++, o.matrix);
    if (fill > 0.03) { const s = w * Math.cbrt(Math.min(2, fill)); o.position.set(ax + (bx - ax) * phase, ay + (by - ay) * phase + 0.05, az + (bz - az) * phase); o.scale.set(s, s, s * 1.5); o.updateMatrix(); sand.setMatrixAt(ns++, o.matrix); }
    if (foot > -90 && ay - foot > 0.5 && nl < MAX - 1) {
      const sx = (bz - az) / len * 0.7 * w, sz = (bx - ax) / len * 0.7 * w; o.rotation.set(0, 0, 0); o.scale.set(0.14, ay - foot, 0.14);
      for (const s of [-1, 1]) { o.position.set(ax + sx * s, ay, az - sz * s); o.updateMatrix(); legs.setMatrixAt(nl++, o.matrix); }
    }
  };
  const push = (/** @type {Float32Array} */ c, /** @type {number} */ first) => { const out = c[c.length - 1]; c.copyWithin(1, 0, c.length - 1); c[0] = first; return out; };

  return {
    /** Pá de areia jogada do ponto cavado para a esteira principal. @param {number} x @param {number} y @param {number} z */
    toss(x, y, z) { if (air.length < FLY) air.push({ x: x + Math.random() - 0.5, y, z: z + Math.random() - 0.5, tz: z, t: 0, a: Math.random() * 6 }); },
    clear() { trunk.fill(0); load.fill(0); rail.fill(0); feeders.clear(); air.length = 0; tail = RADIUS; },
    /**
     * @param {number} dt @param {{ level: number, hAt: (x: number, z: number) => number, top: number, cleanTop: number, over: boolean, train: boolean, loading: number, railing: boolean,
     *   dry: { u: any, x: number, z: number, y: number, w: number, on: boolean, feed: number }[] }} s
     * dry: x, z, y é onde a máquina despeja; on: posto montado; feed: areia saindo agora
     * loading: até que x a esteira de carga leva areia (0 = parada)
     */
    draw(dt, s) {
      nf = nl = ns = 0;
      let far = RADIUS - 2;
      for (const d of s.dry) if (d.on) far = Math.min(far, d.z - 2);
      for (const a of air) far = Math.min(far, a.tz - 2);
      if (s.over) far = RADIUS + 20;
      tail += Math.max(-26 * dt, Math.min(8 * dt, far - tail));
      phase += (dt * BELT.speed) / SEG;
      let steps = 0;
      while (phase >= 1 && steps++ < 8) {
        phase -= 1;
        spill = push(trunk, 0);
        for (const d of s.dry) { const f = feeders.get(d.u); if (!f) continue; const v = push(f.cells, d.feed), j = Math.max(0, Math.min(TRUNK - 1, Math.floor((d.z - NORTH) / SEG))); trunk[j] = Math.min(2, trunk[j] + v); }
        push(load, s.loading ? 1 : 0); push(rail, s.railing ? 1.6 : 0);
      }
      if (phase >= 1) phase %= 1;
      // linha principal: acompanha a areia (ou boia na água) e sobe até o alto do monte
      for (let i = 0; i <= INNER; i++) { px[i] = 0; pz[i] = NORTH + i * SEG; py[i] = Math.hypot(0, pz[i]) < RADIUS ? Math.max(s.hAt(0, pz[i]), s.level) + 1 : GROUND + 1.2; }
      for (let n = 0; n < 5; n++) for (let i = 1; i < INNER; i++) py[i] = Math.max(py[i], (py[i - 1] + py[i + 1]) / 2 - 0.12); // sem quinas para dentro
      for (let i = 1; i <= OUTER; i++) { const t = i / OUTER, k = INNER + i; px[k] = BELT.pile.x * t; pz[k] = BELT.exit + (BELT.pile.z - BELT.exit) * t; py[k] = GROUND + 1.2 + (s.top - GROUND) * ease(t); }
      if (!s.over) for (let i = 0; i < TRUNK; i++) if (pz[i] >= tail || i >= INNER) piece(px[i], py[i], pz[i], px[i + 1], py[i + 1], pz[i + 1], 1.25, trunk[i], i % 2 ? -99 : i >= INNER ? GROUND : Math.max(s.hAt(0, pz[i]), s.level - 1.5));
      // uma esteira menor de cada posto até a principal
      for (const u of feeders.keys()) if (!s.dry.some((d) => d.u === u)) feeders.delete(u);
      for (const d of s.dry) {
        const n = Math.max(1, Math.round(Math.abs(d.x) / SEG));
        let f = feeders.get(d.u);
        if (!f) { f = { cells: new Float32Array(n), k: 0 }; feeders.set(d.u, f); }
        if (f.cells.length !== n) { const c = new Float32Array(n), by = n - f.cells.length; for (let i = 0; i < n; i++) c[i] = f.cells[i - by] || 0; f.cells = c; }
        f.k += ((d.on && !s.over ? 1 : 0) - f.k) * Math.min(1, dt * 4);
        if (f.k < 0.05 || Math.abs(d.x) < 1.6) continue;
        const j = Math.max(0, Math.min(INNER, (d.z - NORTH) / SEG)), end = py[Math.round(j)] + 0.5;
        let ax = d.x, ay = Math.max(d.y, s.hAt(ax, d.z) + 0.7);
        for (let i = 1; i <= n; i++) {
          const t = i / n, bx = d.x * (1 - t), g = Math.max(s.hAt(bx, d.z), s.level) + 0.7, by = i === n ? end : Math.max(g, ay + (end - ay) / (n - i + 1));
          if (1 - (i - 1) / n <= f.k + 0.02) piece(ax, ay, d.z, bx, by, d.z, d.w, f.cells[i - 1], i % 2 ? Math.max(s.hAt(ax, d.z), s.level - 1.5) : -99);
          ax = bx; ay = by;
        }
      }
      // carga dos caminhões e do trem: sai do monte limpo e passa por cima da fila
      const c = at.clean, y = GROUND + 7.4;
      if (!s.over) {
        for (let i = 0; i < 4; i++) { const t = i / 4, t2 = (i + 1) / 4; piece(c.x - 5, s.cleanTop + (y - s.cleanTop) * t, c.z + (at.bay - c.z) * t, c.x - 5, s.cleanTop + (y - s.cleanTop) * t2, c.z + (at.bay - c.z) * t2, 1.1, load[i], -99); }
        for (let i = 0; i < 28; i++) { const x = c.x - 5 + i * SEG; piece(x, y, at.bay, x + SEG, y, at.bay, 1.1, x < s.loading ? load[i + 4] : 0, -99); if (i % 4 === 2 && nl < MAX) { o.rotation.set(0, 0, 0); o.position.set(x, y, at.bay - 3); o.scale.set(0.3, 7.4, 0.3); o.updateMatrix(); legs.setMatrixAt(nl++, o.matrix); o.position.set(x, y - 0.1, at.bay - 1.5); o.scale.set(0.25, 0.25, 3.2); o.updateMatrix(); legs.setMatrixAt(nl++, o.matrix); } }
        if (s.train) for (let i = 0; i < 6; i++) { const d = (at.rail - at.bay) / 6; piece(c.x - 5, y + 0.3, at.bay + i * d, c.x - 5, y + 0.3, at.bay + (i + 1) * d, 1.2, rail[i], i === 3 ? -99 : -99); }
      }
      // areia no ar, da pá até a esteira
      let n = 0;
      for (let i = air.length - 1; i >= 0; i--) {
        const a = air[i]; a.t += dt / 0.8;
        const j = Math.max(0, Math.min(TRUNK - 1, Math.floor((a.tz - NORTH) / SEG)));
        if (a.t >= 1) { trunk[j] = Math.min(2, trunk[j] + 0.3); air.splice(i, 1); continue; }
        const t = a.t, y1 = py[Math.min(INNER, j)] + 0.4, up = 3 + Math.abs(a.x) * 0.22;
        o.position.set(a.x * (1 - t), a.y + (y1 - a.y) * t + up * 4 * t * (1 - t), a.z + (a.tz - a.z) * t); o.rotation.set(a.a + t * 5, a.a, 0); o.scale.setScalar(1.1); o.updateMatrix(); flying.setMatrixAt(n++, o.matrix);
      }
      flying.count = n; frame.count = nf; legs.count = nl; sand.count = ns;
      for (const m of [flying, frame, legs, sand]) m.instanceMatrix.needsUpdate = true;
    },
    /** Areia caindo na ponta agora (0 a 2). */
    get spill() { return spill; },
  };
}
