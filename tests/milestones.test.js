import { describe, it, expect, beforeEach } from 'vitest';
import { blankGame } from './helpers.js';
import { game, on } from '../src/state.js';
import { MILESTONES, checkMilestones } from '../src/milestones.js';
import { addHome } from '../src/zones.js';
import { serialize, deserialize } from '../src/save.js';

describe('marcos', () => {
  beforeEach(() => blankGame());

  it('paga pesquisa uma única vez ao atingir a meta', () => {
    /** @type {string[]} */
    const seen = [];
    on('milestone', (m) => seen.push(m.id));
    game.goods = 30;
    checkMilestones();
    checkMilestones();
    expect(game.milestones).toEqual(['goods25']);
    expect(game.rp).toBe(15);
    expect(seen.filter((x) => x === 'goods25').length).toBe(1);
  });

  it('população e torres contam pelos bairros', () => {
    for (let i = 0; i < 2; i++) addHome(3 + i * 3, 5, 1, 4); // 2 torres = 150 hab
    checkMilestones();
    expect(game.milestones).toContain('pop100');
    expect(game.milestones).toContain('tower1');
    expect(game.milestones).not.toContain('pop250');
  });

  it('cenários não dão marcos e os ids são únicos', () => {
    game.mode = 'scenarios';
    game.goods = 1000;
    checkMilestones();
    expect(game.milestones).toEqual([]);
    expect(new Set(MILESTONES.map((m) => m.id)).size).toBe(MILESTONES.length);
  });

  it('marcos ficam salvos', () => {
    game.sales = 60;
    checkMilestones();
    deserialize(JSON.parse(JSON.stringify(serialize())));
    expect(game.milestones).toEqual(['sales50']);
  });
});
