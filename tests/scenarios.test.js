import { SCENARIO_BY_ID } from '../src/config.js';
import { describe, it, expect } from 'vitest';
import { game, on, setRandom, mulberry32 } from '../src/state.js';
import { SCENARIOS } from '../src/config.js';
import { startGame } from '../src/setup.js';
import { step } from '../src/sim.js';
import { edgeBetween, upgradeAvenue } from '../src/roads.js';
import { connect, route, linkNext } from './helpers.js';
import { busClick } from '../src/transit.js';
import { starsFor, timeFor3, recordWin, bestStars, starText } from '../src/stars.js';

describe('cenários', () => {
  for (const sc of SCENARIOS.filter((x) => x.kind !== 'fix' && !x.hidden && !x.stages)) {
    it(`${sc.name}: um jogador simples consegue vencer com o material dado`, () => {
      setRandom(mulberry32(21));
      startGame({ mode: 'scenarios', scenarioId: sc.id });
      const hub = game.shops[0].entrance;
      for (const f of game.factories) connect(f.entrance, hub);
      for (const s of game.shops.slice(1)) connect(s.entrance, hub);
      for (const h of game.homes) connect({ x: h.x, y: h.y }, hub);
      // na Hora do Rush, a rua principal vira avenida
      if (sc.id === 'rush_hour') {
        const p = route(game.factories[0].entrance, hub);
        for (let i = 1; i < p.length; i++) {
          const e = edgeBetween(p[i - 1].x, p[i - 1].y, p[i].x, p[i].y);
          if (e && game.inventory.avenue > 0) upgradeAvenue(e, false);
        }
      }
      // no Expresso Operário, linhas de ônibus dos bairros até o shopping
      if (sc.goal.minBusShare) {
        for (const h of game.homes) {
          if (game.inventory.bus <= 0) break;
          busClick(h.x, h.y);
          busClick(hub.x, hub.y);
        }
        expect(game.busLines.length).toBeGreaterThanOrEqual(2);
      }
      expect(Object.values(game.inventory).every((n) => n >= 0)).toBe(true);
      let won = false;
      on('victory', () => { won = true; });
      let t = 0;
      for (; t < 1200 && !won; t += 0.05) { if (Math.round(t * 20) % 80 === 0) linkNext(); step(0.05); }
      expect(won).toBe(true);
      console.log(`${sc.id}: venceu em ${Math.round(t)}s (${starsFor(sc.id, t)}★, par ${sc.par}s)`);
    });
  }

  it('estrelas pelo tempo e recorde só quando melhora', () => {
    localStorage.clear();
    expect(starsFor('supply_chain', 200)).toBe(3);
    expect(starsFor('supply_chain', 400)).toBe(2);
    expect(starsFor('supply_chain', 900)).toBe(1);
    localStorage.clear(); // três metas: vencer, no tempo e com poucas ruas, até em partidas diferentes
    expect(recordWin('supply_chain', 900, false).stars).toBe(1); expect(recordWin('supply_chain', 900, true).stars).toBe(2); expect(recordWin('supply_chain', 100, false).stars).toBe(3); expect(bestStars().supply_chain.stars).toBe(3); localStorage.clear();
    expect(recordWin('supply_chain', 600).best).toBe(true);
    expect(recordWin('supply_chain', 700).best).toBe(false);
    expect(recordWin('supply_chain', 250).best).toBe(true);
    expect(bestStars().supply_chain).toEqual({ stars: 3, time: 250 });
    expect(starText(2)).toBe('★★☆');
  });

  it('toda fase dá para fazer 3 estrelas: a hora de aguentar nunca passa do tempo exigido, e cabe no prazo', () => {
    for (const [id, sc] of Object.entries(SCENARIO_BY_ID)) {
      if (sc.goal.survive) expect([id, starsFor(id, sc.goal.survive + 0.05), starsFor(id, sc.goal.survive + 60)]).toEqual([id, 3, 2]);
      if (sc.goal.timeLimit) expect(timeFor3(id)).toBeLessThan(sc.goal.timeLimit);
    }
  });

  it('quem fez a Ponte Única em 5:00 com a regra antiga recebe a terceira estrela', () => {
    localStorage.setItem('traffic-architect-stars', JSON.stringify({ fix_bridge: { stars: 2, time: 300 }, fix_isolated: { stars: 2, time: 376 }, island: { stars: 3, time: 900 } }));
    expect(bestStars()).toEqual({ fix_bridge: { stars: 3, time: 300 }, fix_isolated: { stars: 2, time: 376 }, island: { stars: 3, time: 900 } });
    localStorage.clear();
  });
});
