import { describe, it, expect } from 'vitest';
import { game } from '../src/state.js';
import { addFactory, addHome, addShop, addFarm, addDepot, settleYards } from '../src/zones.js';
import { buildEdge } from '../src/roads.js';
import { updateVehicles } from '../src/vehicles.js';
import { step } from '../src/sim.js';
import { serialize, deserialize } from '../src/save.js';
import { SHIFT, SPOTS, DOCKS, RIG, GATES, parkIn, dockIn } from '../src/lots.js';
import { blankGame } from './helpers.js';

/** Casa em (4,8), fábrica em (10,7) e mercado em (17,7), todos na mesma rua. */
function town() {
  const g = blankGame(); g.mode = 'creative'; Object.keys(g.inventory).forEach((k) => { g.inventory[/** @type {'road'} */ (k)] = Infinity; });
  const h = addHome(4, 8), f = addFactory(10, 7), s = addShop('supermarket', 17, 7);
  for (let x = 4; x < 18; x++) buildEdge(x, 8, x + 1, 8);
  return { h, f, s };
}

describe('turnos e pátios', () => {
  it('quem vai trabalhar estaciona, cumpre o turno inteiro e só depois volta para casa', () => {
    const { f } = town(); let arrived = -1, left = -1, seen = null;
    for (let t = 0; t < 60 && left < 0; t += 0.05) {
      updateVehicles(0.05);
      const c = seen || game.cars.find((x) => x.state === 'WORKING'); if (!c) continue;
      if (!seen) { seen = c; arrived = t; expect(c.lot).toBe(f); }
      if (c.state === 'WORKING') { expect(c.speed).toBe(0); expect(Math.abs(c.x - f.x - 0.5)).toBeLessThan(1.5); } else left = t;
    }
    expect(arrived).toBeGreaterThan(0); expect(left - arrived).toBeGreaterThan(SHIFT - 0.5);
    expect(['LEAVING', 'RETURNING']).toContain(seen.state);
    for (let t = 0; t < 15 && seen.state !== 'IDLE'; t += 0.05) updateVehicles(0.05);
    expect(seen.state).toBe('IDLE');
  });
  it('dois carros nunca ficam na mesma vaga, nem dois caminhões na mesma doca', () => {
    town(); addHome(6, 9); addHome(13, 9); buildEdge(6, 9, 6, 8); buildEdge(13, 9, 13, 8);
    for (let t = 0; t < 180; t += 0.05) {
      step(0.05); game.running = true;
      for (const list of [game.cars, game.trucks]) { const parked = list.filter((v) => v.lot).map((v) => `${v.lot.id}:${v.spot}`); expect(new Set(parked).size).toBe(parked.length); }
      for (const f of game.factories) { expect(f.workers).toBeGreaterThanOrEqual(0); expect(f.workers).toBe(f.crew.length + game.cars.filter((c) => c.state === 'WORKING' && c.lot === f).length); }
    }
    expect(game.sales).toBeGreaterThan(5);
  });
  it('o caminhão carrega e descarrega caixa por caixa, sem criar nem perder carga', () => {
    const { f, s } = town(); f.goods = 8; f.workers = 0; f.crew = []; s.goods = 0; s.maxGoods = 20; game.cars.length = 0;
    const seen = new Set();
    for (let t = 0; t < 40; t += 0.05) { updateVehicles(0.05); const tr = f.truck; seen.add(tr.state); expect(f.goods + tr.cargo + s.goods).toBe(8); }
    for (const st of ['LOADING', 'LEAVING', 'TO_SHOP', 'DOCKING', 'UNLOADING', 'RETURNING']) expect(seen).toContain(st);
    expect(s.goods).toBeGreaterThanOrEqual(6); expect(game.goods).toBe(s.goods);
  });
  it('as manobras ficam dentro do terreno do prédio', () => {
    const b = { x: 10, y: 7 };
    for (const m of [...SPOTS.map((_, i) => parkIn(b, i)), ...DOCKS.map((_, i) => dockIn(b, i))].flat()) { expect(Math.abs(m.x - 10.5)).toBeLessThan(1.5); expect(m.y).toBeLessThan(8.5); expect(m.y).toBeGreaterThan(7); }
  });
  it('salvar no meio do turno não perde os trabalhadores nem a carga', () => {
    const { f } = town(); for (let t = 0; t < 12; t += 0.05) { step(0.05); game.running = true; }
    const stock = f.goods + f.truck.cargo, workers = Math.min(4, f.workers); deserialize(serialize());
    expect(game.factories[0].workers).toBe(workers); expect(game.factories[0].crew.length).toBe(workers); expect(game.factories[0].goods).toBe(stock);
    for (let t = 0; t < SHIFT; t += 0.05) updateVehicles(0.05); expect(game.factories[0].crew.length).toBe(0);
  });
  it('a carreta entra e sai de frente, para reta na faixa e não estica', () => {
    const { f, s } = town(); game.tech.push('bitrem'); f.goods = 8; s.goods = 0; let docked = 0, bent = 0;
    for (let t = 0; t < 60; t += 0.05) {
      updateVehicles(0.05); const tr = f.truck; if (!tr.rig) continue;
      const hx = tr.x - Math.cos(tr.angle) * RIG.pin, hy = tr.y - Math.sin(tr.angle) * RIG.pin;
      expect(Math.hypot(hx - tr.wheel.x, hy - tr.wheel.y)).toBeCloseTo(RIG.axle, 3); // o baú nunca se solta nem estica
      bent = Math.max(bent, Math.abs(Math.sin(tr.angle - tr.tow)));
      if (tr.state === 'UNLOADING' || tr.state === 'IDLE') { expect(Math.cos(tr.tow)).toBeCloseTo(-1, 4); expect(Math.cos(tr.angle)).toBeCloseTo(-1, 4); if (tr.lot === s) docked++; }
    }
    expect(docked).toBeGreaterThan(10); expect(bent).toBeGreaterThan(0.2);
  });
});

describe('drive-thru', () => {
  /** Retângulo de um veículo. */
  const boxes = (/** @type {any} */ t) => (t.rig ? [[t.x, t.y, t.angle, 0.15, 0.11], [t.x - Math.cos(t.angle) * RIG.pin - Math.cos(t.tow) * 0.35, t.y - Math.sin(t.angle) * RIG.pin - Math.sin(t.tow) * 0.35, t.tow, 0.41, 0.115]] : [[t.x, t.y, t.angle, 0.31, 0.112]]);
  const depth = (/** @type {number[]} */ a, /** @type {number[]} */ b) => {
    let least = Infinity;
    for (const ang of [a[2], a[2] + Math.PI / 2, b[2], b[2] + Math.PI / 2]) {
      const ux = Math.cos(ang), uy = Math.sin(ang), r = (/** @type {number[]} */ q) => Math.abs(Math.cos(q[2] - ang)) * q[3] + Math.abs(Math.sin(q[2] - ang)) * q[4];
      least = Math.min(least, r(a) + r(b) - Math.abs((b[0] - a[0]) * ux + (b[1] - a[1]) * uy));
    }
    return least;
  };
  /** Cidade com movimento de verdade; `side` = ruas que existem. */
  const busy = (/** @type {string} */ side) => {
    const g = blankGame(); g.mode = 'creative'; Object.keys(g.inventory).forEach((k) => { g.inventory[/** @type {'road'} */ (k)] = Infinity; }); g.chain = 2;
    addFarm(4, 7); addFactory(10, 7); addShop('mall', 16, 7); addDepot(22, 7); addFactory(28, 7); addHome(7, 13); buildEdge(7, 13, 7, 12);
    if (side === 'sul') { for (let x = 3; x < 31; x++) buildEdge(x, 8, x + 1, 8); for (let y = 8; y < 12; y++) buildEdge(7, y, 7, y + 1); return; }
    for (let x = 4; x < 31; x++) buildEdge(x, 10, x + 1, 10);
    for (const b of [4, 10, 16, 22, 28]) { buildEdge(b, 8, b, 9); buildEdge(b, 9, b, 10); }
    buildEdge(7, 10, 7, 11); buildEdge(7, 11, 7, 12);
  };
  for (const side of ['sul', 'acesso', 'volta']) for (const tech of [[], ['bitrem']]) it(`saída "${side}"${tech.length ? ' com carreta' : ''}: ninguém encosta em ninguém, nem no prédio, nem anda de ré`, () => {
    busy(side); game.tech.push(...tech); if (side === 'volta') for (const b of [4, 10, 16, 22, 28]) game.water[8][b - 1] = true; const ways = new Set(); let hit = -1, wall = -1, mix = -1, back = 0, pairs = 0, done = 0; const last = new Map();
    for (let t = 0; t < 300; t += 0.05) {
      game.running = true; game.over = false; for (const s of game.shops) { s.alert = 0; if (s.goods > 6) s.goods = 2; } step(0.05);
      for (const p of game.trucks) {
        if (p.lot && p.moves.length) { if (p.state === 'LEAVING') ways.add(p.way); const o = last.get(p); if (o && o.lot === p.lot) { const go = (p.x - o.x) * Math.cos(p.angle) + (p.y - o.y) * Math.sin(p.angle), d = Math.hypot(p.x - o.x, p.y - o.y); if (d > 0.02 && go < d * 0.55) back++; } }
        last.set(p, { x: p.x, y: p.y, lot: p.lot });
        if (!p.lot || p.lot.deep) continue; // os que nascem durante o teste têm pátio fundo
        const b = [p.lot.x + 0.5 + 0.72, p.lot.y + 0.5 - 0.33, 0, 0.76, 0.22]; for (const r of boxes(p)) wall = Math.max(wall, depth(r, b));
        for (const q of game.cars) if (q.lot === p.lot) for (const r of boxes(p)) mix = Math.max(mix, depth(r, [q.x, q.y, q.angle, 0.19, 0.09]));
        for (const q of game.trucks) if (q !== p && q.lot === p.lot && game.trucks.indexOf(p) < game.trucks.indexOf(q)) { pairs++; for (const r of boxes(p)) for (const w of boxes(q)) { const k = depth(r, w); if (k > hit) hit = k; } }
      }
    }
    done = game.goods; process.stdout.write(`DT ${side} ${tech} batida ${hit.toFixed(3)} carro ${mix.toFixed(3)} parede ${wall.toFixed(3)} ré ${back} pares ${pairs} cargas ${done} saídas ${[...ways]}\n`);
    expect(hit).toBeLessThan(0.05); expect(mix).toBeLessThan(0.15); expect(wall).toBeLessThan(0.07); expect(back).toBe(0); expect(pairs).toBeGreaterThan(50); expect(done).toBeGreaterThan(20); expect(ways).toContain(side);
  });

  // pátio fundo: entrada à direita, saída à esquerda, casa dos dois lados e embaixo
  const P = (/** @type {any} */ b, /** @type {number} */ x0, /** @type {number} */ x1, /** @type {number} */ y0, /** @type {number} */ y1) => [b.x + 0.5 + (x0 + x1) / 2, b.y + 0.5 + (y0 + y1) / 2, 0, (x1 - x0) / 2, (y1 - y0) / 2];
  for (const side of ['sul', 'acesso', 'volta']) for (const tech of [[], ['bitrem']]) it(`dois portões, saída "${side}"${tech.length ? ' com carreta' : ''}: ninguém bate no prédio, no muro nem em outro veículo`, () => {
    busy(side); addHome(29, 12); buildEdge(29, 12, 28, side === 'sul' ? 11 : 11); if (side === 'sul') for (let y = 8; y < 11; y++) buildEdge(28, y, 28, y + 1); else buildEdge(28, 10, 28, 11);
    game.tech.push(...tech); if (side === 'volta') for (const b of [4, 10, 16, 22, 28]) game.water[8][b - 1] = true; settleYards(); for (const b of [...game.factories, ...game.shops, ...game.farms, ...game.depots]) expect(b.deep).toBe(true);
    const ways = new Set(), last = new Map(); let hit = -1, wall = -1, fence = -1, mix = -1, back = 0, cars = 0, wrong = 0;
    for (let t = 0; t < 300; t += 0.05) {
      game.running = true; game.over = false; for (const s of game.shops) { s.alert = 0; if (s.goods > 6) s.goods = 2; } step(0.05);
      const inside = [...game.trucks, ...game.cars].filter((v) => v.lot?.deep);
      for (const p of inside) {
        const o = last.get(p), b = p.lot, gx = p.x - b.x - 0.5, gy = p.y - b.y - 0.5;
        if (o && o.lot === b && p.moves.length) {
          if (p.kind === 'truck') { const go = (p.x - o.x) * Math.cos(p.angle) + (p.y - o.y) * Math.sin(p.angle), d = Math.hypot(p.x - o.x, p.y - o.y); if (d > 0.02 && go < d * 0.5) back++; }
          if (Math.abs(gy - 0.53) < 0.06) { const g = p.state === 'LEAVING' && side !== 'volta' ? GATES.out : GATES.in; if (Math.abs(gx - g) > 0.12) wrong++; }
        }
        if (p.state === 'LEAVING') { ways.add(p.way); if (p.kind === 'car') cars++; }
        const mine = p.kind === 'car' ? [[p.x, p.y, p.angle, 0.19, 0.09]] : boxes(p);
        for (const r of mine) {
          wall = Math.max(wall, depth(r, P(b, -1.46, 1.46, -1.44, -0.76)));
          for (const w of [P(b, 0.25, 1.5, 0.51, 0.55), P(b, -0.75, -0.25, 0.51, 0.55), P(b, -1.5, -1.25, 0.51, 0.55), P(b, -1.54, -1.49, -1.4, 0.5), P(b, 1.49, 1.54, -1.4, 0.5)]) { const k = depth(r, w); fence = Math.max(fence, k); }
        }
        for (const q of inside) if (q !== p && q.lot === b && p.kind === 'truck') for (const r of boxes(p)) for (const w of q.kind === 'car' ? [[q.x, q.y, q.angle, 0.19, 0.09]] : boxes(q)) { const k = depth(r, w); if (q.kind === 'car') mix = Math.max(mix, k); else hit = Math.max(hit, k); }
      }
      last.clear(); for (const p of inside) last.set(p, { x: p.x, y: p.y, lot: p.lot });
    }
    process.stdout.write(`DP ${side} ${tech} batida ${hit.toFixed(3)} carro ${mix.toFixed(3)} prédio ${wall.toFixed(3)} muro ${fence.toFixed(3)} ré ${back} portão ${wrong} cargas ${game.goods} vendas ${game.sales} saídas ${[...ways]}\n`);
    expect(hit).toBeLessThan(0.06); expect(mix).toBeLessThan(0.15); expect(wall).toBeLessThan(0.03); expect(fence).toBeLessThan(0.06); expect(back).toBe(0); expect(wrong).toBe(0); expect(cars).toBeGreaterThan(10); expect(game.goods).toBeGreaterThan(20); expect(ways).toContain(side);
  });
});
