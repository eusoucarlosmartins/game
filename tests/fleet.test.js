import { describe, it, expect } from 'vitest';
import { game, setRandom, mulberry32, works } from '../src/state.js';
import { setMapSize } from '../src/config.js';
import { addFactory, addHome, addShop, addFarm, addDepot, buildDepot, fitsYard, spawnFactory, spawnHome, spawnShop } from '../src/zones.js';
import { buildEdge, beginAction, endAction, undo, eraseAt, rec } from '../src/roads.js';
import { paintZone } from '../src/zoning.js';
import { startOrder, orderLeft, updateOrders } from '../src/orders.js';
import { updateVehicles } from '../src/vehicles.js';
import { step } from '../src/sim.js';
import { startGame } from '../src/setup.js';
import { serialize, deserialize } from '../src/save.js';
import { blankGame } from './helpers.js';

const open = () => { const g = blankGame(); g.mode = 'creative'; Object.keys(g.inventory).forEach((k) => { g.inventory[/** @type {'road'} */ (k)] = Infinity; }); return g; };
/** Fazenda, fábrica, transportadora e mercado na mesma rua. */
function region(chain = 2) {
  const g = open(); g.chain = /** @type {2} */ (chain);
  const a = addFarm(4, 7), f = addFactory(9, 7), d = addDepot(14, 7), s = addShop('supermarket', 19, 7), h = addHome(6, 9);
  for (let x = 4; x < 21; x++) buildEdge(x, 8, x + 1, 8);
  buildEdge(6, 9, 6, 8);
  return { a, f, d, s, h };
}
const carried = () => game.trucks.filter((t) => t.role !== 'farm').reduce((n, t) => n + t.cargo, 0);

describe('zoneamento', () => {
  it('cada prédio nasce na área do seu tipo e nunca na dos outros', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      open(); setRandom(mulberry32(seed));
      paintZone({ x: 2, y: 3 }, { x: 10, y: 17 }, 'R'); paintZone({ x: 12, y: 3 }, { x: 20, y: 17 }, 'I'); paintZone({ x: 22, y: 3 }, { x: 31, y: 17 }, 'C');
      for (let i = 0; i < 4; i++) { spawnFactory(); spawnShop(i % 2 ? 'mall' : 'supermarket'); spawnHome(); spawnHome(); }
      expect(game.planned).toBe(16);
      for (const h of game.homes) expect(game.zones.get(`${h.x},${h.y}`)).toBe('R');
      for (const f of game.factories) for (const dx of [-1, 0, 1]) expect(game.zones.get(`${f.x + dx},${f.y}`)).toBe('I');
      for (const s of game.shops) expect(game.zones.get(`${s.x},${s.y}`)).toBe('C');
      const w = works(); for (const p of w) for (const q of w) if (p !== q) expect(Math.abs(p.x - q.x) >= 3 || Math.abs(p.y - q.y) >= 2).toBe(true);
    }
  });
  it('área cheia: o prédio procura terreno livre, fora das áreas dos outros', () => {
    open(); setRandom(mulberry32(3));
    paintZone({ x: 2, y: 3 }, { x: 4, y: 4 }, 'I'); paintZone({ x: 6, y: 2 }, { x: 20, y: 19 }, 'R');
    for (let i = 0; i < 4; i++) spawnFactory();
    expect(game.factories.length).toBeGreaterThan(1);
    for (const f of game.factories) expect(game.zones.get(`${f.x},${f.y}`)).not.toBe('R');
  });
  it('pintar dá para desfazer e fica salvo', () => {
    open(); beginAction(); const before = new Map(game.zones);
    if (paintZone({ x: 3, y: 3 }, { x: 6, y: 5 }, 'C')) rec({ t: 'zone', z: before });
    endAction(); expect(game.zones.size).toBe(12);
    deserialize(serialize()); expect(game.zones.size).toBe(12); expect(game.zones.get('4,4')).toBe('C');
    open(); beginAction(); const b2 = new Map(game.zones); paintZone({ x: 3, y: 3 }, { x: 6, y: 5 }, 'R'); rec({ t: 'zone', z: b2 }); endAction(); undo(); expect(game.zones.size).toBe(0);
  });
});

describe('fazenda e transportadora', () => {
  it('sem matéria-prima a fábrica para; com a fazenda ligada ela produz', () => {
    const { f } = region(); f.raw = 0; f.goods = 0; f.workers = 4;
    const farm = game.trucks.find((t) => t.role === 'farm'); farm.factory.goods = 0;
    for (let t = 0; t < 1.5; t += 0.05) { game.running = true; step(0.05); }
    expect(f.goods).toBe(0);
    for (let t = 0; t < 90; t += 0.05) { game.running = true; step(0.05); }
    expect(game.rawMoved).toBeGreaterThan(8); expect(game.goods).toBeGreaterThan(8);
  });
  it('a frota busca na fábrica, entrega na loja e não cria nem perde carga', () => {
    const { f, s } = region(0); f.goods = 8; f.crew = []; f.workers = 0; game.cars.length = 0; s.goods = 0; s.maxGoods = 30;
    game.trucks = game.trucks.filter((t) => t.role === 'depot');
    for (let t = 0; t < 60; t += 0.05) { updateVehicles(0.05); expect(f.goods + s.goods + carried()).toBe(8); }
    expect(game.depotGoods).toBeGreaterThanOrEqual(6);
  });
  for (const tech of [[], ['bitrem']]) it(`caminhões nunca se atravessam no pátio${tech.length ? ' (com carreta)' : ''}`, () => {
    const { f, a, d, s } = region(); game.tech.push(...tech); let guests = 0, worst = Infinity;
    addHome(11, 9); buildEdge(11, 9, 11, 8); addDepot(24, 7); for (let x = 21; x < 25; x++) buildEdge(x, 8, x + 1, 8);
    for (let t = 0; t < 400; t += 0.05) {
      game.running = true; game.over = false; step(0.05);
      for (const lot of [f, a, d]) {
        const here = game.trucks.filter((q) => q.lot === lot);
        if (lot === f && here.length > 1) guests++;
        expect(new Set(here.map((q) => q.spot)).size).toBe(here.length);
        for (const p of here) for (const q of here) if (p.id < q.id) worst = Math.min(worst, Math.hypot(p.x - q.x, p.y - q.y));
      }
    }
    expect(guests).toBeGreaterThan(50); expect(worst).toBeGreaterThan(0.3);
    expect(game.depotGoods).toBeGreaterThan(20); void s;
  });
  it('construir, demolir e desfazer a transportadora devolve o estoque e os caminhões', () => {
    const g = blankGame(); g.mode = 'career'; g.inventory.depot = 1;
    expect(fitsYard(10, 8)).toBe(true); beginAction(); expect(buildDepot(10, 8)).toBe(true); endAction();
    expect(game.inventory.depot).toBe(0); expect(game.trucks.length).toBe(2); expect(fitsYard(11, 8)).toBe(false); expect(buildDepot(20, 8)).toBe(false);
    beginAction(); eraseAt(9, 8); endAction(); expect(game.depots.length).toBe(0); expect(game.trucks.length).toBe(0); expect(game.inventory.depot).toBe(1);
    undo(); expect(game.depots.length).toBe(1); expect(game.trucks.length).toBe(2); expect(game.inventory.depot).toBe(0);
    undo(); expect(game.depots.length).toBe(0); expect(game.inventory.depot).toBe(1);
  });
  it('salvar e carregar mantém fazenda, frota, etapa e pedido', () => {
    region(); for (let t = 0; t < 25; t += 0.05) { game.running = true; step(0.05); }
    game.orders = true; Object.assign(game.shops[0], { goods: 6, alert: 0 }); startOrder(); const o = { ...game.order }; game.stage = 2;
    deserialize(serialize());
    expect([game.farms.length, game.depots.length, game.trucks.length, game.chain, game.stage]).toEqual([1, 1, 4, 2, 2]);
    expect(game.order).toEqual(o); for (let t = 0; t < 20; t += 0.05) { game.running = true; step(0.05); }
  });
  it('cidade salva antes desta versão abre e ganha uma transportadora', () => {
    startGame({ mode: 'career', map: 'valley' }); const d = JSON.parse(JSON.stringify(serialize()));
    for (const k of ['farms', 'depots', 'zones', 'chain', 'planned', 'rawMoved', 'depotGoods', 'orders', 'order', 'orderTimer', 'ordersDone', 'stage']) delete d[k];
    delete d.inventory.depot; d.factories = d.factories.map((/** @type {any[]} */ f) => f.slice(0, 6));
    deserialize(d); expect(game.inventory.depot).toBe(1); expect(game.orders).toBe(true); expect(game.factories[0].raw).toBe(4);
    game.running = true; step(0.05); setMapSize(34, 22);
  });
});

describe('pedidos com prazo', () => {
  it('entregue no prazo dá pesquisa e asfalto; vencido não tira nada', () => {
    const { s } = region(0); game.mode = 'career'; Object.assign(game.inventory, { road: 10 }); game.orders = true; game.rp = 0;
    const o = startOrder(); expect(o).toBeTruthy(); expect(orderLeft(s)).toBe(o?.need);
    for (let t = 0; t < 200 && game.order; t += 0.05) { game.running = true; game.over = false; step(0.05); }
    expect(game.ordersDone).toBe(1); expect(game.rp).toBeGreaterThanOrEqual(o?.rp || 0); expect(game.inventory.road).toBeGreaterThanOrEqual(10 + (o?.road || 0));
    Object.assign(s, { goods: s.maxGoods, alert: 0 }); startOrder(); const road = game.inventory.road; updateOrders(999); expect(game.order).toBeNull(); expect(game.inventory.road).toBe(road); expect(game.ordersDone).toBe(1);
  });
  it('sem caminho até a loja não aparece pedido', () => { open(); addFactory(5, 5); addShop('mall', 20, 5); expect(startOrder()).toBeNull(); });
});
