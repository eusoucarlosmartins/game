import { describe, it, expect } from 'vitest';
import { game, on, setRandom, mulberry32, works } from '../src/state.js';
import { SCENARIO_BY_ID, setMapSize, COLS, ROWS } from '../src/config.js';
import { LONG_SCENARIOS } from '../src/long-phases.js';
import { startGame, weekPackages, choosePackage } from '../src/setup.js';
import { step, goalStatus } from '../src/sim.js';
import { repairIncident } from '../src/events.js';
import { onNetwork } from '../src/pathfind.js';
import { isConnected, accessCell, fitsYard, buildDepot } from '../src/zones.js';
import { paintZone } from '../src/zoning.js';
import { connect } from './helpers.js';
import { research, techStatus } from '../src/tech.js';

const PRIORITY = ['esteira', 'gondolas', 'caixas', 'galpao', 'usina', 'bitrem', 'motores', 'fidelidade', 'defensiva', 'premoldado', 'gps', 'urbanismo'];
const run = { result: 'tempo', why: '', stages: /** @type {number[]} */ ([]) };
on('victory', () => { run.result = 'venceu'; });
on('gameover', (r) => { if (run.result === 'tempo') { run.result = 'perdeu'; run.why = r; } });
on('stage', () => { run.stages.push(Math.round(game.time)); });
on('weekend', () => { if (SCENARIO_BY_ID[game.scenarioId]?.stages) { choosePackage(weekPackages()[0]); game.running = true; } });

function linkNew() {
  const cells = [...game.adj.keys()].map((k) => { const [x, y] = k.split(',').map(Number); return { x, y }; });
  for (const b of [...game.homes, ...works()]) {
    if (isConnected(b) && onNetwork(accessCell(b))) continue;
    const a = accessCell(b);
    let best = null, bd = Infinity;
    for (const c of cells) { const d = Math.abs(c.x - a.x) + Math.abs(c.y - a.y); if (d < bd && d > 0) { bd = d; best = c; } }
    if (best) connect(a, best);
  }
}
/** Jogador atento: pinta áreas perto do que já existe e abre transportadora ao lado de uma fábrica. */
function plan() {
  if (!game.zones.size) {
    const f = game.factories[0], s = game.shops[0];
    paintZone({ x: f.x - 6, y: f.y - 6 }, { x: f.x + 6, y: f.y + 6 }, 'I');
    paintZone({ x: s.x - 6, y: s.y - 6 }, { x: s.x + 6, y: s.y + 6 }, 'C');
    for (let x = 1; x < COLS - 1; x++) for (let y = 2; y < ROWS - 2; y++) if (!game.zones.has(`${x},${y}`) && (x + y) % 3 === 0) paintZone({ x, y }, { x, y }, 'R');
  }
}
function fleet() {
  if (!(game.inventory.depot > 0)) return;
  const f = game.factories[game.depots.length % game.factories.length];
  for (let r = 2; r < 14; r++) for (let y = f.y - r; y <= f.y + r; y++) for (let x = f.x - r - 2; x <= f.x + r + 2; x++) if (fitsYard(x, y) && buildDepot(x, y)) return;
}
/** @param {string} id @param {number} seed */
function play(id, seed) {
  Object.assign(run, { result: 'tempo', why: '', stages: [] });
  setRandom(mulberry32(seed));
  startGame({ mode: 'scenarios', scenarioId: id, campaign: true });
  const hub = game.shops[0].entrance;
  for (const b of works()) connect(b.entrance, hub);
  for (const h of game.homes) connect({ x: h.x, y: h.y }, hub);
  const zoned = SCENARIO_BY_ID[id].stages?.some((s) => s.goal.planned);
  let t = 0;
  for (; t < 2700 && !game.over; t += 0.05) {
    step(0.05);
    if (Math.round(t * 20) % 100) continue;
    if (zoned) plan();
    fleet(); linkNew(); repairIncident();
    for (const q of PRIORITY) if (techStatus(q) === 'ok') research(q);
    if (process.env.DBG && Math.round(t * 20) % 2000 === 0) console.log(id, Math.round(t), game.stage, goalStatus().text, '| f/l/faz/casas', game.factories.length, game.shops.length, game.farms.length, game.homes.length, 'asfalto', game.inventory.road, 'pedidos', game.ordersDone, 'raw', game.factories.map((f) => f.raw).join('/'));
  }
  return { ...run, t: Math.round(game.time) };
}

describe('fases longas', () => {
  for (const sc of LONG_SCENARIOS) {
    it(`${sc.name}: um jogador atento vence, etapa por etapa`, () => {
      const out = [];
      for (const seed of [8, 19, 42]) { const r = play(sc.id, seed); setMapSize(34, 22); out.push(r); console.log(`L ${sc.id} #${seed}: ${r.result} ${r.t}s etapas ${r.stages.join(',')} (par ${sc.par}) ${r.why}`); }
      expect(out.filter((r) => r.result === 'venceu').length).toBeGreaterThanOrEqual(2);
      const won = out.filter((r) => r.result === 'venceu');
      for (const r of won) expect(r.stages.length).toBe((sc.stages?.length || 0) - 1);
      expect(Math.min(...won.map((r) => r.t))).toBeLessThan(sc.par);
    }, 240000);
  }
});
