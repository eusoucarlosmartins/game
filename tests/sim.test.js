import { describe, it, expect, beforeEach } from 'vitest';
import { blankGame, run, linkNext } from './helpers.js';
import { game, on, setRandom, mulberry32 } from '../src/state.js';
import { layPath } from '../src/roads.js';
import { addFactory, addHome, addShop, grantXp, population } from '../src/zones.js';
import { step } from '../src/sim.js';
import { startGame, weekPackages, choosePackage } from '../src/setup.js';

describe('cidade', () => {
  beforeEach(() => blankGame());

  it('cadeia completa: moradores trabalham, caminhões abastecem, clientes compram', () => {
    game.mode = 'creative';
    const f = addFactory(20, 8);
    const s = addShop('supermarket', 6, 8);
    addHome(12, 4);
    addHome(14, 4);
    layPath([[12, 4], [12, 9], [20, 9]]);
    layPath([[14, 4], [14, 9]]);
    layPath([[12, 9], [6, 9]]);
    f.goods = 0;
    s.goods = 0;
    run(step, 120);
    expect(game.goods).toBeGreaterThan(0);
    expect(game.sales).toBeGreaterThan(0);
    expect(game.trips.length).toBeGreaterThan(0);
  });

  it('loja sem estrada não colapsa: ainda não tem clientes', () => {
    addShop('supermarket', 6, 8);
    run(step, 300);
    expect(game.over).toBe(false);
  });

  it('na carreira, loja ligada mas sem abastecimento leva à derrota', () => {
    const s = addShop('supermarket', 6, 8);
    s.goods = 0;
    layPath([[6, 9], [8, 9]]);
    let reason = '';
    on('gameover', (r) => { reason = r; });
    run(step, 200);
    expect(game.over).toBe(true);
    expect(reason).toMatch(/MERC/);
  });

  it('bairro evolui com viagens e ganha mais carros', () => {
    const h = addHome(5, 5);
    const cars = h.cars.length;
    grantXp(h, 4);
    expect(h.tier).toBe(2);
    expect(h.cars.length).toBeGreaterThan(cars);
    expect(population()).toBe(22);
  });
});

describe('partida', () => {
  it('carreira começa com fábrica, mercado e casas', () => {
    setRandom(mulberry32(3));
    startGame({ mode: 'career', map: 'valley' });
    expect(game.factories.length).toBe(1);
    expect(game.shops.length).toBe(1);
    expect(game.homes.length).toBeGreaterThanOrEqual(2);
  });

  it('cenário 1 pode ser vencido ligando a fábrica ao shopping e quem chega depois', () => {
    setRandom(mulberry32(5));
    startGame({ mode: 'scenarios', scenarioId: 'supply_chain' });
    layPath([[24, 11], [7, 11]]);
    let won = false;
    on('victory', () => { won = true; });
    for (let t = 0; t < 600 && !won; t += 4) { linkNext(); run(step, 4); }
    expect(won).toBe(true);
  });

  it('verba semanal soma asfalto e o extra e avança a semana', () => {
    setRandom(mulberry32(1));
    startGame({ mode: 'career', map: 'bay' });
    const [pkg] = weekPackages();
    const road = game.inventory.road;
    choosePackage(pkg);
    expect(game.inventory.road).toBe(road + pkg.road);
    expect(game.week).toBe(2);
  });
});

describe('mapa de calor', () => {
  it('ruas usadas acumulam movimento, e ele some sem tráfego', async () => {
    const { heatColor, ui } = await import('../src/render.js');
    blankGame();
    game.mode = 'creative';
    addFactory(20, 8);
    addShop('supermarket', 6, 8);
    addHome(12, 4);
    layPath([[12, 4], [12, 9], [20, 9]]);
    layPath([[12, 9], [6, 9]]);
    run(step, 60);
    const flows = [...game.edges.values()].map((e) => e.flow || 0);
    const max = Math.max(...flows);
    expect(max).toBeGreaterThan(1);
    ui.dark = false;
    const busiest = [...game.edges.values()].find((e) => e.flow === max);
    expect(heatColor(/** @type {any} */ (busiest), max)).toBe('#f97316');
    expect(heatColor(/** @type {any} */ ({ heat: 0.9, flow: 0 }), max)).toBe('#ef4444');
    for (const e of game.edges.values()) e.flow = 10;
    game.cars.length = 0;
    game.trucks.length = 0;
    run(step, 60);
    expect(Math.max(...[...game.edges.values()].map((e) => e.flow || 0))).toBeLessThan(1);
  });
});
