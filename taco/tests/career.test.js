import { describe, it, expect } from 'vitest';
import { game, GAMES, GEAR, MAX_LEVEL, gearCost, gearOf, reward, stars, totalGearCost, newCup, myPair, closeRound } from '../src/career.js';
import { VENUE_BY_ID } from '../src/venues.js';

describe('campanha', () => {
  it('30 jogos, nos 4 lugares, ficando mais difíceis', () => {
    for (let n = 1; n <= GAMES; n++) expect(VENUE_BY_ID[game(n).venue]).toBeTruthy();
    expect(game(1).venue).toBe('quintal');
    expect(game(30).venue).toBe('praia');
    expect(game(30).skill.timing).toBeLessThan(game(1).skill.timing);
    expect(game(25).target).toBeGreaterThan(game(1).target);
    expect(game(8).name).toContain('Desafio');
  });
  it('estrelas e moedas', () => {
    expect(stars({ won: false, diff: 0, penalties: 0 })).toBe(0);
    expect(stars({ won: true, diff: 2, penalties: 0 })).toBe(1);
    expect(stars({ won: true, diff: 5, penalties: 1 })).toBe(2);
    expect(stars({ won: true, diff: 5, penalties: 0 })).toBe(3);
    const g = game(10);
    const first = reward(g, { won: true, diff: 5, penalties: 0, points: 10 }, 0);
    const again = reward(g, { won: true, diff: 5, penalties: 0, points: 10 }, 3);
    expect(again.total).toBeLessThan(first.total);
    expect(reward(g, { won: false, diff: -4, penalties: 0, points: 6 }, 0).total).toBeGreaterThan(0);
  });
  it('economia: jogando bem dá para comprar quase tudo; jogando médio, uns 2/3', () => {
    let good = 0, mid = 0;
    for (let n = 1; n <= GAMES; n++) {
      good += reward(game(n), { won: true, diff: 6, penalties: 0, points: 10 }, 0).total;
      // perde uma vez (fazendo 4 pontos) e depois vence com 1 estrela
      mid += reward(game(n), { won: false, diff: -4, penalties: 0, points: 4 }, 0).total + reward(game(n), { won: true, diff: 2, penalties: 1, points: 10 }, 0).total;
    }
    const all = totalGearCost();
    expect(good).toBeGreaterThan(all * 0.85);
    expect(mid).toBeGreaterThan(all * 0.5);
    expect(mid).toBeLessThan(all);
  });
});

describe('equipamentos', () => {
  it('preço sobe e cada equipamento melhora o seu ponto', () => {
    for (let l = 1; l < MAX_LEVEL; l++) expect(gearCost(l)).toBeGreaterThan(gearCost(l - 1));
    const z = gearOf({}), m = gearOf(Object.fromEntries(GEAR.map((g) => [g.id, MAX_LEVEL])));
    for (const g of GEAR) expect(m[g.id]).toBeGreaterThan(z[g.id]);
  });
});

describe('Copa do Bairro', () => {
  it('8 duplas, quartas, semi e final', () => {
    const C = newCup('Eu', '#f00', 3);
    expect(C.teams.length).toBe(8);
    const me = C.teams.findIndex((t) => t.me);
    let r = 0.3;
    const rnd = () => (r = (r * 9301 + 49297) % 233280 / 233280);
    for (let k = 0; k < 3; k++) {
      const pair = myPair(C);
      expect(pair).toBeTruthy();
      closeRound(C, me, rnd);
    }
    expect(C.champion).toBe(me);
    const D = newCup('Eu', '#f00', 4);
    const pair = /** @type {number[]} */ (myPair(D));
    closeRound(D, pair.find((i) => !D.teams[i].me), rnd);
    expect(D.out).toBe(true);
  });
});
