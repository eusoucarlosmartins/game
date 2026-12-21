// campaign.js — o modo campanha: 40 fases em 4 bairros, moedas, estrelas e a
// oficina de melhorias da tampinha. As pistas são geradas (sempre as mesmas
// para cada fase) a partir de uma semente.
import { rng } from './race.js';
import { buildTrack, pointAt } from './track.js';
import { METER } from './meter.js';

// ---------- melhorias da oficina ----------
/** Cada melhoria vai do nível 0 ao 5. */
export const UPGRADES = [
  { id: 'mira', icon: '🎯', name: 'Mira', desc: 'Verde da barra maior: mais fácil sair reto.', per: '+20% de verde' },
  { id: 'calma', icon: '🐢', name: 'Calma', desc: 'A agulha da mira volta mais devagar.', per: '−7% na velocidade da agulha' },
  { id: 'peso', icon: '⚖️', name: 'Peso', desc: 'Tampinha mais pesada: empurra as outras e quase não é empurrada.', per: '+15% de peso' },
  { id: 'aderencia', icon: '🛞', name: 'Aderência', desc: 'Borrachinha embaixo: treme menos na grama e na lama.', per: '−15% de tremida' },
  { id: 'forca', icon: '💪', name: 'Força', desc: 'Peteleco mais forte: anda mais na grama e na lama.', per: '+2,5% de força' },
];
export const MAX_LEVEL = 5;
/** Preço do próximo nível (fica mais caro a cada nível). @param {number} level nível atual */
export const upgradeCost = (level) => Math.round(60 * 1.6 ** level);

/** Efeito das melhorias na tampinha e na barra. @param {Record<string, number>} up */
export function upgradeEffects(up) {
  const l = (/** @type {string} */ k) => Math.min(MAX_LEVEL, up[k] || 0);
  return {
    green: METER.green * (1 + 0.2 * l('mira')),
    needle: 1 - 0.07 * l('calma'),
    mass: 1 + 0.15 * l('peso'),
    grip: 1 - 0.15 * l('aderencia'),
    vmul: 1 + 0.025 * l('forca'),
  };
}

// ---------- pistas geradas ----------
/**
 * Pista fechada sorteada: pontos em volta de um centro com raio variando.
 * Tenta de novo até não ter trecho encostando em outro (sem atalho).
 * @param {number} seed @param {{ surface: import('./tracks.js').Surface, width: number, size: number, laps: number,
 *   mud?: number, grassPatches?: number, dirtPatches?: number, stones?: number, id: string, name: string, emoji: string, desc: string }} o
 * @returns {import('./tracks.js').TrackDef}
 */
export function genTrack(seed, o) {
  for (let tries = 0; tries < 80; tries++) {
    const r = rng(seed * 97 + tries * 7919 + 1);
    const n = 7 + Math.floor(r() * 5);
    const sx = 1 + r() * 0.5, sy = 1 + r() * 0.3;
    /** @type {[number, number][]} */
    const points = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.35;
      const rad = o.size * (0.62 + r() * 0.5);
      points.push([Math.cos(a) * rad * sx, Math.sin(a) * rad * sy]);
    }
    const def = /** @type {import('./tracks.js').TrackDef} */ ({ id: o.id, name: o.name, emoji: o.emoji, desc: o.desc, surface: o.surface, width: o.width, laps: o.laps, points, patches: [], stones: [] });
    const T = buildTrack(def);
    if (!valid(T, def.width)) continue;
    // poças, trechos e pedrinhas, longe da largada e um do outro
    /** @type {number[]} */
    const used = [0];
    const spot = (/** @type {number} */ minGap) => {
      for (let k = 0; k < 40; k++) {
        const s = 8 + r() * (T.length - 14);
        if (used.every((u) => Math.min(Math.abs(u - s), T.length - Math.abs(u - s)) > minGap)) { used.push(s); return s; }
      }
      return -1;
    };
    const addPatch = (/** @type {import('./tracks.js').Surface} */ surface, /** @type {number} */ count) => {
      for (let k = 0; k < count; k++) {
        const s = spot(9);
        if (s < 0) continue;
        const p = pointAt(T, s), off = (r() - 0.5) * def.width * 0.5;
        /** @type {any[]} */ (def.patches).push({ x: p.x - Math.sin(p.a) * off, y: p.y + Math.cos(p.a) * off, r: 1.6 + r() * 1, surface });
      }
    };
    addPatch('lama', o.mud || 0);
    addPatch('grama', o.grassPatches || 0);
    addPatch('barro', o.dirtPatches || 0);
    for (let k = 0; k < (o.stones || 0); k++) {
      const s = spot(6);
      if (s < 0) continue;
      const p = pointAt(T, s), off = (r() - 0.5) * def.width * 0.6;
      /** @type {any[]} */ (def.stones).push({ x: p.x - Math.sin(p.a) * off, y: p.y + Math.cos(p.a) * off, r: 0.5 + r() * 0.15 });
    }
    return def;
  }
  throw new Error('não consegui gerar a pista');
}

/** A pista não pode passar perto dela mesma, nem ser curta demais. @param {import('./track.js').Track} T @param {number} w */
export function valid(T, w) {
  if (T.length < 70 || T.length > 190) return false;
  const step = 0.9;
  for (let s = 0; s < T.length; s += step) {
    const p = pointAt(T, s);
    for (let s2 = s + w * 3; s2 <= s + T.length - w * 3; s2 += step) {
      const q = pointAt(T, s2);
      if (Math.hypot(p.x - q.x, p.y - q.y) < w + 1.4) return false;
    }
  }
  return true;
}

// ---------- as 40 fases ----------
const WORLDS = [
  { name: 'Calçada', emoji: '🏙️', surface: /** @type {const} */ ('asfalto'), boss: 'Zé da Esquina', bossEmblem: '😎' },
  { name: 'Terrão', emoji: '🟫', surface: /** @type {const} */ ('barro'), boss: 'Tonhão do Barro', bossEmblem: '💪' },
  { name: 'Lamaçal', emoji: '💦', surface: /** @type {const} */ ('barro'), boss: 'Dona Lama', bossEmblem: '🐸' },
  { name: 'Campinho', emoji: '🌱', surface: /** @type {const} */ ('grama'), boss: 'Campeão da Rua', bossEmblem: '👑' },
];
export const STAGES = 40;
const RIVALS = [['Tico', '🐯', '#f59e0b'], ['Juju', '🦈', '#0ea5e9'], ['Bia', '⚡', '#a855f7'], ['Dudu', '🔥', '#ec4899'], ['Lelo', '🐸', '#16a34a'], ['Nina', '🚀', '#111827']];

/**
 * @typedef {{ n: number, world: number, kind: 'corrida' | 'relogio' | 'chefe', name: string, goal: string, par: number,
 *   maxShots: number, def: import('./tracks.js').TrackDef, rivals: import('./race.js').Racer[], skill: { power: number, aim: number } }} Stage
 */
/** @type {Map<number, Stage>} */
const cache = new Map();

/** Tacadas esperadas para uma boa volta (para as estrelas). @param {import('./tracks.js').TrackDef} def */
export function parShots(def) {
  const T = buildTrack(def);
  // distância de um peteleco BOM de uma pessoa (não do computador perfeito)
  const per = { asfalto: 9, barro: 7, grama: 5.5, lama: 3.5, areia: 4.5, cascalho: 6, neve: 10 }[def.surface] || 7;
  const mud = (def.patches || []).filter((p) => p.surface === 'lama').length * 0.6;
  const mix = (def.segments || []).reduce((t, g) => t + ((g.to - g.from + 1) % 1) * 3, 0);
  const up = (def.slopes || []).filter((g) => g.grade > 0).length * 0.8;
  return Math.ceil((T.length * def.laps) / per + mud + mix + up + 1);
}

/** Fase n (1 a 40). @param {number} n @returns {Stage} */
export function stage(n) {
  const hit = cache.get(n);
  if (hit) return hit;
  const w = Math.floor((n - 1) / 10), k = (n - 1) % 10; // bairro e posição dentro dele
  const W = WORLDS[w];
  const prog = (n - 1) / (STAGES - 1); // 0 no começo, 1 no fim da campanha
  const kind = k === 9 ? 'chefe' : k === 4 || k === 7 ? 'relogio' : 'corrida';
  const width = +(5.2 - prog * 1.3 - (kind === 'chefe' ? 0.2 : 0)).toFixed(2);
  const r = rng(n * 131 + 17);
  const def = genTrack(n, {
    id: `fase-${n}`, name: `${W.name} ${k + 1}`, emoji: W.emoji, desc: '', surface: W.surface, width,
    size: 15 + k * 0.9 + w * 1.5, laps: kind === 'chefe' && w >= 2 ? 2 : 1,
    stones: w === 1 ? 2 + Math.floor(k / 3) : w >= 2 ? Math.floor(r() * 3) : 0,
    mud: w === 2 ? 2 + Math.floor(k / 3) : w === 3 ? Math.floor(k / 4) : 0,
    dirtPatches: w === 3 ? 1 + Math.floor(k / 3) : 0,
    grassPatches: w === 1 && k >= 5 ? 1 : 0,
  });
  // os rivais ficam mais certeiros ao longo da campanha
  const skill = kind === 'chefe'
    ? { power: 0.08 - prog * 0.07, aim: 0.1 - prog * 0.085 }
    : { power: 0.2 - prog * 0.17, aim: 0.26 - prog * 0.23 };
  const count = kind === 'relogio' ? 0 : kind === 'chefe' ? 1 : n <= 5 ? 1 : n <= 20 ? 2 : 3;
  /** @type {import('./race.js').Racer[]} */
  const rivals = [];
  for (let i = 0; i < count; i++) {
    if (kind === 'chefe') rivals.push({ name: W.boss, emblem: W.bossEmblem, color: '#111827', cpu: 1, mass: 1 + 0.15 * (w + 1), grip: 1 - 0.12 * (w + 1), vmul: 1 + 0.035 * (w + 1) });
    else { const [nm, em, col] = RIVALS[(n + i * 2) % RIVALS.length]; rivals.push({ name: nm, emblem: em, color: col, cpu: 1, mass: 1 + 0.08 * w, grip: 1 - 0.08 * w, vmul: 1 + 0.035 * w }); }
  }
  // terrenos misturados, subidas, descidas e saltos aparecem aos poucos
  const MIX = [['barro', 'grama'], ['grama', 'cascalho'], ['areia', 'cascalho'], ['barro', 'areia']][w];
  if (k >= 2) def.segments = [{ from: 0.3, to: 0.3 + 0.08 + k * 0.012, surface: /** @type {any} */ (MIX[0]) }];
  if (k >= 5 && def.segments) def.segments.push({ from: 0.62, to: 0.7 + k * 0.008, surface: /** @type {any} */ (MIX[1]) });
  if (k >= 4 && k !== 4 && k !== 7) def.slopes = [{ from: 0.12, to: 0.2, grade: 1.2 + w * 0.4 }, { from: 0.78, to: 0.86, grade: -(1 + w * 0.3) }];
  if (w >= 1 && k >= 6) def.jumps = [{ at: 0.5 }];
  const par = parShots(def);
  const st = /** @type {Stage} */ ({
    n, world: w, kind, def, rivals, skill, par,
    maxShots: kind === 'relogio' ? par + 3 : 0,
    name: kind === 'chefe' ? `Desafio: ${W.boss}` : kind === 'relogio' ? `${W.name} ${k + 1}: contra o relógio` : `${W.name} ${k + 1}`,
    goal: kind === 'relogio' ? `Complete a volta com no máximo ${par + 3} petelecos.` : kind === 'chefe' ? `Vença ${W.boss}${def.laps > 1 ? ` em ${def.laps} voltas` : ''}!` : `Chegue em 1º lugar (contra ${count} ${count === 1 ? 'rival' : 'rivais'}).`,
  });
  cache.set(n, st);
  return st;
}
export const worldOf = (/** @type {number} */ n) => WORLDS[Math.floor((n - 1) / 10)];
export const WORLD_LIST = WORLDS;

// ---------- moedas e estrelas ----------
/**
 * Resultado de uma fase. place = colocação (1 = venceu); shots/outs do jogador.
 * @param {Stage} st @param {{ won: boolean, place: number, shots: number, outs: number }} res
 */
export function stars(st, res) {
  if (!res.won) return 0;
  let s = 1;
  if (res.shots <= st.par) s++;
  if (res.shots <= st.par && res.outs === 0) s++;
  return s;
}

/**
 * Moedas ganhas. Vencer paga a fase inteira; 2º lugar paga a metade (para não
 * travar quem está empacado). Estrelas novas dão bônus só na primeira vez.
 * @param {Stage} st @param {{ won: boolean, place: number, shots: number, outs: number }} res @param {number} oldStars
 */
export function reward(st, res, oldStars) {
  const base = 15 + 2 * st.n + (st.kind === 'chefe' ? 40 : 0);
  const s = stars(st, res);
  const placePay = res.won ? 1 : res.place === 2 ? 0.4 : res.place === 3 ? 0.2 : 0.1;
  // repetir fase já vencida paga menos (mas ainda paga)
  const replay = oldStars > 0 ? 0.5 : 1;
  const coins = Math.round(base * placePay * replay);
  const bonus = Math.max(0, s - oldStars) * Math.round(8 + 0.6 * st.n);
  return { coins, bonus, total: coins + bonus, stars: s };
}

/** Quanto custa deixar tudo no máximo. */
export function totalUpgradeCost() {
  let t = 0;
  for (let l = 0; l < MAX_LEVEL; l++) t += upgradeCost(l);
  return t * UPGRADES.length;
}
