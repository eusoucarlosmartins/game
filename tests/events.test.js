import { describe, it, expect, beforeEach } from 'vitest';
import { blankGame, run } from './helpers.js';
import { game } from '../src/state.js';
import { startEvent, updateEvents, speedFactor, onStrike, incidentEdge, repairIncident } from '../src/events.js';
import { layPath, edgeBetween } from '../src/roads.js';
import { findPath } from '../src/pathfind.js';
import { addFactory, addHome, addShop } from '../src/zones.js';
import { step } from '../src/sim.js';
import { generateTerrain } from '../src/grid.js';
import { serialize, deserialize } from '../src/save.js';

describe('eventos', () => {
  beforeEach(() => blankGame());

  it('o primeiro evento é sempre bom e os eventos acabam sozinhos', () => {
    addFactory(10, 10);
    for (let i = 0; i < 20; i++) {
      game.eventCount = 0;
      game.event = null;
      const ev = startEvent();
      expect(['liquidacao', 'mutirao']).toContain(ev?.id);
    }
    game.event = null;
    startEvent('chuva');
    expect(speedFactor()).toBeLessThan(1);
    updateEvents(100);
    expect(game.event).toBeNull();
    expect(speedFactor()).toBe(1);
  });

  it('greve para a produção da fábrica escolhida', () => {
    const f = addFactory(10, 10);
    f.goods = 0;
    f.workers = 3;
    game.eventCount = 1;
    startEvent('greve');
    expect(onStrike(f)).toBe(true);
    const before = f.goods;
    run(step, 10);
    expect(f.goods).toBe(before);
  });

  it('mutirão dá asfalto', () => {
    const r = game.inventory.road;
    startEvent('mutirao');
    expect(game.inventory.road).toBe(r + 12);
  });

  it('acidente fecha uma rua movimentada: a rota desvia e volta depois', () => {
    game.mode = 'creative';
    // duas ligações paralelas entre a casa e a fábrica
    addHome(4, 6);
    addFactory(16, 6);
    layPath([[4, 6], [4, 7], [16, 7]]);
    layPath([[4, 7], [4, 10], [16, 10], [16, 7]]);
    for (let x = 4; x < 16; x++) layPath([[x, 7], [x + 1, 7]]);
    run(step, 3); // carros a caminho, ruas com uso
    game.eventCount = 1;
    const ev = startEvent('acidente');
    expect(ev).not.toBeNull();
    const e = /** @type {any} */ (incidentEdge());
    expect(e.blocked).toBe('acidente');
    const p = /** @type {any[]} */ (findPath({ x: 4, y: 7 }, { x: 16, y: 7 }));
    const usesBlocked = p.some((c, i) => i > 0 && edgeBetween(p[i - 1].x, p[i - 1].y, c.x, c.y) === e);
    expect(usesBlocked).toBe(false);
    updateEvents(100);
    expect(e.blocked).toBeFalsy();
  });

  it('ponte interditada: reparo custa 1 ponte e libera na hora', () => {
    game.water = generateTerrain('valley');
    const y = 6;
    const xs = game.water[y].map((w, x) => (w ? x : -1)).filter((x) => x >= 0);
    layPath([[xs[0] - 2, y], [xs[xs.length - 1] + 2, y]]);
    game.eventCount = 1;
    startEvent('ponte');
    const e = /** @type {any} */ (incidentEdge());
    expect(e.isBridge).toBe(true);
    expect(findPath({ x: xs[0] - 2, y }, { x: xs[xs.length - 1] + 2, y })).toBeNull();
    const b = game.inventory.bridge;
    expect(repairIncident()).toBe('ok');
    expect(game.inventory.bridge).toBe(b - 1);
    expect(findPath({ x: xs[0] - 2, y }, { x: xs[xs.length - 1] + 2, y })).not.toBeNull();
  });

  it('o incidente continua depois de salvar e carregar', () => {
    game.water = generateTerrain('valley');
    const y = 6;
    const xs = game.water[y].map((w, x) => (w ? x : -1)).filter((x) => x >= 0);
    layPath([[xs[0] - 2, y], [xs[xs.length - 1] + 2, y]]);
    game.eventCount = 1;
    startEvent('ponte');
    addShop('supermarket', 4, 12);
    deserialize(JSON.parse(JSON.stringify(serialize())));
    expect(incidentEdge()?.blocked).toBe('ponte');
  });
});

describe('chuva alaga a margem', () => {
  beforeEach(() => blankGame());

  /** Rua paralela ao rio (na margem) e uma rua longe da água. */
  function city() {
    game.water = generateTerrain('valley');
    const y = 6;
    const xs = game.water[y].map((w, x) => (w ? x : -1)).filter((x) => x >= 0);
    const bankX = xs[0] - 1; // célula de terra encostada no rio
    layPath([[bankX, 4], [bankX, 9]]);
    layPath([[3, 15], [8, 15]]);
    return bankX;
  }

  it('alaga trechos na beira da água, as rotas evitam e a água baixa no fim', () => {
    const bankX = city();
    game.eventCount = 1;
    startEvent('chuva');
    const wet = [...game.edges.values()].filter((e) => e.flooded);
    expect(wet.length).toBeGreaterThan(0);
    expect(wet.every((e) => [e.a, e.b].some((p) => Math.abs(p.x - bankX) <= 1))).toBe(true);
    expect(edgeBetween(3, 15, 4, 15)?.flooded).toBeFalsy(); // longe da água não alaga
    const w = /** @type {any} */ (wet[0]);
    expect(findPath(w.a, w.b)).toBeNull();
    updateEvents(100);
    expect([...game.edges.values()].some((e) => e.flooded)).toBe(false);
    expect(findPath(w.a, w.b)).not.toBeNull();
  });

  it('não dá para construir rua comum na margem durante a chuva', async () => {
    const { buildEdge } = await import('../src/roads.js');
    city();
    game.eventCount = 1;
    startEvent('chuva');
    const b12 = game.water[12].findIndex(Boolean) - 1; // margem na linha 12
    expect(buildEdge(b12 - 1, 12, b12, 12)).toBe(false);
    expect(buildEdge(3, 17, 4, 17)).toBe(true); // longe da água, normal
  });

  it('pontes não alagam', () => {
    game.water = generateTerrain('valley');
    const y = 6;
    const xs = game.water[y].map((w, x) => (w ? x : -1)).filter((x) => x >= 0);
    layPath([[xs[0] - 1, y], [xs[xs.length - 1] + 1, y]]);
    game.eventCount = 1;
    startEvent('chuva');
    expect([...game.edges.values()].some((e) => e.isBridge && e.flooded)).toBe(false);
  });
});
