import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { blankGame } from './helpers.js';
import { game, on } from '../src/state.js';
import { checkEndgame, endgameTarget, rankFor, hallOfFame, ENDGAME_POP } from '../src/endgame.js';
import { addHome } from '../src/zones.js';
import { setMapSize } from '../src/config.js';
import { serialize, deserialize } from '../src/save.js';

describe('final da carreira', () => {
  beforeEach(() => {
    localStorage.clear();
    blankGame();
    game.size = 'small';
  });
  afterEach(() => setMapSize(34, 22));

  it('a meta depende do tamanho do mapa', () => {
    expect(endgameTarget()).toBe(ENDGAME_POP.small);
    game.size = 'large';
    expect(endgameTarget()).toBe(2000);
  });

  it('chegar à população dispara o final uma única vez e grava o recorde', () => {
    /** @type {any[]} */
    const seen = [];
    on('endgame', (r) => seen.push(r));
    for (let i = 0; i < 7; i++) addHome(3 + i * 3, 5, 1, 4); // 7 torres = 525
    expect(checkEndgame()).toBeNull();
    for (let i = 0; i < 2; i++) addHome(3 + i * 3, 9, 1, 4); // 675
    game.week = 5;
    const r = /** @type {any} */ (checkEndgame());
    expect(r.rank.id).toBe('diamante');
    expect(r.best).toBe(true);
    expect(checkEndgame()).toBeNull();
    expect(seen.length).toBe(1);
    expect(hallOfFame().small.week).toBe(5);
  });

  it('não vale no criativo e fica salvo que já terminou', () => {
    game.mode = 'creative';
    for (let i = 0; i < 9; i++) addHome(3 + i * 3, 5, 1, 4);
    expect(checkEndgame()).toBeNull();
    game.mode = 'career';
    checkEndgame();
    deserialize(JSON.parse(JSON.stringify(serialize())));
    expect(game.endgameDone).toBe(true);
  });

  it('classificação pela semana', () => {
    expect([rankFor(8, 'medium').id, rankFor(10, 'medium').id, rankFor(14, 'medium').id, rankFor(20, 'medium').id]).toEqual(['diamante', 'ouro', 'prata', 'bronze']);
    expect(rankFor(6, 'small').id).toBe('ouro');
  });
});
