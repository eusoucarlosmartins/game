// terrain.js — o areal: uma grade de alturas onde a areia sai e desmorona.
// Medidas em metros; o nível da água do subsolo é a altura 0.
import { PLACES } from './places.js';

export const N = 64; // células por lado
export const CELL = 3.5; // metros
export const AREA = 6.25; // m³ de areia por metro de altura de uma célula (escala do jogo: o mapa cresce sem mudar a conta)
export const GROUND = 1.5; // altura do terreno em volta
export const RADIUS = 77; // raio da área licenciada (22 células: progresso antigo continua valendo)
const TALUDE = 0.5; // inclinação final das margens (a lei pede talude suave)
// Ângulo de repouso (tangente): areia seca ~34°; úmida, logo acima da água, segura
// mais (~43°, como castelo de areia); encharcada escorrega com ~29°.
export const DRY = 0.67, DAMP = 0.93, WET = 0.55;
const START = 1.18; // parada, aguenta um pouco além do repouso; depois desaba de uma vez
// 8 vizinhos: deslocamento na grade e distância em metros
const OFF = new Int32Array([1, -1, N, -N, N + 1, N - 1, -N + 1, -N - 1]);
const DIST = new Float32Array([1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2]).map((d) => d * CELL);
const over = new Float32Array(8);

/** @param {number} seed */
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Centro da célula, em metros. @param {number} i */
export const pos = (i) => (i - (N - 1) / 2) * CELL;
/** @param {number} x */
export const cell = (x) => Math.max(0, Math.min(N - 1, Math.round(x / CELL + (N - 1) / 2)));

/**
 * h: altura da areia; floor: argila do fundo; level: nível da água; moving: célula já escorregando.
 * @typedef {{ h: Float32Array, floor: Float32Array, inside: number[], total: number, level: number, moving: Uint8Array, delta: Float32Array }} Terrain
 */

/** @param {number} seed @param {import('./places.js').Place} [place] @returns {Terrain} */
export function makeTerrain(seed, place = PLACES[0]) {
  const r = rng(seed), h = new Float32Array(N * N), floor = new Float32Array(N * N), inside = [];
  const bumps = Array.from({ length: 7 }, () => { const a = r() * 6.28, d = r() * 52; return { x: Math.cos(a) * d, z: Math.sin(a) * d, s: 18 + r() * 17, k: 4 + r() * 5 }; });
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = pos(i), z = pos(j), k = j * N + i, edge = RADIUS - Math.hypot(x, z);
    h[k] = floor[k] = GROUND;
    if (edge <= 0) continue;
    inside.push(k);
    floor[k] = GROUND - Math.min(place.depth, edge * TALUDE);
    let up = 0;
    for (const b of bumps) up += place.lift * b.k * Math.exp(-((x - b.x) ** 2 + (z - b.z) ** 2) / (2 * b.s * b.s));
    h[k] = GROUND + Math.min(place.tall, up) * Math.min(1, edge / Math.max(22, place.tall * 2 - 7));
  }
  const T = { h, floor, inside, total: 0, level: place.level, moving: new Uint8Array(N * N), delta: new Float32Array(N * N) };
  for (let i = 0; i < 300; i++) relax(T);
  T.total = remaining(T);
  return T;
}

/** Areia que ainda dá para tirar (m³). @param {Terrain} T */
export function remaining(T) {
  let v = 0;
  for (const k of T.inside) v += T.h[k] - T.floor[k];
  return v * AREA;
}

/** Inclinação que a areia desta altura sustenta. @param {number} above metros acima da água */
export const repose = (above) => (above < 0 ? WET : above < 0.9 ? DAMP : DRY);

/**
 * Um passo de desmoronamento. Todas as células são avaliadas antes de mover (o
 * resultado não depende da ordem) e com 8 vizinhos, para o monte sair redondo.
 * Devolve o maior escorregão do passo: { v: m³, k: célula }.
 * @param {Terrain} T
 */
export function relax(T) {
  const { h, floor, inside, moving, delta, level } = T;
  let big = 0, at = -1, any = false;
  for (let c = 0; c < inside.length; c++) {
    const k = inside[c], y = h[k], free = y - floor[k];
    if (free <= 0) { moving[k] = 0; continue; }
    const tan = repose(y - level) * (moving[k] ? 1 : START);
    let sum = 0, top = 0;
    for (let i = 0; i < 8; i++) {
      const n = k + OFF[i], e = y - h[n] - tan * DIST[i];
      over[i] = e > 0 && floor[n] !== GROUND ? e : 0; // a margem licenciada não recebe areia
      sum += over[i];
      if (over[i] > top) top = over[i];
    }
    moving[k] = sum > 0 ? 1 : 0;
    if (!sum) continue;
    if (!any) { any = true; delta.fill(0); }
    const out = Math.min(top * 0.4, free);
    for (let i = 0; i < 8; i++) if (over[i] > 0) delta[k + OFF[i]] += out * (over[i] / sum);
    delta[k] -= out;
    if (out * AREA > big) { big = out * AREA; at = k; }
  }
  if (any) for (let c = 0; c < inside.length; c++) h[inside[c]] += delta[inside[c]];
  return { v: big, k: at };
}

/**
 * Tira areia em volta de um ponto e devolve quantos m³ saíram.
 * 'raspa' (pá, balde) corta primeiro o que está mais alto; 'suga' abre um cone
 * embaixo do bico, e o barranco em volta escorrega para dentro.
 * @param {Terrain} T @param {number} x @param {number} z @param {number} radius em metros
 * @param {number} amount m³ @param {number} low altura mínima que a ferramenta alcança
 * @param {'raspa' | 'suga'} [mode]
 */
export function take(T, x, z, radius, amount, low, mode = 'raspa') {
  const r = Math.ceil(radius / CELL), ci = cell(x), cj = cell(z);
  /** @type {{ k: number, d: number }[]} */
  const list = [];
  let base = Infinity;
  for (let j = Math.max(0, cj - r); j <= Math.min(N - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(N - 1, ci + r); i++) {
    const k = j * N + i, d = Math.hypot(pos(i) - x, pos(j) - z) / radius;
    if (d >= 1 || T.h[k] - Math.max(T.floor[k], low) <= 0) continue;
    list.push({ k, d }); base = Math.min(base, T.h[k]);
  }
  let left = amount;
  // o que um lugar não tem para dar, os outros completam na passada seguinte
  for (let pass = 0; pass < 3 && left > amount * 0.001; pass++) {
    let sum = 0;
    const w = list.map(({ k, d }) => {
      if (T.h[k] - Math.max(T.floor[k], low) <= 1e-4) return 0;
      const v = mode === 'suga' ? (1 - d) ** 2 : (1 - d) * (0.25 + T.h[k] - base);
      sum += v;
      return v;
    });
    if (!sum) break;
    const want = left / AREA;
    list.forEach(({ k }, i) => {
      const m = Math.min(T.h[k] - Math.max(T.floor[k], low), want * (w[i] / sum));
      if (m > 0) { T.h[k] -= m; left -= m * AREA; }
    });
  }
  return amount - Math.max(0, left);
}

/** Vento: leva um pouco do alto de cada duna para o lado, sem criar nem sumir areia. @param {Terrain} T @param {number} dt */
export function wind(T, dt) {
  const { h, floor, inside, delta } = T;
  delta.fill(0);
  for (const k of inside) {
    if (floor[k + 1] === GROUND) continue;
    const calm = Math.min(1, Math.max(0, RADIUS - 4 - Math.hypot(pos(k % N), pos(Math.floor(k / N)))) / 14); // perto da margem não empilha
    const q = Math.min(h[k] - floor[k], Math.max(0, h[k] - GROUND - 1) * 0.02 * calm * dt);
    delta[k] -= q; delta[k + 1] += q;
  }
  for (const k of inside) h[k] += delta[k];
}

/** Cheia do rio: assenta areia nova no fundo da cava. Devolve quantos m³ chegaram. @param {Terrain} T @param {number} up metros */
export function silt(T, up) {
  let v = 0;
  for (const k of T.inside) if (T.floor[k] < GROUND - 2 && T.h[k] < T.level - 1.5) { T.h[k] += up; v += up * AREA; }
  T.total += v;
  return v;
}

/** A cava já tem água para uma balsa? Devolve a área alagada em m². @param {Terrain} T */
export function pond(T) {
  let n = 0;
  for (const k of T.inside) if (T.h[k] < T.level - 0.5) n++;
  return n * AREA;
}

/**
 * Escolhe onde a máquina vai trabalhar: sorteia pontos e fica com o que tem mais areia.
 * @param {Terrain} T @param {'dry' | 'wet' | 'shore'} kind shore: da margem, sem entrar no fundo
 * @param {number} low @param {() => number} rand
 */
export function findSpot(T, kind, low, rand) {
  const score = (/** @type {number} */ k) => {
    const free = T.h[k] - Math.max(T.floor[k], low);
    if (free < 0.05) return 0;
    if (kind === 'wet') return T.h[k] < T.level - 0.8 ? 10 + free : Math.max(0.01, 5 - T.floor[k] * 0.3 - Math.max(0, T.h[k]) * 0.35); // sem lagoa: abre onde a cava é funda e tem pouca areia por cima
    return kind === 'shore' && T.h[k] < T.level - 1.8 ? 0 : free;
  };
  let best = -1, top = 0;
  for (let n = 0; n < 40; n++) { const k = T.inside[Math.floor(rand() * T.inside.length)], s = score(k); if (s > top) { top = s; best = k; } }
  if (best < 0 || (kind === 'wet' && top < 10)) for (const k of T.inside) { const s = score(k); if (s > top) { top = s; best = k; } }
  return best < 0 ? null : { x: pos(best % N), z: pos(Math.floor(best / N)) };
}
