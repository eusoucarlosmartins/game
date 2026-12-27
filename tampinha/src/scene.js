// scene.js — a corrida em 3D: pista em relevo, tampinhas de metal, enfeites de
// brinquedo e câmera baixa. As regras continuam em race.js; aqui é só imagem.
// x do jogo = x da cena, y do jogo = z da cena, altura = y da cena.
import * as THREE from 'three';
import { SURFACES } from './tracks.js';
import { pointAt, inRange, nearestNear } from './track.js';
import { checkpointsFor } from './race.js';
import { placements, themeOf } from './scenery.js';
import { stage, look, many, waterMat, drawn, smooth } from '../../comum/cena.js';
import { kit, paint } from '../../tempestade/src/models.js';
import { surface } from '../../freada/src/effects.js';
import { treeGeo, palmGeo, umbrellaGeo, grassGeo, leaf } from '../../chupao/src/models.js';

/** Clima e chão de cada tipo de lugar @type {Record<string, { l: import('../../comum/cena.js').Look, g: [number, number] }>} */
const PLACES = {
  rua: { l: look({ mid: 0xe6cda8, fog: 0xd6bd98 }), g: [0x98908a, 0xc4bcb0] },
  terra: { l: look({ mid: 0xe9c39a, fog: 0xd9a876, far: 0.004 }), g: [0x8a5c34, 0xb98452] },
  jardim: { l: look({ top: 0x4f8cc4, mid: 0xdcd8b0, fog: 0xc0c294 }), g: [0x4a6e26, 0x88a044] },
  praia: { l: look({ top: 0x3f8fd0, mid: 0xb9d8e0, low: 0xffdca8, hill: 0x7fa3a8, fog: 0xd0d6c6, far: 0.002 }), g: [0xd6b880, 0xf0d9a8] },
  neve: { l: look({ top: 0x5f8fc8, mid: 0xd8dfe8, low: 0xffd8b8, hill: 0xaab8cc, fog: 0xc8d2de, sun: 0xffdcb4, sat: 1.05, amb: 1, expo: 1 }), g: [0xc4d2e4, 0xffffff] },
  mato: { l: look({ top: 0x6a97b0, mid: 0xd9cda6, fog: 0xb8b892, far: 0.004 }), g: [0x4c5f28, 0x86883f] },
  brasil: { l: look({ top: 0x4a90cc, mid: 0xe6d8ac, fog: 0xc8c496 }), g: [0x547a2a, 0x98a848] },
  f1: { l: look({ top: 0x4a88c8, mid: 0xe2d2b0, fog: 0xc4c09c }), g: [0x4a7a2e, 0x7f9c44] },
};
/** cor, poros e brilho de cada piso @type {Record<import('./tracks.js').Surface, Parameters<typeof surface>[0]>} */
const PAVE = {
  asfalto: { colors: [0x4a4a4c, 0x6e6c6a], n: 512, size: 9, cells: 7, bump: 1.4, rough: [0.6, 0.95], seed: 3, grain: 0.9 },
  barro: { colors: [0x8a4e26, 0xba7842], n: 512, size: 8, cells: 6, bump: 2.6, rough: [0.75, 1], seed: 5, grain: 0.45 },
  grama: { colors: [0x3f7428, 0x78a63c], n: 512, size: 6, cells: 6, bump: 3.4, rough: [0.85, 1], seed: 7, grain: 1.1 },
  lama: { colors: [0x2c1a0e, 0x5a3c22], size: 5, cells: 4, bump: 1.6, rough: [0.08, 0.5], seed: 9, grain: 0.15 },
  areia: { colors: [0xd0ac6c, 0xf0d69c], n: 512, size: 7, cells: 6, bump: 2.6, rough: [0.85, 1], seed: 11, grain: 0.4 },
  cascalho: { colors: [0x6e675e, 0xb4aca0], n: 512, size: 5, cells: 16, bump: 4, rough: [0.8, 1], seed: 13, grain: 1 },
  neve: { colors: [0xc8d6ea, 0xffffff], n: 512, size: 8, cells: 5, bump: 1.6, rough: [0.35, 0.8], seed: 15, grain: 0.3 },
};
const M = paint(0.55, 0.15), DULL = paint(0.92, 0), RUTS = new Set(['barro', 'areia', 'lama', 'neve', 'grama', 'cascalho']);

/** Altura do terreno: a pista sobe e desce nas ladeiras; longe dela, morros. @param {import('./track.js').Track} T @param {boolean} sea */
export function relief(T, sea) {
  const N = Math.max(24, Math.min(150, Math.round(T.length / 2))), h = [0], px = [], pz = [];
  const slope = Array.from({ length: N }, (_, i) => { const s = ((i + 0.5) / N) * T.length; for (const g of T.def.slopes || []) if (inRange(T, s, g)) return g.grade * 0.05; return 0; });
  for (let i = 0; i < N; i++) h.push(h[i] + slope[i] * T.length / N);
  const drift = h[N] / N; let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < N; i++) { h[i] -= drift * i; lo = Math.min(lo, h[i]); hi = Math.max(hi, h[i]); }
  const k = hi - lo > 6 ? 6 / (hi - lo) : 1;
  for (let i = 0; i < N; i++) { const p = pointAt(T, (i / N) * T.length); px.push(p.x); pz.push(p.y); h[i] = (h[i] - lo) * k; }
  const shore = T.bounds.y1 - 2;
  return (/** @type {number} */ x, /** @type {number} */ z) => {
    let w = 0, s = 0, m = Infinity;
    for (let i = 0; i < N; i++) { const d = (px[i] - x) ** 2 + (pz[i] - z) ** 2, q = 1 / (d + 2) ** 2; w += q; s += q * h[i]; if (d < m) m = d; }
    const d = Math.sqrt(m) - T.half;
    let y = s / w + (Math.sin(x / 4.1 + z / 7) + Math.sin(z / 5.3 - x / 9)) * 0.14 * smooth((d - 0.8) / 4) + (Math.sin(x / 31 + z / 47) + Math.sin(z / 27 - x / 39) + 1.5) * 4.5 * smooth((d - 22) / 70);
    if (sea) y -= (y + 3) * smooth((z - shore) / 9);
    return y;
  };
}

/** Tampinha: serrilha embaixo, borda redonda em cima. */
function capGeo() {
  const seg = 84, prof = [[0.36, 0.02], [0.5, 0], [0.485, 0.09], [0.455, 0.2], [0.41, 0.27], [0.35, 0.29], [0, 0.295]], P = [], I = [];
  prof.forEach(([r, y], j) => { for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2, k = j < 3 ? 1 + Math.cos(a * 21) * 0.055 * (j === 2 ? 0.5 : 1) : 1; P.push(Math.cos(a) * r * k, y, Math.sin(a) * r * k); if (j < prof.length - 1 && i < seg) { const n = j * (seg + 1) + i; I.push(n, n + seg + 1, n + 1, n + 1, n + seg + 1, n + seg + 2); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
// ---- enfeites: [modelo, brilhante?] ----
const pine = (/** @type {boolean} */ snow) => { const K = kit().bar(0x5a4028, [0, -0.2, 0], [0, 0.9, 0], 0.16, 0.13); for (let i = 0; i < 4; i++) { K.add(new THREE.ConeGeometry(1.15 - i * 0.24, 1.25, 11).translate(0, 1.2 + i * 0.72, 0), [0x1f4a2a, 0x285a32, 0x32683a, 0x3c7542][i]); if (snow) K.add(new THREE.ConeGeometry(0.86 - i * 0.2, 0.75, 11).translate(0, 1.53 + i * 0.72, 0), 0xf4f8ff); } return K.geometry(); };
/** @type {Record<string, [() => THREE.BufferGeometry, boolean]>} */
const MODEL = {
  tree: [() => treeGeo(0x3a6426, 0x96ae48, 1).scale(0.72, 0.72, 0.72), false], pine: [() => pine(false), false], snowpine: [() => pine(true), false],
  palm: [() => palmGeo().scale(0.62, 0.62, 0.62), false], umbrella: [() => umbrellaGeo().scale(0.8, 0.8, 0.8), true], tuft: [() => grassGeo().scale(0.75, 0.75, 0.75), false],
  bush: [() => { const K = kit(); for (const [x, z, r] of [[-0.35, 0, 0.5], [0.4, 0.1, 0.48], [0, -0.3, 0.55]]) K.add(leaf(r, x * 7, true, 1).translate(x, r * 0.6, z), r > 0.5 ? 0x6f9a3c : 0x4a7a30); return K.geometry(); }, false],
  flowers: [() => { const K = kit(); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.2 + (i % 4) * 0.18, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.35 + (i % 3) * 0.12; K.bar(0x4f8030, [x, 0, z], [x, h, z], 0.025, 0.025, 4).ball(0xffffff, x, h, z, 0.12, 0.06, 0.12).ball(0xe0a020, x, h + 0.04, z, 0.045); } return K.geometry(); }, false],
  rock: [() => leaf(0.75, 5, false, 1).translate(0, 0.25, 0), false],
  car: [() => { const K = kit().box(0xffffff, 0, 0.62, 0, 3.6, 0.55, 1.6).box(0xffffff, 0, 0.42, 0, 3.7, 0.18, 1.5).box(0x1c262c, -0.1, 1.08, 0, 1.9, 0.5, 1.36).box(0xffffff, -0.1, 1.36, 0, 1.7, 0.1, 1.3).box(0xfff0c0, 1.82, 0.65, 0.5, 0.06, 0.18, 0.3).box(0xfff0c0, 1.82, 0.65, -0.5, 0.06, 0.18, 0.3).box(0xb02018, -1.82, 0.68, 0, 0.05, 0.14, 1.3); for (const x of [-1.1, 1.15]) for (const z of [-0.78, 0.78]) K.bar(0x1c1a18, [x, 0.34, z - 0.12], [x, 0.34, z + 0.12], 0.36, 0.36, 14).bar(0xb0aca4, [x, 0.34, z - 0.13], [x, 0.34, z + 0.13], 0.18, 0.18, 10); return K.geometry(); }, true],
  house: [() => { const K = kit().box(0xf0e4cc, 0, 1.15, 0, 4.4, 2.3, 3.4).box(0x6a4428, 0.9, 0.75, 1.72, 0.8, 1.5, 0.08).box(0x5f8ca0, -1, 1.25, 1.72, 1, 0.9, 0.08).box(0xffffff, -1, 1.25, 1.74, 0.08, 0.95, 0.08).box(0x9a5a40, 1.5, 3.1, -0.6, 0.5, 1, 0.5); for (const s of [-1, 1]) { K.box(0xb8583a, 0, 2.85, s * 1.02, 5, 0.14, 2.5, [s * 0.55, 0, 0]); for (let i = 0; i < 8; i++) K.box(0x9a452c, -2.2 + i * 0.63, 2.94, s * 1.02, 0.08, 0.06, 2.5, [s * 0.55, 0, 0]); } K.box(0xf0e4cc, 0, 2.7, 0, 4.3, 0.9, 1.4); return K.geometry(); }, false],
  drain: [() => { const K = kit().box(0x3a3a3a, 0, 0.02, 0, 1.6, 0.06, 1.1); for (let i = 0; i < 5; i++) K.box(0x111111, -0.55 + i * 0.27, 0.055, 0, 0.13, 0.02, 0.8); return K.geometry(); }, true],
  leaf: [() => { const K = kit(); for (let i = 0; i < 4; i++) K.add(new THREE.CircleGeometry(0.22, 6).scale(1, 0.55, 1).rotateX(-1.4).rotateY(i * 1.9).translate(Math.cos(i * 2) * 0.35, 0.07, Math.sin(i * 2) * 0.35), [0xc87f1c, 0xa84c1c, 0x8a9a30, 0xd0a030][i]); return K.geometry(); }, false],
  shell: [() => { const K = kit(); for (let i = 0; i < 6; i++) K.bar(i % 2 ? 0xffe0cc : 0xf0b0a0, [0, 0.03, 0], [Math.cos(i * 0.36 - 0.9) * 0.45, 0.09, Math.sin(i * 0.36 - 0.9) * 0.45], 0.03, 0.1, 6); return K.geometry(); }, true],
  ball: [() => { const K = kit(); ['#d83028', '#ffffff', '#2868c0', '#ffffff', '#f0b820', '#ffffff'].forEach((c, i) => K.add(new THREE.SphereGeometry(0.72, 8, 12, i * 1.0472, 1.0472).translate(0, 0.7, 0), /** @type {any} */ (c))); return K.geometry(); }, true],
  castle: [() => { const K = kit().box(0xd8b070, 0, 0.45, 0, 1.6, 0.9, 1.6).box(0xc89c5c, 0, 1, 0, 0.9, 0.7, 0.9); for (const x of [-0.8, 0.8]) for (const z of [-0.8, 0.8]) K.bar(0xdcb678, [x, 0, z], [x, 1.2, z], 0.36, 0.3, 10).add(new THREE.ConeGeometry(0.38, 0.5, 10).translate(x, 1.45, z), 0xc89c5c); return K.bar(0x6a5030, [0, 1.3, 0], [0, 2, 0], 0.03).box(0xd83028, 0.25, 1.85, 0, 0.5, 0.28, 0.03).geometry(); }, false],
  snowman: [() => kit().ball(0xf4f8ff, 0, 0.7, 0, 0.8).ball(0xf4f8ff, 0, 1.75, 0, 0.55).ball(0xf4f8ff, 0, 2.5, 0, 0.38).bar(0xe07818, [0, 2.5, 0.3], [0, 2.46, 0.8], 0.08, 0.01).ball(0x111111, 0.14, 2.62, 0.32, 0.05).ball(0x111111, -0.14, 2.62, 0.32, 0.05).bar(0xc83028, [0, 2.08, 0], [0, 2.22, 0], 0.4, 0.38, 14).bar(0x222222, [0, 2.78, 0], [0, 2.82, 0], 0.5, 0.5, 14).bar(0x222222, [0, 2.8, 0], [0, 3.2, 0], 0.3, 0.3, 14).geometry(), false],
  tires: [() => { const K = kit(); for (const [x, z] of [[-0.55, -0.3], [0.55, -0.3], [0, 0.55]]) for (let i = 0; i < 3; i++) K.add(new THREE.TorusGeometry(0.38, 0.17, 7, 16).rotateX(Math.PI / 2).translate(x, 0.17 + i * 0.32, z), i === 1 ? 0xd8d4cc : [0x1c1a18, 0, 0xc03024][i]); return K.geometry(); }, true],
  flag: [() => kit().bar(0xc8c4bc, [0, 0, 0], [0, 2.6, 0], 0.05).box(0xffffff, 0.55, 2.2, 0, 1.1, 0.7, 0.03).geometry(), true],
  stand: [() => { const K = kit(), C = [0xd83028, 0xf0b820, 0x2868c0, 0xffffff, 0x28984c, 0xe87820]; for (let r = 0; r < 4; r++) { K.box(0x8a8680, 0, 0.3 + r * 0.32, 1.4 - r * 0.95, 7, 0.6 + r * 0.64, 0.95); for (let i = 0; i < 13; i++) if ((i * 7 + r * 5) % 6) { const x = -3 + i * 0.5, y = 0.75 + r * 0.64, z = 1.4 - r * 0.95; K.box(C[(i * 5 + r * 3) % 6], x, y, z, 0.28, 0.36, 0.22).ball(0xb87a50, x, y + 0.3, z, 0.12); } } for (const x of [-3.3, 0, 3.3]) K.bar(0xd8d4cc, [x, 2, -2.2], [x, 4.1, -2.2], 0.07); return K.box(0xc83028, 0, 4.15, -0.7, 7.4, 0.1, 3.8, [0.08, 0, 0]).geometry(); }, false],
};
const TINT = { car: [0xc83028, 0x2860b8, 0xe8a020, 0x289068, 0xe8e4dc], flowers: [0xf04468, 0xf8c820, 0xe080e8, 0xffffff, 0xf88c3c], rock: [0x8b8880, 0x7c746c, 0xa09890], flag: [0xe03830, 0x28a050, 0xf8c820, 0x3878d0], tree: [0xffffff, 0xe4f0c8, 0xf4e0b0], tuft: [0x86a048, 0x6f8c38] };
/** @type {Map<string, THREE.BufferGeometry>} */
const cache = new Map();
/** @type {Map<string, THREE.MeshStandardMaterial>} */
const paved = new Map();
const model = (/** @type {string} */ n) => { let g = cache.get(n); if (!g) { g = MODEL[n][0](); cache.set(n, g); } return g; };

/** @param {HTMLCanvasElement} canvas @param {number} quality */
export function createScene(canvas, quality) {
  const S = stage(canvas, { sun: [-0.62, 0.5, -0.5], quality }), { scene, camera } = S;
  const pave = (/** @type {import('./tracks.js').Surface} */ k, /** @type {number} */ level) => { const id = k + level; let m = paved.get(id); if (!m) { m = surface(PAVE[k]); m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -level * 3; paved.set(id, m); } return m; };
  const flat = (/** @type {number} */ level, transparent = false) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, transparent, opacity: transparent ? 0.75 : 1, polygonOffset: true, polygonOffsetFactor: -level * 3, polygonOffsetUnits: -level * 3 });
  const chalkMat = flat(4, true), boldMat = flat(4);
  let world = new THREE.Group(), H = (/** @type {number} */ x, /** @type {number} */ z) => 0 * (x + z), W = 1, HH = 1;
  /** @type {import('./track.js').Track | null} */ let built = null;
  /** @type {{ x: number, y: number, a: number, w: number }[]} */ let ramps = [];

  /** Faixa ao longo da pista. @param {import('./track.js').Track} T @param {number} s0 @param {number} s1 @param {number} o0 @param {number} o1 @param {number} up @param {THREE.Material} mat @param {(s: number) => THREE.Color} [color] */
  function ribbon(T, s0, s1, o0, o1, up, mat, color) {
    const n = Math.max(2, Math.ceil((s1 - s0) / 0.6)), m = Math.max(1, Math.round(Math.abs(o1 - o0) / 0.8)), P = [], U = [], C = [], I = [], w = new THREE.Color(1, 1, 1);
    for (let i = 0; i <= n; i++) {
      const s = s0 + ((s1 - s0) * i) / n, p = pointAt(T, s), a = pointAt(T, s - 0.5), b = pointAt(T, s + 0.5), dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, c = color ? color(s) : w;
      for (let j = 0; j <= m; j++) { const o = o0 + ((o1 - o0) * j) / m, x = p.x - (dy / l) * o, z = p.y + (dx / l) * o; P.push(x, H(x, z) + up, z); U.push(x, z); C.push(c.r, c.g, c.b); if (i < n && j < m) { const k = i * (m + 1) + j; I.push(k, k + 1, k + m + 1, k + 1, k + m + 2, k + m + 1); } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
    const N = g.attributes.normal; for (let i = 0; i < N.count; i++) if (N.getY(i) < 0) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i));
    /** @type {THREE.Material} */ (mat).side = THREE.DoubleSide;
    const mesh = S.floor(new THREE.Mesh(g, mat)); mesh.frustumCulled = false; world.add(mesh); return mesh;
  }
  /** Riscos no chão: cada um é um traço grosso entre dois pontos. @param {{ x0: number, y0: number, x1: number, y1: number, w: number, c: THREE.Color }[]} list @param {number} up @param {THREE.Material} mat */
  function strokes(list, up, mat) {
    const P = [], C = [], NN = [];
    for (const q of list) { const l = Math.hypot(q.x1 - q.x0, q.y1 - q.y0) || 1, nx = (-(q.y1 - q.y0) / l) * q.w / 2, ny = ((q.x1 - q.x0) / l) * q.w / 2, n = Math.max(1, Math.ceil(l / 0.8)); for (let i = 0; i < n; i++) { const A = [q.x0 + ((q.x1 - q.x0) * i) / n, q.y0 + ((q.y1 - q.y0) * i) / n], B = [q.x0 + ((q.x1 - q.x0) * (i + 1)) / n, q.y0 + ((q.y1 - q.y0) * (i + 1)) / n]; for (const [p, s] of /** @type {[number[], number][]} */ ([[A, 1], [B, 1], [A, -1], [B, 1], [B, -1], [A, -1]])) { const x = p[0] + nx * s, z = p[1] + ny * s; P.push(x, H(x, z) + up, z); C.push(q.c.r, q.c.g, q.c.b); NN.push(0, 1, 0); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3));
    mat.side = THREE.DoubleSide; const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.frustumCulled = false; world.add(m);
  }

  /** @param {import('./track.js').Track} T */
  function build(T) {
    scene.remove(world); world.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); else if (o instanceof THREE.Mesh && !cache.has(o.userData.k)) o.geometry.dispose(); }); S.clearFloors(); world = new THREE.Group(); scene.add(world); built = T;
    const def = T.def, theme = themeOf(def), place = PLACES[theme], sea = theme === 'praia', B = T.bounds, half = T.half; S.setLook(place.l);
    H = relief(T, sea);
    // chão: malha fina perto da pista, larga até o horizonte
    const axis = (/** @type {number} */ a, /** @type {number} */ b) => { const out = [], n = Math.ceil((b - a + 16) / Math.max(1, (b - a) / 130)); for (let i = 14; i > 0; i--) out.push(a - 8 - 2 * i - 1.4 * i * i); for (let i = 0; i <= n; i++) out.push(a - 8 + ((b - a + 16) * i) / n); for (let i = 1; i <= 14; i++) out.push(b + 8 + 2 * i + 1.4 * i * i); return out; };
    const X = axis(B.x0, B.x1), Z = axis(B.y0, B.y1), P = [], U = [], C = [], I = [], a = new THREE.Color(place.g[0]), b = new THREE.Color(place.g[1]), c = new THREE.Color(), wet = new THREE.Color(0x9a7c50);
    const lift = T.length / 150 > 1 ? 0.06 : 0.04;
    Z.forEach((z, j) => X.forEach((x, i) => {
      const y = H(x, z), m = 0.5 + 0.28 * Math.sin(x / 9 + Math.sin(z / 13) * 2) * Math.cos(z / 11 - x / 31) + 0.22 * Math.sin(x / 3.3 + z / 2.7 + Math.sin(x / 7) * 3);
      P.push(x, y, z); U.push(x, z); c.copy(a).lerp(b, m); if (sea) c.lerp(wet, smooth((0.5 - y) / 0.8) * 0.8); C.push(c.r, c.g, c.b);
      if (i < X.length - 1 && j < Z.length - 1) { const k = j * X.length + i; I.push(k, k + X.length, k + 1, k + 1, k + X.length, k + X.length + 1); }
    }));
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); gg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); gg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); gg.setIndex(I); gg.computeVertexNormals();
    const gm = surface({ colors: [0xc6c6c0, 0xffffff], n: 512, size: 13, cells: 9, bump: 2.6, rough: [0.85, 1], seed: 21, grain: theme === 'rua' ? 0.5 : 0.9 }); gm.vertexColors = true;
    const gr = S.floor(new THREE.Mesh(gg, gm)); gr.frustumCulled = false; world.add(gr);
    if (sea) {
      const w = X[X.length - 1] - X[0], g = new THREE.PlaneGeometry(w, 420, 120, 90).rotateX(-Math.PI / 2).translate((X[0] + X[X.length - 1]) / 2, -0.55, B.y1 + 208), p = g.attributes.position, dp = new Float32Array(p.count);
      for (let i = 0; i < p.count; i++) dp[i] = p.getZ(i) > B.y1 + 60 ? 2.4 : -0.55 - H(p.getX(i), p.getZ(i));
      g.setAttribute('depth', new THREE.BufferAttribute(dp, 1)); const m = new THREE.Mesh(g, waterMat(S, { deep: 0x0b6a80, shallow: 0x55c2b4, sky: place.l.mid, fog: place.l.fog }, 0.6)); m.frustumCulled = false; m.renderOrder = 1; world.add(m);
    }
    // pista, trechos de outro piso, borda de giz ou zebra
    const L = T.length, chalk = new THREE.Color(SURFACES[def.surface].chalk), dark = new THREE.Color(0x14161a), red = new THREE.Color(0xc82820), white = new THREE.Color(0xf4f0e6);
    ribbon(T, 0, L, -half, half, lift, pave(def.surface, 1));
    for (const g of def.segments || []) ribbon(T, g.from * L, (g.to < g.from ? g.to + 1 : g.to) * L, -half + 0.05, half - 0.05, lift + 0.012, pave(g.surface, 2));
    for (const s of [-1, 1]) {
      if (theme === 'f1' || theme === 'brasil') ribbon(T, 0, L, s * half, s * (half + 0.5), lift + 0.02, flat(3), (q) => (Math.floor(q / 0.9) % 2 ? red : white));
      ribbon(T, 0, L, s * (half - 0.04), s * (half + 0.1), lift + 0.03, chalkMat, () => chalk);
    }
    /** @type {{ x0: number, y0: number, x1: number, y1: number, w: number, c: THREE.Color }[]} */
    const soft = [], bold = [];
    const line = (/** @type {any[]} */ to, /** @type {{ x: number, y: number, a: number }} */ p, /** @type {number[]} */ q, /** @type {number} */ w, /** @type {THREE.Color} */ col) => { const k = Math.cos(p.a), n = Math.sin(p.a); to.push({ x0: p.x + q[0] * k - q[1] * n, y0: p.y + q[0] * n + q[1] * k, x1: p.x + q[2] * k - q[3] * n, y1: p.y + q[2] * n + q[3] * k, w, c: col }); };
    for (let s = 8; s < L - 4; s += 9) { const p = pointAt(T, s); line(soft, p, [-0.6, -0.45, 0, 0], 0.14, chalk); line(soft, p, [-0.6, 0.45, 0, 0], 0.14, chalk); }
    for (const g of def.slopes || []) { const from = g.from * L, to = (g.to < g.from ? g.to + 1 : g.to) * L, col = new THREE.Color(g.grade > 0 ? 0xffa030 : 0x60c8ff); for (let s = from + 1; s < to - 0.5; s += 2.2) { const p = pointAt(T, s); for (const o of [-half * 0.62, half * 0.62]) { line(soft, p, [-0.35, o - 0.5, 0.2, o], 0.16, col); line(soft, p, [-0.35, o + 0.5, 0.2, o], 0.16, col); } } }
    const checks = checkpointsFor(T), sq = def.width / 8, p0 = pointAt(T, 0);
    for (const p of checks) for (let o = -half + 0.2; o < half; o += 0.65) line(soft, p, [0, o, 0, Math.min(half, o + 0.35)], 0.13, chalk);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) line(bold, p0, [-sq + j * sq, -half + (i + 0.5) * sq, j * sq, -half + (i + 0.5) * sq], sq, (i + j) % 2 ? dark : white);
    if (theme === 'rua') { for (let x = B.x0 - 12; x < B.x1 + 12; x += 5) soft.push({ x0: x, y0: B.y0 - 12, x1: x, y1: B.y1 + 12, w: 0.07, c: new THREE.Color(0x5a544c) }); for (let y = B.y0 - 12; y < B.y1 + 12; y += 5) soft.push({ x0: B.x0 - 12, y0: y, x1: B.x1 + 12, y1: y, w: 0.07, c: new THREE.Color(0x5a544c) }); }
    // desenhos de giz na calçada
    const parts = placements(T, { x0: B.x0 - 14, y0: B.y0 - 14, x1: B.x1 + 14, y1: B.y1 + 14 }), rough = [];
    const nearTrack = (/** @type {{x:number,y:number}} */ p, /** @type {number} */ d) => T.pts.some((q) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < d * d);
    for (const p of parts) {
      if (p.name === 'hopscotch') [[0, 1.6], [0, 0.6], [-0.5, -0.4], [0.5, -0.4], [0, -1.4]].forEach(([x, y]) => { for (const [u, v, r, t] of [[-0.5, -0.5, 0.5, -0.5], [0.5, -0.5, 0.5, 0.5], [0.5, 0.5, -0.5, 0.5], [-0.5, 0.5, -0.5, -0.5]]) rough.push({ x0: p.x + x + u, y0: p.y + y + v, x1: p.x + x + r, y1: p.y + y + t, w: 0.09, c: white }); });
      if (p.name === 'chalk') { const col = new THREE.Color([0xfde047, 0xf9a8d4, 0x93c5fd][Math.floor(Math.abs(p.x * 7)) % 3]); for (let k = 0; k < 10; k++) { const t = k * 0.6283, u = t + 0.6283; rough.push({ x0: p.x + Math.cos(t) * 0.5, y0: p.y + Math.sin(t) * 0.5, x1: p.x + Math.cos(u) * 0.5, y1: p.y + Math.sin(u) * 0.5, w: 0.1, c: col }, { x0: p.x + Math.cos(t) * 0.7, y0: p.y + Math.sin(t) * 0.7, x1: p.x + Math.cos(t) * 1.05, y1: p.y + Math.sin(t) * 1.05, w: 0.1, c: col }); } }
    }
    // o giz do piso da calçada passa por baixo da pista
    strokes(soft.filter((q) => q.w > 0.08), lift + 0.04, chalkMat); strokes([...soft.filter((q) => q.w <= 0.08), ...rough], 0.03, chalkMat); strokes(bold, lift + 0.045, boldMat);
    // poças
    for (const p of def.patches || []) {
      const g = new THREE.CircleGeometry(1, 40, 0, Math.PI * 2).rotateX(-Math.PI / 2), rings = new THREE.RingGeometry(0.001, 1, 40, 5).rotateX(-Math.PI / 2), q = rings.attributes.position, uv = rings.attributes.uv; g.dispose();
      for (let i = 0; i < q.count; i++) { const t = Math.atan2(q.getZ(i), q.getX(i)), r = Math.hypot(q.getX(i), q.getZ(i)) * p.r * (0.95 + 0.06 * Math.sin(t * 5 + p.x)), x = p.x + Math.cos(t) * r, z = p.y + Math.sin(t) * r; q.setXYZ(i, x, H(x, z) + lift + 0.02, z); uv.setXY(i, x, z); }
      rings.computeVertexNormals(); const m = S.floor(new THREE.Mesh(rings, pave(p.surface, 3))); world.add(m);
    }
    // rampas de madeira
    ramps = (def.jumps || []).map((j) => { const p = pointAt(T, j.at * L); return { x: p.x, y: p.y, a: p.a, w: def.width * 0.46 }; });
    for (const r of ramps) {
      const K = kit(), n = 7; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = -1.7 + t * 1.9, h = t * t * 0.55; K.box(i % 2 ? 0xb07840 : 0x9a6430, x, h, 0, 1.9 / n - 0.03, 0.07, r.w * 2, [0, 0, Math.atan(2 * t * 0.55 / 1.9)]); } for (const s of [-1, 1]) K.box(0x7a4a24, 0.05, 0.22, s * (r.w - 0.1), 0.14, 0.48, 0.14).box(0xf0b820, 0.18, 0.5, s * r.w * 0.5, 0.05, 0.1, r.w * 0.9);
      const m = K.mesh(DULL); m.position.set(r.x, H(r.x, r.y) + lift, r.y); m.rotation.y = -r.a; world.add(m);
    }
    // pedrinhas, bandeirinhas com número, postes da largada
    if (def.stones?.length) { const m = many(model('rock'), DULL, def.stones.map((s, i) => ({ x: s.x, z: s.y, y: H(s.x, s.y) - 0.05, k: s.r / 0.72, a: i * 2, c: 0xb0a698 }))); world.add(m); }
    const pole = kit().bar(0xe8e2d4, [0, 0, 0], [0, 1.9, 0], 0.045).box(0xe03428, 0.45, 1.62, 0, 0.9, 0.55, 0.03).geometry(), poles = [];
    checks.forEach((p, i) => {
      const o = -half - 0.45, x = p.x - Math.sin(p.a) * o, z = p.y + Math.cos(p.a) * o; if (nearTrack({ x, y: z }, half)) return;
      poles.push({ x, z, y: H(x, z), a: -p.a + 1.57 });
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: drawn(64, (k) => { k.font = 'bold 46px "Baloo 2", system-ui'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.lineWidth = 9; k.strokeStyle = '#1a1410'; k.strokeText(String(i + 1), 32, 35); k.fillStyle = '#fff'; k.fillText(String(i + 1), 32, 35); }), fog: false, toneMapped: false })); s.scale.setScalar(0.9); s.position.set(x, H(x, z) + 2.4, z); world.add(s);
    });
    world.add(many(pole, M, poles));
    { const K = kit(); for (const s of [-1, 1]) { const z = s * (half + 0.5); K.bar(0xe8e2d4, [0, 0, z], [0, 3.1, z], 0.09); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) K.box((i + j) % 2 ? 0x16161a : 0xf4f0e6, 0.2 + i * 0.28, 2.9 - j * 0.28, z, 0.28, 0.28, 0.04); } const m = K.mesh(M); m.position.set(p0.x, H(p0.x, p0.y), p0.y); m.rotation.y = -p0.a; world.add(m); }
    // enfeites em volta, mais um cinturão de mato ao longe
    /** @type {Record<string, any[]>} */ const by = {};
    const put = (/** @type {string} */ n, /** @type {number} */ x, /** @type {number} */ z, k = 1) => { const v = Math.abs(Math.sin(x * 12.9 + z * 78.2) * 437.58) % 1, C2 = /** @type {any} */ (TINT)[n]; let ang = v * 6.283; if (n === 'house' || n === 'stand' || n === 'car') { let best = Infinity, bx = 0, bz = 0; for (const q of T.pts) { const d = (q.x - x) ** 2 + (q.y - z) ** 2; if (d < best) { best = d; bx = q.x; bz = q.y; } } ang = Math.atan2(bx - x, bz - z) + (n === 'car' ? 1.57 : 0); } (by[n] ||= []).push({ x, z, y: H(x, z) - 0.03, a: ang, k: k * (0.88 + v * 0.3), c: C2 ? C2[Math.floor(v * 997) % C2.length] : 0xffffff }); };
    for (const p of parts) if (MODEL[p.name]) put(p.name, p.x, p.y);
    const wild = { rua: ['tree', 'house'], terra: ['tree', 'tuft'], jardim: ['tree', 'tree', 'bush'], praia: ['palm'], neve: ['snowpine'], mato: ['pine', 'pine', 'tree'], brasil: ['tree', 'palm'], f1: ['tree'] }[theme] || ['tree'];
    for (let i = 0; i < 150; i++) { const t = i * 2.399, r = 1 + 0.75 * Math.sqrt((i + 1) / 150), x = (B.x0 + B.x1) / 2 + Math.cos(t) * r * ((B.x1 - B.x0) / 2 + 16), z = (B.y0 + B.y1) / 2 + Math.sin(t) * r * ((B.y1 - B.y0) / 2 + 16); if (!(sea && z > B.y1 - 3) && !nearTrack({ x, y: z }, 14)) put(wild[i % wild.length], x, z, 1.25); }
    for (const [n, l] of Object.entries(by)) { const m = many(model(n), MODEL[n][1] ? M : DULL, l, !['leaf', 'drain', 'shell', 'tuft'].includes(n)); m.userData.k = n; world.add(m); }
    count = 0; ruts.count = 0;
  }

  // ---- tampinhas, mira e marcas ----
  const body = capGeo(), disc = new THREE.CircleGeometry(0.335, 40).rotateX(-Math.PI / 2).translate(0, 0.3, 0);
  /** @type {Map<number, { g: THREE.Group, m: THREE.MeshStandardMaterial, t: THREE.MeshStandardMaterial, key: string, lx: number, lz: number }>} */
  const caps = new Map();
  const capOf = (/** @type {number} */ i, /** @type {any} */ c) => {
    let o = caps.get(i);
    if (!o) { const m = new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.55 }), t = new THREE.MeshStandardMaterial({ roughness: 0.5 }), g = new THREE.Group(), a = new THREE.Mesh(body, m), b = new THREE.Mesh(disc, t); a.castShadow = a.receiveShadow = b.receiveShadow = true; g.add(a, b); scene.add(g); o = { g, m, t, key: '', lx: c.x, lz: c.y }; caps.set(i, o); }
    const key = c.color + c.emblem;
    if (o.key !== key) { o.key = key; o.m.color.set(c.color); o.t.map?.dispose(); o.t.map = drawn(128, (k) => { k.fillStyle = '#fbf6ea'; k.fillRect(0, 0, 128, 128); k.strokeStyle = c.color; k.lineWidth = 7; k.beginPath(); k.arc(64, 64, 57, 0, 7); k.stroke(); k.font = '74px system-ui'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillStyle = '#222'; k.fillText(c.emblem, 64, 69); }); o.t.needsUpdate = true; }
    return o;
  };
  const RUT = 700, ruts = new THREE.InstancedMesh(new THREE.CircleGeometry(0.4, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1c1208, transparent: true, opacity: 0.13, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -14, polygonOffsetUnits: -14 }), RUT); ruts.frustumCulled = false; ruts.count = 0; scene.add(ruts);
  let count = 0;
  const dash = new THREE.InstancedMesh(new THREE.ShapeGeometry(new THREE.Shape([[0.22, 0], [-0.12, 0.26], [-0.2, 0.16], [0.02, 0], [-0.2, -0.16], [-0.12, -0.26]].map(([x, y]) => new THREE.Vector2(x, y)))).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false, depthTest: false, toneMapped: false, fog: false, side: THREE.DoubleSide }), 16); dash.frustumCulled = false; dash.renderOrder = 8; scene.add(dash);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.72, 44).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd23c, transparent: true, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -20, polygonOffsetUnits: -20 })); scene.add(ring);
  const dummy = new THREE.Object3D(), col = new THREE.Color(), eye = new THREE.Vector3(), aimAt = new THREE.Vector3(), low = new THREE.Color(0xffffff), high = new THREE.Color(0xff5a20), tan = new THREE.Color();
  const cam = { yaw: 0, x: 0, z: 0, y: 0, over: 0, turn: 0, fresh: true };
  const rampH = (/** @type {number} */ x, /** @type {number} */ y) => { for (const r of ramps) { const dx = x - r.x, dy = y - r.y, u = dx * Math.cos(r.a) + dy * Math.sin(r.a), v = -dx * Math.sin(r.a) + dy * Math.cos(r.a); if (u > -1.7 && u < 0.2 && Math.abs(v) < r.w) return ((u + 1.7) / 1.9) ** 2 * 0.55 + 0.04; } return 0; };

  return {
    setQuality: S.setQuality, info: () => S.renderer.info.render, S,
    /** @param {number} w @param {number} h */
    resize(w, h) { W = w; HH = h; camera.fov = w < h ? 58 : 46; S.resize(w, h); },
    /** Nova corrida: a câmera começa já no lugar. */
    reset() { cam.fresh = true; },
    /** @param {number} px @param {number} py */
    toWorld(px, py) { const p = S.ground(px, py, cam.y); return { x: p.x, y: p.z }; },
    /**
     * @param {CanvasRenderingContext2D} c textos por cima @param {import('./race.js').Race} R
     * @param {{ aim: number | null, power: number, fx: any[], t: number, follow: { x: number, y: number }, dt: number, overview: boolean, holding: boolean, dpr: number, idle?: boolean }} o
     */
    render(c, R, o) {
      const T = R.T; if (built !== T) { build(T); cam.fresh = true; }
      const dt = o.dt, me = R.caps[R.turn], lift = 0.05;
      // tampinhas
      for (const [i, k] of caps) k.g.visible = i < R.caps.length;
      R.caps.forEach((cp, i) => {
        const k = capOf(i, cp), h = cp.air > 0 && cp.airT > 0 ? Math.sin(Math.PI * (1 - cp.air / cp.airT)) : 0, v = Math.hypot(cp.vx, cp.vy), spin = /** @type {any} */ (cp).spin || 0, g = H(cp.x, cp.y) + lift;
        k.g.position.set(cp.x, g + (h > 0 ? 0.55 + h * 1.5 : rampH(cp.x, cp.y)), cp.y);
        const e = 0.6, sx = Math.atan((H(cp.x + e, cp.y) - H(cp.x - e, cp.y)) / (2 * e)), sz = Math.atan((H(cp.x, cp.y + e) - H(cp.x, cp.y - e)) / (2 * e)), wob = Math.min(0.07, v * 0.006);
        k.g.rotation.set(-sz + Math.sin(o.t * 31 + i) * wob + h * 0.35, -spin, sx + Math.cos(o.t * 27 + i) * wob, 'XZY');
        k.g.visible = !(/** @type {any} */ (cp).hidden);
        if (v > 0.6 && h === 0) {
          const near = nearestNear(T, cp.x, cp.y, cp.ni || 0); let sf = def(T, cp.x, cp.y, near.s); if (near.dist > T.half + 0.2) sf = 'terra';
          if (sf !== 'asfalto' && Math.random() < dt * v * 3.5) { tan.set(sf === 'terra' ? PLACES[themeOf(T.def)].g[1] : PAVE[/** @type {import('./tracks.js').Surface} */ (sf)].colors[1]); S.dust.emit(cp.x, g + 0.1, cp.y, [(Math.random() - 0.5) * 1.6 - cp.vx * 0.05, 0.8 + Math.random() * 1.3, (Math.random() - 0.5) * 1.6 - cp.vy * 0.05], tan, sf === 'lama' ? 0.12 : 0.32, sf === 'lama' ? 0.5 : 0.8); }
          if (RUTS.has(sf) || sf === 'terra') { if (Math.hypot(cp.x - k.lx, cp.y - k.lz) > 0.3) { k.lx = cp.x; k.lz = cp.y; dummy.position.set(cp.x, g + 0.03, cp.y); dummy.rotation.set(-sz, 0, sx); dummy.scale.setScalar(1); dummy.updateMatrix(); ruts.setMatrixAt(count++ % RUT, dummy.matrix); ruts.count = Math.min(RUT, count); ruts.instanceMatrix.needsUpdate = true; } }
        }
      });
      for (const f of o.fx) if (f.kind === 'dust' && !f.seen) { f.seen = true; tan.set(0xf0dcb8); for (let i = 0; i < 9; i++) S.dust.emit(f.x, H(f.x, f.y) + 0.3, f.y, [(Math.random() - 0.5) * 4, 1 + Math.random() * 2, (Math.random() - 0.5) * 4], tan, 0.35, 0.6); }
      // mira
      const showAim = o.aim !== null && R.phase === 'aim' && !o.idle; dash.visible = showAim; ring.visible = R.phase === 'aim' && !o.idle;
      if (showAim) {
        const a = /** @type {number} */ (o.aim), len = 1.6 + o.power * 3.4, n = Math.min(16, Math.ceil(len / 0.38)); dash.count = n; col.copy(low).lerp(high, smooth((o.power - 0.45) / 0.5));
        for (let i = 0; i < n; i++) { const d = 0.85 + ((i + (o.t * 2.2) % 1) / n) * len, x = me.x + Math.cos(a) * d, z = me.y + Math.sin(a) * d; dummy.position.set(x, H(x, z) + 0.12, z); dummy.rotation.set(0, -a, 0); dummy.scale.setScalar(0.75 + 0.5 * (i / n)); dummy.updateMatrix(); dash.setMatrixAt(i, dummy.matrix); dash.setColorAt(i, col); }
        dash.instanceMatrix.needsUpdate = true; if (dash.instanceColor) dash.instanceColor.needsUpdate = true;
      }
      ring.position.set(me.x, H(me.x, me.y) + 0.09, me.y); ring.scale.setScalar(1 + Math.sin(o.t * 5) * 0.06);
      // câmera: atrás da tampinha, olhando para onde ela vai; no mapa, de cima
      const k = cam.fresh ? 1 : 1 - Math.exp(-dt * 5), slow = cam.fresh ? 1 : 1 - Math.exp(-dt * (R.phase === 'moving' ? 1.6 : 3.2));
      cam.x += (o.follow.x - cam.x) * k; cam.z += (o.follow.y - cam.z) * k; cam.y += (H(o.follow.x, o.follow.y) - cam.y) * k;
      let want = cam.yaw;
      if (o.idle) want = cam.yaw + dt * 0.12; else if (R.phase === 'moving' || R.phase === 'review') { const v = R.caps.reduce((a, b) => (Math.hypot(b.vx, b.vy) > Math.hypot(a.vx, a.vy) ? b : a), me); if (Math.hypot(v.vx, v.vy) > 1.5) want = Math.atan2(v.vy, v.vx); } else if (o.aim !== null && !o.holding && !o.overview) want = o.aim;
      cam.yaw += Math.atan2(Math.sin(want - cam.yaw), Math.cos(want - cam.yaw)) * (o.idle ? 1 : slow);
      cam.over += ((o.overview ? 1 : 0) - cam.over) * (cam.fresh ? 1 : Math.min(1, dt * 5)); cam.fresh = false;
      const B = T.bounds, tall = W < HH, far = tall ? 13.5 : 11.5, up = tall ? 8.2 : 6.2, cx = Math.cos(cam.yaw), cz = Math.sin(cam.yaw);
      eye.set(cam.x - cx * far, cam.y + up, cam.z - cz * far); eye.y = Math.max(eye.y, H(eye.x, eye.z) + 2.2); aimAt.set(cam.x + cx * (tall ? 1.5 : 2.5), cam.y + 0.4, cam.z + cz * (tall ? 1.5 : 2.5));
      if (cam.over > 0.001) { // mapa: enquadra a pista inteira
        const t = Math.tan((camera.fov * Math.PI) / 360), hgt = Math.max((B.y1 - B.y0) / 2 / t, (B.x1 - B.x0) / 2 / t / camera.aspect) * 1.08, v = smooth(cam.over), mx = (B.x0 + B.x1) / 2, mz = (B.y0 + B.y1) / 2;
        eye.lerp(tan3.set(mx, hgt, mz + hgt * 0.12), v); aimAt.lerp(tan3.set(mx, 0, mz), v); S.den.value = PLACES[themeOf(T.def)].l.far * (1 - 0.85 * v);
      } else S.den.value = PLACES[themeOf(T.def)].l.far;
      camera.position.copy(eye); camera.up.set(0, 1, 0); camera.lookAt(aimAt);
      S.draw(dt, aimAt, cam.over > 0.5 ? Math.ceil(Math.max(B.x1 - B.x0, B.y1 - B.y0) / 2 / 10) * 10 : 18);
      // textos por cima
      c.setTransform(o.dpr, 0, 0, o.dpr, 0, 0); c.clearRect(0, 0, W, HH);
      if (o.idle) return;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      for (const f of o.fx) if (f.kind === 'text') { const p = S.toScreen(f.x, H(f.x, f.y) + 1.2 + f.age * 1.4, f.y); if (!p.front) continue; c.globalAlpha = Math.max(0, 1 - f.age / f.life); c.font = "bold 30px 'Baloo 2', system-ui"; c.lineWidth = 6; c.lineJoin = 'round'; c.strokeStyle = '#1a1410'; c.strokeText(f.text, p.x, p.y); c.fillStyle = f.color || '#fff'; c.fillText(f.text, p.x, p.y); c.globalAlpha = 1; }
    },
  };
}
const tan3 = new THREE.Vector3();
/** Piso no ponto. @param {import('./track.js').Track} T @param {number} x @param {number} y @param {number} s @returns {string} */
function def(T, x, y, s) {
  for (const p of T.def.patches || []) if (Math.hypot(p.x - x, p.y - y) < p.r) return p.surface;
  for (const g of T.def.segments || []) if (inRange(T, s, g)) return g.surface;
  return T.def.surface;
}
