import { describe, it, expect } from 'vitest';
import { game, on, setRandom, mulberry32 } from '../src/state.js';
import { SCENARIO_BY_ID, CAMPAIGN, CAMPAIGN_PHASES, setMapSize } from '../src/config.js';
import { startGame, weekPackages, choosePackage } from '../src/setup.js';
import { step, goalStatus } from '../src/sim.js';
import { repairIncident } from '../src/events.js';
import { onNetwork } from '../src/pathfind.js';
import { isConnected, accessCell } from '../src/zones.js';
import { connect, linkNext } from './helpers.js';
import { research, techStatus } from '../src/tech.js';

// ordem de pesquisa de um jogador que cuida do abastecimento
const PRIORITY = ['esteira', 'gondolas', 'caixas', 'galpao', 'usina', 'bitrem', 'motores', 'fidelidade', 'defensiva', 'premoldado', 'gps', 'urbanismo'];

/** Liga cada prédio sem rua à célula de rede mais próxima. */
function linkNew() {
  const cells = [];
  for (const k of game.adj.keys()) {
    const [x, y] = k.split(',').map(Number);
    cells.push({ x, y });
  }
  for (const b of [...game.homes, ...game.factories, ...game.shops]) {
    if (isConnected(b) && onNetwork(accessCell(b))) continue;
    const a = accessCell(b);
    let best = null, bd = Infinity;
    for (const c of cells) {
      const d = Math.abs(c.x - a.x) + Math.abs(c.y - a.y);
      if (d < bd && d > 0) { bd = d; best = c; }
    }
    if (best) connect(a, best);
  }
}

// ouvintes registrados uma única vez: cada fase só troca o estado abaixo
const run = { result: 'tempo', id: '' };
on('victory', () => { run.result = 'venceu'; });
on('gameover', (r) => {
  if (run.result === 'tempo') run.result = 'perdeu';
  if (process.env.DBG) console.log(run.id, 'PERDEU', Math.round(game.time), r);
});
on('weekend', () => { choosePackage(weekPackages()[0]); game.running = true; });

/** @param {string} id @param {number} [seed] */
function playPhase(id, seed = 8) {
  run.result = 'tempo';
  run.id = id;
  setRandom(mulberry32(seed));
  startGame({ mode: 'scenarios', scenarioId: id, campaign: true });
  const sc = SCENARIO_BY_ID[id];
  {
    const hub = (game.shops[0] || game.factories[0]).entrance;
    for (const f of game.factories) connect(f.entrance, hub);
    for (const s of game.shops) connect(s.entrance, hub);
    for (const h of game.homes) connect({ x: h.x, y: h.y }, hub);
  }
  let t = 0;
  for (; t < 1600 && !game.over; t += 0.05) {
    if (sc.startLike !== 'career' && Math.round(t * 20) % 80 === 0) linkNext();
    step(0.05);
    if (process.env.DBG2 && t > 200 && Math.round(t * 20) % 300 === 0) console.log(id, Math.round(t), 'lojas', game.shops.map((x) => `${x.id} g${x.goods}/${x.maxGoods} q${x.queue}/${x.maxQueue} a${x.alert.toFixed(2)} lig${isConnected(x) ? 1 : 0}`).join(' | '), '| fáb', game.factories.map((f) => `${f.id} g${f.goods} w${f.workers} ${f.truck.state} lig${isConnected(f) ? 1 : 0}`).join(' | '), '| evento', game.event?.id);
    if (process.env.DBG && sc.startLike === 'career' && Math.round(t * 20) % 3000 === 0) console.log(id, Math.round(t), goalStatus().text, '| prédios', game.homes.length, game.factories.length, game.shops.length, 'estoque estrada', game.inventory.road, 'ligados', [...game.homes, ...game.factories, ...game.shops].filter((b) => isConnected(b)).length);
    if (sc.startLike === 'career' && Math.round(t * 20) % 100 === 0) {
      linkNew();
      repairIncident(); // o jogador consertaria na hora
      for (const tid of PRIORITY) if (techStatus(tid) === 'ok') research(tid);
    }
  }
  return { result: run.result, t: Math.round(t) };
}

describe('campanha', () => {
  it('40 fases em 9 atos, todas existentes e sem repetir', () => {
    expect(CAMPAIGN.length).toBe(9);
    expect(CAMPAIGN_PHASES.length).toBe(40);
    expect(new Set(CAMPAIGN_PHASES.map((p) => p.id)).size).toBe(40);
    for (const p of CAMPAIGN_PHASES) expect(SCENARIO_BY_ID[p.id]).toBeTruthy();
  });

  for (const id of ['c_first', 'c_river', 'c_metro', 'c_storm', 'c_final']) {
    it(`${SCENARIO_BY_ID[id].name}: um jogador atento vence (2 de 3 sorteios)`, () => {
      let wins = 0; // a cidade é sorteada: medido em 36 sorteios, a Capital dá cerca de 9 em 10
      for (const seed of [8, 19, 42]) {
        const r = playPhase(id, seed);
        console.log(`${id} #${seed}: ${r.result} em ${r.t}s (par ${SCENARIO_BY_ID[id].par}s)`);
        setMapSize(34, 22);
        if (r.result === 'venceu') wins++;
      }
      expect(wins).toBeGreaterThanOrEqual(2);
    });
  }
});

describe('progresso da campanha', () => {
  it('a fase seguinte só libera depois de vencer a anterior', async () => {
    const { phaseUnlocked, nextPhase, campaignProgress, currentPhase, phaseTools } = await import('../src/campaign.js');
    const { recordWin } = await import('../src/stars.js');
    localStorage.clear();
    expect(phaseUnlocked(0)).toBe(true);
    expect(phaseUnlocked(1)).toBe(false);
    expect(currentPhase()).toBe('c_first');
    recordWin('c_first', 60);
    expect(phaseUnlocked(1)).toBe(true);
    expect(currentPhase()).toBe('c_river');
    expect(nextPhase('c_first')).toBe('c_river');
    expect(nextPhase('c_final')).toBe('l_plan');
    expect(nextPhase('l_region')).toBe('b_londrina');
    expect(nextPhase('b_saopaulo')).toBeNull();
    expect(campaignProgress()).toMatchObject({ won: 1, stars: 3, done: false });
    expect(phaseTools('c_first')).toEqual(['road']);
    expect(phaseTools('island')).toBeNull();
  });
});
