import { describe, it, expect, beforeEach } from 'vitest';
import { game, setRandom, mulberry32 } from '../src/state.js';
import { COLS, ROWS } from '../src/config.js';
import { startGame } from '../src/setup.js';
import { step } from '../src/sim.js';
import { layPath, nodeAt, edgeBetween } from '../src/roads.js';
import { addFarm, addFactory, addDepot, addShop, buildDepot, fitsYard, yardProblem } from '../src/zones.js';
import { upgradeBuilding } from '../src/economy.js';
import { serialize, deserialize } from '../src/save.js';
import { nearestYard, yards, crossings, drawWhere } from '../src/where.js';

/** Mapa vazio com uma rua reta; os prédios ficam em cima dela. */
function city() {
  setRandom(mulberry32(3)); startGame({ mode: 'creative', map: 'valley' });
  Object.assign(game, { homes: [], factories: [], shops: [], farms: [], depots: [], trucks: [], cars: [], mode: 'scenarios', scenarioId: 'nada', goal: null, running: true, chain: 2, economy: true, money: 5000 });
  game.edges.clear(); game.adj.clear(); game.nodes.clear(); game.graphVersion++;
  layPath([[2, 8], [30, 8]]);
}
const run = (/** @type {number} */ s, /** @type {() => void} */ each = () => {}) => { for (let i = 0; i < s * 30; i++) { step(1 / 30); each(); } };

describe('matéria-prima', () => {
  beforeEach(city);
  it('ampliar a fazenda dá um segundo caminhão, que trabalha e volta no save', () => {
    const f = addFarm(5, 7); addFactory(12, 7); addFactory(20, 7);
    expect(game.trucks.filter((t) => t.role === 'farm').length).toBe(1);
    expect(upgradeBuilding('farm', f)).toBe(true); expect(f.truck2.role).toBe('farm'); expect(game.trucks.filter((t) => t.role === 'farm').length).toBe(2);
    let both = false; run(90, () => { both ||= !f.truck.lot && !f.truck2.lot; });
    expect(both).toBe(true); expect(game.rawMoved).toBeGreaterThan(10);
    deserialize(JSON.parse(JSON.stringify(serialize()))); expect(game.farms[0].truck2).toBeTruthy(); expect(game.trucks.filter((t) => t.role === 'farm').length).toBe(2);
  });
  it('a transportadora socorre a fábrica parada e não trava na fazenda', () => {
    const f = addFarm(5, 7), a = addFactory(12, 7), b = addFactory(20, 7); addDepot(27, 7);
    f.truck.factory = f; a.raw = b.raw = 0; f.goods = 6;
    let hay = 0, wait = 0, worst = 0; run(150, () => { const d = game.trucks.filter((t) => t.role === 'depot'); if (d.some((t) => t.hay && t.cargo)) hay++; wait = d.some((t) => t.status === 'Esperando a doca') ? wait + 1 / 30 : 0; worst = Math.max(worst, wait); });
    expect(hay).toBeGreaterThan(30); expect(worst).toBeLessThan(12); expect(game.depotGoods).toBeGreaterThan(3);
  });
  it('com mercadoria pronta e nenhuma fábrica parada, a frota atende as lojas', () => {
    addFarm(5, 7); const a = addFactory(12, 7); addShop('mall', 20, 7); addDepot(27, 7); let goods = 0;
    run(60, () => { a.raw = 8; a.goods = 8; if (game.trucks.some((t) => t.role === 'depot' && !t.hay && t.cargo)) goods++; });
    expect(goods).toBeGreaterThan(30);
  });
  it('no meio da viagem, salvar não perde nem inventa matéria-prima', () => {
    const f = addFarm(5, 7), a = addFactory(12, 7); addDepot(27, 7); a.raw = 0;
    for (let i = 0; i < 3000 && !game.trucks.some((t) => t.role === 'depot' && t.hay && t.cargo && !t.lot); i++) step(1 / 30);
    const total = f.goods + game.trucks.reduce((n, t) => n + (t.hay ? t.cargo : 0), 0), made = a.goods; expect(game.trucks.some((t) => t.role === 'depot' && t.hay && t.cargo)).toBe(true);
    const s = JSON.parse(JSON.stringify(serialize())); expect(s.farms[0][3]).toBe(total); expect(s.factories[0][4]).toBeLessThanOrEqual(made + 8);
  });
});
describe('onde pode construir', () => {
  beforeEach(() => { city(); addFactory(12, 7); });
  it('as áreas verdes são exatamente onde a transportadora cabe', () => {
    const { good, bad } = yards(), g = new Set(good.map((c) => `${c.x},${c.y}`)); expect(good.length).toBeGreaterThan(50); expect(bad.length).toBeGreaterThan(5);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (fitsYard(x, y)) expect(g.has(`${x},${y}`)).toBe(true);
    for (const c of bad) expect(fitsYard(c.x, c.y)).toBe(false);
    for (const c of good) expect([-1, 0, 1].some((d) => fitsYard(c.x + d, c.y))).toBe(true);
  });
  it('o toque encaixa no lugar livre mais perto, e o motivo é dito quando não cabe', () => {
    expect(fitsYard(7, 8)).toBe(false); expect(yardProblem(7, 8)).toMatch(/rua/); const n = nearestYard(7, 8); expect(n && fitsYard(n.x, n.y)).toBe(true); expect(buildDepot(n.x, n.y)).toBe(true); expect(yardProblem(12, 7)).toMatch(/prédio/); expect(yardProblem(0, 5)).toMatch(/borda/);
  });
  it('marca os cruzamentos livres e desenha sem erro com qualquer ferramenta', () => {
    layPath([[8, 8], [8, 12]]); expect(crossings().map((c) => c.x)).toContain(8); nodeAt(8, 8).type = 'light'; expect(crossings().map((c) => c.x)).not.toContain(8); expect(edgeBetween(8, 8, 8, 9)).toBeTruthy();
    const c = /** @type {any} */ (new Proxy({}, { get: () => () => {}, set: () => true })); for (const t of ['road', 'bridge', 'avenue', 'light', 'roundabout', 'depot', 'pan', 'bus']) drawWhere(c, t, { x: 12, y: 8 }, (x, y) => ({ x, y }), 10);
  });
});
