import { describe, it, expect, afterEach } from 'vitest';
import { game, setRandom, mulberry32 } from '../src/state.js';
import { COLS, ROWS, setMapSize, MAP_SIZES } from '../src/config.js';
import { randomTerrain, isInside } from '../src/grid.js';
import { startGame } from '../src/setup.js';
import { serialize, deserialize } from '../src/save.js';
import { step } from '../src/sim.js';
import { hasRoadAt } from '../src/roads.js';
import { connect } from './helpers.js';

afterEach(() => setMapSize(34, 22));

describe('tamanhos de mapa', () => {
  it('cada tamanho começa com a grade certa e prédios dentro dela', () => {
    for (const sz of MAP_SIZES) {
      setRandom(mulberry32(4));
      startGame({ mode: 'career', map: 'valley', size: sz.id });
      expect([COLS, ROWS]).toEqual([sz.cols, sz.rows]);
      expect(game.water.length).toBe(sz.rows);
      expect(game.water[0].length).toBe(sz.cols);
      for (const b of [...game.homes, ...game.factories, ...game.shops]) expect(isInside(b.x, b.y)).toBe(true);
    }
  });

  it('cenários sempre usam o mapa médio de antes', () => {
    startGame({ mode: 'scenarios', scenarioId: 'island', size: 'large' });
    expect([COLS, ROWS]).toEqual([34, 22]);
  });

  it('o tamanho e o código do mapa ficam salvos', () => {
    startGame({ mode: 'career', map: 'random', size: 'large', seed: 4242 });
    const water = JSON.stringify(game.water);
    const d = JSON.parse(JSON.stringify(serialize()));
    setMapSize(34, 22);
    deserialize(d);
    expect([COLS, ROWS, game.size, game.seed]).toEqual([56, 38, 'large', 4242]);
    expect(JSON.stringify(game.water)).toBe(water);
    delete d.cols; deserialize(d); expect([COLS, ROWS, game.water.length]).toEqual([48, 32, 32]); // jogo salvo antes de os mapas crescerem
    deserialize(JSON.parse(JSON.stringify(serialize()))); expect([COLS, ROWS]).toEqual([48, 32]);
  });
});

describe('mapas sorteados', () => {
  it('o mesmo código gera o mesmo mapa; códigos diferentes, mapas diferentes', () => {
    const a = JSON.stringify(randomTerrain(123));
    expect(JSON.stringify(randomTerrain(123))).toBe(a);
    expect(JSON.stringify(randomTerrain(124))).not.toBe(a);
  });

  it('sempre sobra pelo menos 70% de terra e sempre tem água', () => {
    for (const sz of MAP_SIZES) {
      setMapSize(sz.cols, sz.rows);
      for (let seed = 1; seed <= 40; seed++) {
        const w = randomTerrain(seed);
        const wet = w.flat().filter(Boolean).length;
        expect(wet).toBeGreaterThan(0);
        expect(wet / (sz.cols * sz.rows)).toBeLessThanOrEqual(0.3);
      }
    }
  });

  for (const sz of MAP_SIZES) {
    for (const seed of [11, 222, 3333]) {
      it(`${sz.name} #${seed}: dá para ligar o começo da carreira e não perder em 4 min`, () => {
        setRandom(mulberry32(seed));
        startGame({ mode: 'career', map: 'random', size: sz.id, seed });
        const f = game.factories[0], s = game.shops[0];
        expect(f && s).toBeTruthy();
        connect(f.entrance, s.entrance);
        for (const h of game.homes) connect({ x: h.x, y: h.y }, s.entrance);
        expect(hasRoadAt(f.entrance.x, f.entrance.y)).toBe(true);
        expect(Object.values(game.inventory).every((n) => n >= 0)).toBe(true);
        let t = 0;
        while (t < 240 && !game.over) {
          if (!game.running) game.running = true;
          step(0.05);
          t += 0.05;
        }
        expect(game.over).toBe(false);
      });
    }
  }
});
