// looks.js — aparência da pista, sem three.js: cenários, ruído, relevo, onde
// cabem o lago e as árvores, e a escolha automática da qualidade.

/** @typedef {'tarde' | 'neve' | 'noite'} LookId */
/** @typedef {typeof LOOKS.tarde} Look */

/** Cores em 0xRRGGBB. sunAlt/sunAz em graus. */
export const LOOKS = {
  tarde: {
    name: '🌇 Fim de tarde', snow: false, night: false,
    top: 0x3f74c4, mid: 0xf3a47e, low: 0xffb35c, hill: 0x6a5f86, fog: 0xdda58c, near: 90, far: 430,
    sun: 0xffc07a, sunPower: 4.4, sunAlt: 21, sunAz: 35, sky: 0xc6cad6, soil: 0x7a6848, hemi: 1.25, env: 0.7,
    ground: [0x4c5e2a, 0x82803f], road: [0x46464a, 0x5c5b5c], gravel: [0xb09468, 0xd8bc8c], shoulder: [0x6e6250, 0x8a7a5e], leaf: 0x2f5a2a, leafTop: 0x7d8f3a,
    lamp: 0.12, beam: 0.05, tint: [1.06, 1.0, 0.92], shade: [0.98, 0.98, 1.03], sat: 1.12, expo: 1.1,
  },
  neve: {
    name: '❄️ Neve', snow: true, night: false,
    top: 0x4a6fae, mid: 0xf2b9a0, low: 0xffd2a0, hill: 0x8d9abf, fog: 0xc9b9c4, near: 70, far: 380,
    sun: 0xffc48c, sunPower: 3.4, sunAlt: 13, sunAz: 35, sky: 0xa9c0f2, soil: 0x8c93ad, hemi: 0.6, env: 0.6,
    ground: [0xc9d6ea, 0xf4f8ff], road: [0x3d434d, 0xaab4c4], gravel: [0xa8b4c8, 0xdce4f2], shoulder: [0xb4c0d4, 0xe8eef8], leaf: 0x4d7f70, leafTop: 0xffffff,
    lamp: 0.2, beam: 0.09, tint: [1.05, 1.0, 0.95], shade: [0.9, 0.98, 1.14], sat: 1.08, expo: 0.95,
  },
  noite: {
    name: '🌙 Noite', snow: false, night: true,
    top: 0x04060c, mid: 0x182036, low: 0x232b45, hill: 0x0a0e18, fog: 0x0d111c, near: 60, far: 340,
    sun: 0x9fb6ff, sunPower: 0.7, sunAlt: 38, sunAz: 60, sky: 0x9fb0e0, soil: 0x1a1c22, hemi: 1.7, env: 0.7,
    ground: [0x14231a, 0x22352a], road: [0x2a2d35, 0x383b44], gravel: [0x3e3a34, 0x565046], shoulder: [0x3a3c42, 0x4a4c52], leaf: 0x1a4330, leafTop: 0x2d6044,
    lamp: 1, beam: 0.17, tint: [1.03, 1.0, 0.96], shade: [0.92, 0.98, 1.12], sat: 1.1, expo: 1.5,
  },
};
/** @param {string} id @returns {LookId} */
export const cleanLook = (id) => (Object.hasOwn(LOOKS, id) ? /** @type {LookId} */ (id) : 'tarde');

/** Número "sorteado" sempre igual para o mesmo ponto (0 a 1). @param {number} x @param {number} y @param {number} seed */
const hash = (x, y, seed) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/**
 * Ruído em camadas que emenda nas bordas (0 a 1). @param {number} n lado, em pontos
 * @param {number} cells quantas "manchas" na camada maior @param {number} oct camadas @param {number} seed
 */
export function noiseMap(n, cells, oct, seed) {
  const out = new Float32Array(n * n);
  let amp = 1, sum = 0;
  for (let o = 0; o < oct; o++, amp *= 0.5) {
    const c = cells << o;
    if (c > n) break;
    sum += amp;
    const g = new Float32Array(c * c);
    for (let y = 0; y < c; y++) for (let x = 0; x < c; x++) g[y * c + x] = hash(x, y, seed + o);
    for (let y = 0; y < n; y++) {
      const fy = (y / n) * c, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), r0 = y0 * c, r1 = ((y0 + 1) % c) * c;
      for (let x = 0; x < n; x++) {
        const fx = (x / n) * c, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % c;
        const a = g[r0 + x0] + (g[r0 + x1] - g[r0 + x0]) * sx, b = g[r1 + x0] + (g[r1 + x1] - g[r1 + x0]) * sx;
        out[y * n + x] += (a + (b - a) * sy) * amp;
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}

/** Relevo → mapa de normais (RGBA). @param {Float32Array} h @param {number} n @param {number} strength */
export function normalMap(h, n, strength) {
  const px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)]) * strength;
    const dy = (h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]) * strength;
    const l = Math.hypot(dx, dy, 1);
    px.set([Math.round((-dx / l * 0.5 + 0.5) * 255), Math.round((-dy / l * 0.5 + 0.5) * 255), Math.round((1 / l * 0.5 + 0.5) * 255), 255], (y * n + x) * 4);
  }
  return px;
}

/** @typedef {{ length: number, pts: { x: number, y: number }[], pose: (s: number) => { x: number, y: number, a: number } }} Path */

/** Menor distância (m) de um ponto até a pista. @param {Path} T @param {number} x @param {number} y */
export function clearance(T, x, y) {
  let best = Infinity;
  for (let i = 0; i < T.pts.length; i += 2) best = Math.min(best, Math.hypot(T.pts[i].x - x, T.pts[i].y - y));
  return best;
}
/** @param {Path} T @param {number} s @param {number} off */
export const beside = (T, s, off) => { const p = T.pose(s); return { x: p.x - Math.sin(p.a) * off, y: p.y + Math.cos(p.a) * off }; };

/** Lagos à beira da pista, sem encostar em nenhum trecho dela. @param {Path} T @param {number} r raio (m) @param {number} max */
export function lakes(T, r, max) {
  /** @type {{ x: number, y: number, s: number }[]} */
  const out = [];
  for (let s = 150; s < T.length - 60 && out.length < max; s += 25) {
    if (out.length && s - out[out.length - 1].s < 900) continue;
    for (const off of [-(r + 17), r + 17]) {
      const p = beside(T, s, off);
      if (clearance(T, p.x, p.y) < r + 14.5) continue;
      out.push({ ...p, s });
      break;
    }
  }
  return out;
}

/** Árvores fora da pista e dos lagos. @param {Path} T @param {{ x: number, y: number }[]} water @param {number} r */
export function forest(T, water, r) {
  const out = [];
  for (let i = 0, s = 0; s < T.length; i++, s += 4) {
    const off = (i % 2 ? 1 : -1) * (16.5 + hash(i, 1, 7) ** 1.5 * 44), p = beside(T, s + hash(i, 2, 7) * 4, off);
    if (clearance(T, p.x, p.y) < 15.5 || water.some((w) => Math.hypot(w.x - p.x, w.y - p.y) < r + 3)) continue;
    out.push({ ...p, k: 0.75 + hash(i, 3, 7) * 0.75, turn: hash(i, 4, 7) * 6.28 });
  }
  return out;
}

export const MAX_Q = 2; // 2 = completa, 1 = média, 0 = leve
/**
 * Qualidade automática: mede os quadros e, se o aparelho não acompanha, baixa
 * um nível. Se baixar não adiantou (ex.: iPhone em economia de bateria, que
 * trava em 30 por segundo), a culpa não é da imagem: volta ao nível de antes.
 * @param {number} level @param {number} [frames] quadros por medição
 */
export function autoQuality(level, frames = 75) {
  let n = -20, sum = 0, before = 0, settled = false; // os primeiros quadros são de carga
  return {
    get level() { return level; },
    /** @param {number} dt segundos do quadro @returns {boolean} mudou de nível? */
    frame(dt) {
      if (settled || dt > 0.5) return false; // aba parada não conta
      if (++n <= 0) return false;
      sum += dt;
      if (n < frames) return false;
      const avg = sum / n;
      n = -20; sum = 0;
      if (before && avg < 0.04 && avg > before * 0.88) { level++; before = 0; settled = true; return true; }
      if (avg > 0.029 && level > 0) { before = avg; level--; return true; }
      settled = true;
      return false;
    },
  };
}
