// career.js — campanha (30 jogos em 4 lugares), campeonato (Copa do Bairro,
// 8 duplas em mata-mata) e a loja de equipamentos.

/** Equipamentos: cada um vai do nível 0 ao 5. */
export const GEAR = [
  { id: 'bat', icon: '🏏', name: 'Taco', desc: 'Rebatida mais forte: a bola vai mais longe.', per: '+6% de força', k: 0.06 },
  { id: 'window', icon: '🎯', name: 'Pegada', desc: 'Mais fácil acertar o tempo da rebatida.', per: '+10% de janela', k: 0.1 },
  { id: 'arm', icon: '⚾', name: 'Braço', desc: 'Arremesso e devolução mais rápidos.', per: '+4% de velocidade', k: 0.04 },
  { id: 'curve', icon: '🌀', name: 'Efeito', desc: 'Curvas mais fortes: mais difícil de rebater.', per: '+15% de curva', k: 0.15 },
  { id: 'run', icon: '👟', name: 'Tênis', desc: 'Cruza mais rápido entre as casinhas.', per: '+5% de corrida', k: 0.05 },
  { id: 'glove', icon: '🧤', name: 'Luva', desc: 'Pega mais bolas no ar e corre mais no campo.', per: '+6% de pegada', k: 0.06 },
];
export const MAX_LEVEL = 5;
/** Preço do próximo nível. @param {number} level */
export const gearCost = (level) => Math.round(50 * 1.55 ** level);
/** Níveis comprados → multiplicadores do jogo. @param {Record<string, number>} up */
export function gearOf(up) {
  /** @type {Record<string, number>} */
  const g = {};
  for (const it of GEAR) g[it.id] = 1 + it.k * Math.min(MAX_LEVEL, up[it.id] || 0);
  return /** @type {import('./match.js').Gear} */ (/** @type {unknown} */ (g));
}
export function totalGearCost() {
  let t = 0;
  for (let l = 0; l < MAX_LEVEL; l++) t += gearCost(l);
  return t * GEAR.length;
}

/** @type {[string, string, [string, string]][]} */
const RIVALS = [
  ['Turma do Zé', '#f59e0b', ['Zé', 'Tico']], ['Os Pipas', '#0ea5e9', ['Lu', 'Bia']], ['Bonde da Esquina', '#a855f7', ['Dudu', 'Nando']],
  ['Garotos da Vila', '#16a34a', ['Caio', 'Léo']], ['As Faíscas', '#ec4899', ['Mel', 'Nina']], ['Tacos de Ouro', '#eab308', ['Juca', 'Beto']],
  ['Turma da Praia', '#06b6d4', ['Kai', 'Lara']], ['Os Brabos', '#111827', ['Tonhão', 'Rafa']],
];

/**
 * @typedef {{ n: number, venue: string, name: string, target: number, rival: import('./match.js').TeamDef,
 *   skill: { aim: number, timing: number, power: [number, number], margin: number, read: number }, goal: string }} Game
 */
export const GAMES = 30;
const WORLD = ['quintal', 'quintal', 'quintal', 'quintal', 'quintal', 'quintal', 'rua', 'rua', 'rua', 'rua', 'rua', 'rua', 'rua', 'rua',
  'praca', 'praca', 'praca', 'praca', 'praca', 'praca', 'praca', 'praca', 'praia', 'praia', 'praia', 'praia', 'praia', 'praia', 'praia', 'praia'];

/** Jogo n da campanha (1 a 30). @param {number} n @returns {Game} */
export function game(n) {
  const p = (n - 1) / (GAMES - 1); // 0 → 1 ao longo da campanha
  const venue = WORLD[n - 1];
  const [name, color, players] = RIVALS[(n - 1) % RIVALS.length];
  const boss = n % 8 === 0 || n === GAMES;
  // rival: mais certeiro, mais rápido e com equipamento melhor ao longo da campanha
  const skill = {
    aim: 0.36 - p * 0.26, timing: 0.17 - p * 0.11,
    power: /** @type {[number, number]} */ ([0.35 + p * 0.3, 0.65 + p * 0.35]),
    margin: 0.85 + p * 0.3, read: 0.4 + p * 0.55,
  };
  if (boss) { skill.aim *= 0.8; skill.timing *= 0.85; }
  const lvl = Math.floor(p * 4) + (boss ? 1 : 0);
  const gearUp = { bat: lvl, window: lvl, arm: lvl, curve: lvl, run: lvl, glove: lvl };
  const target = n <= 3 ? 6 : n <= 12 ? 8 : n <= 22 ? 10 : 12;
  return {
    n, venue, target,
    name: boss ? `Desafio: ${name}` : `Jogo ${n}: contra ${name}`,
    rival: { name, color, players: /** @type {[string, string]} */ (players), cpu: 2, gear: gearOf(gearUp) },
    skill,
    goal: `Chegue a ${target} pontos antes deles.`,
  };
}

/**
 * Estrelas: vencer = 1; vencer com 4+ de vantagem = 2; e sem nenhuma
 * penalidade (vidro, carro, mar…) = 3.
 * @param {{ won: boolean, diff: number, penalties: number }} r
 */
export function stars(r) {
  if (!r.won) return 0;
  let s = 1;
  if (r.diff >= 4) s++;
  if (r.diff >= 4 && r.penalties === 0) s++;
  return s;
}

/** Moedas: vencer paga o jogo; perder paga um pouco por ponto feito. @param {Game} g @param {{ won: boolean, diff: number, penalties: number, points: number }} r @param {number} old */
export function reward(g, r, old) {
  const base = 18 + 3 * g.n + (g.n % 8 === 0 ? 30 : 0);
  const s = stars(r);
  const coins = r.won ? Math.round(base * (old > 0 ? 0.5 : 1)) : Math.min(Math.round(base * 0.4), r.points * 2);
  const bonus = Math.max(0, s - old) * Math.round(8 + g.n * 0.8);
  return { coins, bonus, total: coins + bonus, stars: s };
}

// ---------- Copa do Bairro (mata-mata de 8 duplas) ----------
/** @param {string} myName @param {string} myColor @param {number} seed */
export function newCup(myName, myColor, seed) {
  let a = seed >>> 0 || 1;
  const r = () => ((a = (a * 16807) % 2147483647) / 2147483647);
  const others = RIVALS.map((t, i) => ({ t, k: r() + i * 0 })).sort((x, y) => x.k - y.k).slice(0, 7);
  const teams = [{ name: myName, color: myColor, me: true, lvl: 0 }, ...others.map((o, i) => ({ name: o.t[0], color: o.t[1], me: false, lvl: 0.25 + (i / 6) * 0.6 }))];
  // chave embaralhada
  const order = teams.map((t, i) => ({ i, k: r() })).sort((x, y) => x.k - y.k).map((o) => o.i);
  return { teams, rounds: [order], round: 0, venues: ['quintal', 'rua', 'praca', 'praia'].map((v) => ({ v, k: r() })).sort((x, y) => x.k - y.k).map((o) => o.v), champion: -1, out: false };
}
/** @typedef {ReturnType<typeof newCup>} Cup */
export const ROUND_NAMES = ['Quartas de final', 'Semifinal', 'Final'];
/** Jogo do meu time na rodada atual. @param {Cup} C */
export function myPair(C) {
  const R = C.rounds[C.round];
  for (let k = 0; k < R.length; k += 2) if (C.teams[R[k]].me || C.teams[R[k + 1]].me) return [R[k], R[k + 1]];
  return null;
}
/**
 * Fecha a rodada: o resultado do meu jogo e os outros sorteados pelo nível.
 * @param {Cup} C @param {number} myWinner índice do time que venceu o meu jogo @param {() => number} r
 */
export function closeRound(C, myWinner, r) {
  const R = C.rounds[C.round];
  const next = [];
  for (let k = 0; k < R.length; k += 2) {
    const a = R[k], b = R[k + 1];
    if (C.teams[a].me || C.teams[b].me) next.push(myWinner);
    else next.push(r() < 0.5 + (C.teams[a].lvl - C.teams[b].lvl) ? a : b);
  }
  if (!next.some((i) => C.teams[i].me)) C.out = true;
  if (next.length === 1) { C.champion = next[0]; C.rounds.push(next); return; }
  C.rounds.push(next);
  C.round++;
}
