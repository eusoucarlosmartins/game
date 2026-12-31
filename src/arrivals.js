// arrivals.js — a cidade das fases prontas cresce no ritmo do jogador: quando tudo está
// ligado, chega gente nova em poucos segundos (com o asfalto para ligá-la). Ninguém fica
// só olhando o contador, e ninguém recebe prédio novo antes de dar conta dos que já tem.
import { game, emit, works } from './state.js';
import { isInside, isOccupied, isWater, roomBehind } from './grid.js';
import { hasRoadAt } from './roads.js';
import { addHome, addShop, addFactory, fitsYard, accessCell } from './zones.js';
import { sameComponent } from './pathfind.js';

/** `add`: h casa, m mercado, s shopping, f fábrica, com a célula preferida. `at`: vendas mínimas (espalha as chegadas; nas missões de conserto, dá tempo de consertar antes).
 * @typedef {{ add: string, give: Partial<import('./config.js').Inventory>, text: string, at?: number }} Arrival */
/** Segundos entre "tudo ligado" e a próxima chegada: a primeira vem logo; as outras dão tempo de ver a cidade andar. */
export const REST = 14, FIRST = 5;

/** @type {Record<string, Arrival[]>} */
export const ARRIVALS = {
  c_first: [
    { add: 'h 5 10|h 16 10', give: { road: 10 }, text: '🏠 A vila ficou conhecida: chegaram duas famílias!' },
    { add: 'm 10 4', give: { road: 10 }, text: '🏪 Abriu um segundo mercado!' },
    { add: 'h 12 13|h 14 3', give: { road: 14 }, text: '🏠 Mais duas famílias querem morar aqui.' },
  ],
  c_river: [
    { add: 'h 7 9|h 21 9', give: { road: 10 }, text: '🏠 Famílias novas, uma em cada margem.' },
    { add: 'm 19 13', give: { road: 14 }, at: 5, text: '🏪 O outro lado do rio ganhou um mercado!' },
    { add: 'h 3 13|h 22 12', give: { road: 12 }, at: 10, text: '🏠 Mais gente chegando.' },
    { add: 'f 4 3', give: { road: 16, bridge: 1 }, at: 16, text: '🏭 Uma fábrica abriu na margem de cá!' },
  ],
  supply_chain: [
    { add: 'h 11 6|h 29 8', give: { road: 14 }, text: '🏠 Chegaram moradores dos dois lados.' },
    { add: 'm 28 16', give: { road: 16, avenue: 2 }, at: 6, text: '🏪 Abriu um mercado perto da fábrica!' },
    { add: 'h 3 13|h 20 16', give: { road: 16 }, at: 14, text: '🏠 O bairro cresceu.' },
    { add: 'f 10 17', give: { road: 18, bridge: 1 }, at: 24, text: '🏭 Outra fábrica: agora são duas entregando.' },
  ],
  fix_detour: [
    { add: 'h 11 4|h 25 17', give: { road: 16 }, at: 4, text: '🏠 Com o caminho curto, chegou gente nova!' },
    { add: 'f 11 19', give: { road: 16 }, at: 10, text: '🏭 Uma fábrica nova, do lado do mercado!' },
    { add: 'h 12 18|h 31 14', give: { road: 16 }, at: 18, text: '🏠 Mais duas famílias em volta do lago.' },
  ],
  vertical_city: [
    { add: 'h 12 10|h 21 10', give: { road: 14, avenue: 2 }, text: '🏠 Dois prédios novos começaram pequenos.' },
    { add: 'm 21 5', give: { road: 14 }, at: 10, text: '🏪 O bairro do leste ganhou um mercado.' },
    { add: 'h 14 6|h 24 16', give: { road: 14 }, at: 20, text: '🏠 A cidade está crescendo.' },
    { add: 'h 9 18|h 22 16', give: { road: 16 }, at: 27, text: '🏠 Os últimos terrenos foram ocupados.' },
  ],
  fix_oneway: [
    { add: 'h 14 7|h 19 15', give: { road: 14 }, at: 12, text: '🏠 Avenida consertada, bairro novo!' },
    { add: 'f 20 17', give: { road: 14 }, at: 12, text: '🏭 Uma segunda fábrica para dar conta do shopping.' },
    { add: 'h 19 7|h 6 16', give: { road: 14 }, at: 12, text: '🏠 Mais duas famílias.' },
  ],
  transit_corridor: [
    { add: 'h 7 8|h 7 15', give: { road: 14, bus: 1 }, text: '🏠 O bairro operário cresceu: eles contam com o ônibus.' },
    { add: 'm 29 6', give: { road: 16 }, at: 5, text: '🏪 Abriu um mercado no leste.' },
    { add: 'h 17 14|h 18 11', give: { road: 14, bus: 1 }, at: 18, text: '🏠 Gente nova entre os dois rios.' },
  ],
  fix_bus: [
    { add: 'h 8 7|h 8 13', give: { road: 12, bus: 1 }, at: 6, text: '🏠 Com ônibus bom, o bairro cresceu.' },
    { add: 'h 3 9|h 8 17', give: { road: 14, bus: 1 }, at: 18, text: '🏠 Mais duas famílias esperando o ônibus.' },
  ],
  island: [
    { add: 'h 14 10|h 19 13', give: { road: 14 }, text: '🏠 A ilha está na moda: mais moradores!' },
    { add: 'm 28 15', give: { road: 16, bridge: 1 }, at: 8, text: '🏪 Um mercado abriu na margem leste.' },
    { add: 'h 5 8|h 30 11', give: { road: 16 }, at: 16, text: '🏠 Chegou gente fora da ilha também.' },
    { add: 'f 5 18', give: { road: 18, bridge: 1 }, at: 24, text: '🏭 Uma fábrica do lado de cá: menos caminhão na ponte.' },
  ],
  fix_isolated: [
    { add: 'h 20 11|h 22 7', give: { road: 16 }, text: '🏠 O bairro deixou de ser esquecido: chegou gente!' },
    { add: 'm 28 13', give: { road: 16 }, at: 6, text: '🏪 Agora o nordeste tem mercado próprio.' },
    { add: 'h 31 11|h 18 7|h 24 16', give: { road: 20 }, at: 13, text: '🏠 Três famílias de uma vez.' },
    { add: 'f 20 18', give: { road: 18, avenue: 4 }, at: 22, text: '🏭 Uma fábrica nova para tanta gente.' },
  ],
  rush_hour: [
    { add: 'h 30 11|h 4 18', give: { road: 20 }, text: '🏠 Mais moradores na hora do rush.' },
    { add: 'm 12 4', give: { road: 18, avenue: 4 }, at: 14, text: '🏪 Um mercado novo divide o movimento.' },
    { add: 'h 22 14|h 13 7', give: { road: 18, light: 1 }, at: 26, text: '🏠 O bairro não para de crescer.' },
    { add: 'f 8 19', give: { road: 20, bridge: 1, avenue: 4 }, at: 38, text: '🏭 Fábrica nova na margem oeste!' },
  ],
  fix_bridge: [
    { add: 'h 13 5|h 21 12', give: { road: 16 }, at: 14, text: '🏠 Famílias novas nas duas margens.' },
    { add: 'h 12 12|h 24 18', give: { road: 16 }, at: 28, text: '🏠 Mais gente dependendo da travessia.' },
    { add: 'f 4 19', give: { road: 18 }, at: 44, text: '🏭 Uma fábrica do lado oeste: alívio para as pontes.' },
    { add: 'h 30 17|h 20 5', give: { road: 16 }, at: 60, text: '🏠 O leste também cresceu.' },
    { add: 'm 14 19', give: { road: 18 }, at: 92, text: '🏪 E um mercado novo para fechar a obra.' },
  ],
};

/** @returns {Arrival[]} */
export const arrivalsOf = () => (game.mode === 'scenarios' && ARRIVALS[game.scenarioId]) || [];
/** Ainda vem gente? */
export const moreComing = () => game.arrived < arrivalsOf().length;

const buildings = () => [...works(), ...game.homes];
let memo = { g: /** @type {any} */ (null), v: -1, n: -1, list: /** @type {any[]} */ ([]) };
/** Prédios que ainda não chegam ao centro da cidade. */
export function loose() {
  const all = buildings();
  if (memo.g === game && memo.v === game.graphVersion && memo.n === all.length) return memo.list;
  const hub = (game.shops[0] || game.factories[0])?.entrance;
  memo = { g: game, v: game.graphVersion, n: all.length, list: hub ? all.filter((b) => !hasRoadAt(accessCell(b).x, accessCell(b).y) || !sameComponent(accessCell(b), hub)) : [] };
  return memo.list;
}
/** Prédios ligados e o total da fase, contando os que ainda vão chegar. */
export function linkedCount() {
  const left = arrivalsOf().slice(game.arrived).reduce((n, a) => n + a.add.split('|').length, 0), all = buildings().length;
  return { now: all - loose().length, total: all + left };
}
/** A cidade da fase está completa e ligada? (sem chegadas, sempre) */
export const cityDone = () => !arrivalsOf().length || (!moreComing() && !loose().length);

/** Lugar livre mais perto do preferido. @param {number} x @param {number} y @param {(x: number, y: number) => boolean} ok */
function nearest(x, y, ok) {
  for (let r = 0; r < 12; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && ok(x + dx, y + dy)) return { x: x + dx, y: y + dy };
  return null;
}
/** @param {number} x @param {number} y */
const homeSpot = (x, y) => isInside(x, y) && !isWater(x, y) && !isOccupied(x, y) && !hasRoadAt(x, y) && !game.homes.some((h) => Math.hypot(h.x - x, h.y - y) < 1.9);
/** Terreno firme, com a frente livre para a rua. @param {number} x @param {number} y */
const workSpot = (x, y) => fitsYard(x, y) && roomBehind(x, y) && ![[x - 1, y - 1], [x + 1, y - 1], [x - 1, y + 1], [x + 1, y + 1]].some(([a, b]) => isWater(a, b)) && isInside(x, y + 2);

/** @param {Arrival} a */
function arrive(a) {
  const fresh = [];
  for (const q of a.add.split('|')) {
    const [k, qx, qy] = q.split(' '), p = nearest(Number(qx), Number(qy), k === 'h' ? homeSpot : workSpot);
    if (!p) continue;
    const b = k === 'h' ? addHome(p.x, p.y, 0) : k === 'f' ? addFactory(p.x, p.y, 0) : addShop(k === 's' ? 'mall' : 'supermarket', p.x, p.y, 0);
    fresh.push(b);
    emit('fx', { x: p.x, y: p.y, color: k === 'h' ? '#34d399' : k === 'f' ? '#f59e0b' : '#3b82f6', n: 14 });
  }
  for (const [k, n] of Object.entries(a.give)) game.inventory[/** @type {import('./config.js').StockKey} */ (k)] += n;
  emit('inventory');
  emit('sound', 'spawn');
  emit('arrival', { text: a.text, give: a.give, fresh });
}

/** @param {number} dt */
export function updateArrivals(dt) {
  const list = arrivalsOf();
  if (game.arrived >= list.length) return;
  const next = list[game.arrived];
  if (loose().length || game.sales < (next.at || 0)) { game.arriveTimer = game.arrived ? REST : FIRST; return; }
  game.arriveTimer -= dt;
  if (game.arriveTimer > 0) return;
  game.arriveTimer = REST;
  game.arrived++;
  arrive(next);
}
