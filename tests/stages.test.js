import { describe, it, expect } from 'vitest';
import { game } from '../src/state.js';
import { addFactory, addShop, addHome, addFarm, addDepot, settleYards, farmTrucks } from '../src/zones.js';
import { NEED, used, stageName, upgradeBuilding, upgradeCost } from '../src/economy.js';
import { serialize, deserialize } from '../src/save.js';
import { applyTech } from '../src/tech.js';
import { buildEdge } from '../src/roads.js';
import { step } from '../src/sim.js';
import { early, tight } from '../src/city-stages.js';
import { blankGame } from './helpers.js';

describe('estágios dos prédios', () => {
  it('nasce mercadinho e vira supermercado com as vendas, aumentando estoque e fila', () => {
    blankGame(); const s = addShop('supermarket', 10, 10); applyTech(); const cap = s.maxGoods, seen = [stageName('shop', s)];
    for (let i = 0; i < NEED.shop[1]; i++) { used('shop', s); if (stageName('shop', s) !== seen[seen.length - 1]) seen.push(stageName('shop', s)); }
    expect(seen).toEqual(['Mercadinho', 'Mercado', 'Supermercado']); expect(s.maxGoods).toBe(cap + 6); used('shop', s, 999); expect(s.lvl).toBe(2);
  });
  it('na cidade funcionando, loja e fábrica crescem sozinhas', () => {
    const g = blankGame(); Object.keys(g.inventory).forEach((k) => { g.inventory[/** @type {'road'} */ (k)] = Infinity; });
    const f = addFactory(8, 10), s = addShop('mall', 16, 10); for (let x = 5; x < 20; x++) buildEdge(x, 11, x + 1, 11); for (const x of [10, 12, 14]) { addHome(x, 12, 1, 3); buildEdge(x, 12, x, 11); } settleYards();
    for (let t = 0; t < 420; t += 0.05) { game.running = true; game.over = false; game.weekTimer = 0; s.alert = 0; step(0.05); }
    expect(f.lvl).toBeGreaterThan(0); expect(s.lvl).toBeGreaterThan(0);
  });
  it('pagar adianta o estágio, sem repetir o crescimento logo depois', () => {
    const g = blankGame(); g.economy = true; g.money = 5000; const f = addFactory(8, 10); expect(upgradeBuilding('factory', f)).toBe(true);
    expect([f.lvl, f.use]).toEqual([1, NEED.factory[0]]); used('factory', f); expect(f.lvl).toBe(1); expect(upgradeCost('factory', f)).toBeGreaterThan(0);
  });
  it('salva o crescimento; jogo salvo antes dos estágios recebe o que a cidade já fez', () => {
    const g = blankGame(); g.sales = 60; g.goods = 10; const s = addShop('supermarket', 10, 10); addFactory(16, 10); used('shop', s, 30);
    const d = JSON.parse(JSON.stringify(serialize())); deserialize(JSON.parse(JSON.stringify(d))); expect([game.shops[0].lvl, game.shops[0].use]).toEqual([1, 30]);
    d.shops[0].length = 8; d.shops[0][7] = 0; d.factories[0].length = 8; deserialize(d); expect([game.shops[0].use, game.shops[0].lvl, game.factories[0].lvl]).toEqual([60, 1, 0]);
  });
  it('fazenda que cresce com visita no pátio espera a vaga para o segundo caminhão', () => {
    blankGame(); const a = addFarm(10, 10), d = addDepot(16, 10); farmTrucks(); const guest = d.trucks[0]; Object.assign(guest, { lot: a, spot: 1 });
    used('farm', a, NEED.farm[0]); expect(a.lvl).toBe(1); expect(a.truck2).toBeFalsy(); guest.lot = null; used('farm', a); expect(a.truck2).toBeTruthy();
  });
  it('os desenhos de cada estágio cabem no terreno', () => {
    for (const n of /** @type {const} */ (['factory', 'market', 'mall', 'farm', 'depot'])) for (const g of [early(n, 0), early(n, 1), tight(n, 0), tight(n, 2).more || tight(n, 2)]) {
      g.body.computeBoundingBox(); const b = /** @type {any} */ (g.body.boundingBox); expect(Math.max(-b.min.x, b.max.x)).toBeLessThan(1.62); expect(b.max.z).toBeLessThan(0.62); expect(b.min.z).toBeGreaterThan(-1.6);
    }
  });
});
