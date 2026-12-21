// champ.js — campeonato: 6 tampinhas, várias corridas, pontos por posição.
import { TRACKS } from './tracks.js';
import { GROUPS, packDef } from './packs.js';

/** Pontos por posição (1º ao 6º). */
export const POINTS = [10, 8, 6, 4, 2, 1];
export const CARS = 6;

/** Campeonatos que dá para escolher. `size` = quantas corridas (dá para mudar nos grandes). */
export const CUPS = [
  { id: 'rua', name: 'Copa da Rua', emoji: '🏁', desc: 'As 4 pistas clássicas.', tracks: () => TRACKS, sizes: [4] },
  { id: 'brasil', name: 'Copa Brasil', emoji: '🇧🇷', desc: 'As pistas brasileiras.', tracks: () => groupDefs('brasil'), sizes: [4, 8] },
  { id: 'f1', name: 'Temporada de F1', emoji: '🏎️', desc: 'O calendário da Fórmula 1.', tracks: () => groupDefs('f1'), sizes: [6, 12, 24] },
  { id: 'rally', name: 'Mundial de Rally', emoji: '🚙', desc: 'Do Portugal ao Dakar.', tracks: () => groupDefs('rally'), sizes: [5, 10] },
  { id: 'praia', name: 'Verão na Praia', emoji: '🏖️', desc: 'Areia, dunas e beira-mar.', tracks: () => groupDefs('praia'), sizes: [3] },
  { id: 'mista', name: 'Copa Surpresa', emoji: '🎲', desc: 'Pistas sorteadas de todos os tipos.', tracks: () => [...TRACKS, ...GROUPS.flatMap((g) => groupDefs(g.id))], sizes: [4, 6, 8], shuffle: true },
];
/** @param {string} id */
function groupDefs(id) {
  const g = GROUPS.find((q) => q.id === id);
  return g ? g.list.map((pt) => packDef(pt, id)) : [];
}

/**
 * Novo campeonato. Nas copas grandes, quando são menos corridas que pistas,
 * as pistas são escolhidas espalhadas pelo calendário (ou sorteadas na surpresa).
 * @param {string} cupId @param {number} size @param {{ name: string, color: string, emblem: string, cpu: number }[]} drivers @param {number} seed
 */
export function newChamp(cupId, size, drivers, seed) {
  const cup = CUPS.find((c) => c.id === cupId) || CUPS[0];
  const all = cup.tracks();
  let ids = all.map((t) => t.id);
  if (cup.shuffle) {
    let a = seed >>> 0 || 1;
    const r = () => ((a = (a * 16807) % 2147483647) / 2147483647);
    ids = ids.map((id) => ({ id, k: r() })).sort((x, y) => x.k - y.k).map((o) => o.id);
  }
  const n = Math.min(size, ids.length);
  const pick = cup.shuffle ? ids.slice(0, n) : Array.from({ length: n }, (_, i) => ids[Math.floor((i * ids.length) / n)]);
  return { cup: cup.id, races: pick, done: 0, seed, drivers: drivers.map((d) => ({ ...d, points: 0, wins: 0, results: /** @type {number[]} */ ([]) })) };
}
/** @typedef {ReturnType<typeof newChamp>} Champ */

/** Pista (definição) pelo id, procurando em todas as copas. @param {string} id */
export function champTrack(id) {
  for (const cup of CUPS) for (const t of cup.tracks()) if (t.id === id) return t;
  return TRACKS[0];
}

/**
 * Lança o resultado de uma corrida. order = índices dos pilotos do 1º ao último.
 * @param {Champ} C @param {number[]} order
 */
export function addResult(C, order) {
  order.forEach((d, pos) => {
    const dr = C.drivers[d];
    dr.points += POINTS[pos] || 0;
    dr.results.push(pos + 1);
    if (pos === 0) dr.wins++;
  });
  C.done++;
}

/** Tabela: mais pontos; empate desempata por vitórias, depois melhor resultado. @param {Champ} C */
export function table(C) {
  return C.drivers.map((d, i) => ({ i, d })).sort((a, b) => b.d.points - a.d.points || b.d.wins - a.d.wins || Math.min(...a.d.results, 9) - Math.min(...b.d.results, 9));
}

/** Ordem de largada: quem está atrás na tabela larga na frente (fica justo). @param {Champ} C */
export function gridOrder(C) {
  if (!C.done) return C.drivers.map((_, i) => i);
  return table(C).map((r) => r.i).reverse();
}

export const finished = (/** @type {Champ} */ C) => C.done >= C.races.length;
