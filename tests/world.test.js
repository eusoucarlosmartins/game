import { describe, it, expect, beforeEach } from 'vitest';
import { game, on, setRandom, mulberry32 } from '../src/state.js';
import { COLS, ROWS, SCENARIO_BY_ID, setMapSize } from '../src/config.js';
import { WORLD } from '../src/world-cities.js';
import { startGame, addPermanent, weekPackages, choosePackage } from '../src/setup.js';
import { step } from '../src/sim.js';
import { cities } from '../src/sc.js';
import { isInside, isWater } from '../src/grid.js';
import { onNetwork } from '../src/pathfind.js';
import { isConnected, accessCell } from '../src/zones.js';
import { repairIncident } from '../src/events.js';
import { serialize, deserialize } from '../src/save.js';
import { research, techStatus, TECHS } from '../src/tech.js';
import { recordWin, bestStars } from '../src/stars.js';
import { permanent, buyPermanent, permStatus, worldProgress, cityOpen, nextCityId, resetPermanent, STAR_COST } from '../src/world.js';
import { saveSlot, exportSlot, exportOnlyProgress, importSlot, listSlots, MAX_SLOTS } from '../src/slots.js';
import { connect } from './helpers.js';

const run = { result: '', why: '' };
on('victory', () => { run.result = 'venceu'; });
on('gameover', (r) => { run.result = 'perdeu'; run.why = r; });
on('weekend', () => { choosePackage(weekPackages()[0]); game.running = true; });
const PRIORITY = ['esteira', 'gondolas', 'caixas', 'galpao', 'usina', 'bitrem', 'motores', 'fidelidade', 'defensiva', 'premoldado', 'gps', 'urbanismo'];

/** Jogador simples: liga cada prédio novo à rede e pesquisa o abastecimento. @param {string} id @param {number} seed @param {string[]} [perm] */
function play(id, seed, perm = []) {
  Object.assign(run, { result: 'tempo', why: '' }); setRandom(mulberry32(seed));
  startGame({ mode: 'scenarios', scenarioId: id, perm });
  const link = () => {
    for (const b of [...game.shops, ...game.factories, ...game.homes]) {
      if (isConnected(b) && onNetwork(accessCell(b))) continue;
      const a = accessCell(b), net = [...game.adj.keys()].map((k) => k.split(',').map(Number)).filter(([x, y]) => x !== a.x || y !== a.y);
      const near = net.length ? net.reduce((p, q) => (Math.hypot(p[0] - a.x, p[1] - a.y) <= Math.hypot(q[0] - a.x, q[1] - a.y) ? p : q)) : [game.shops[0].entrance.x, game.shops[0].entrance.y];
      connect(a, { x: near[0], y: near[1] });
    }
  };
  link(); let n = 0;
  for (; n < 1600 * 20 && !game.over; n++) {
    step(0.05);
    if (n % 100 === 0) { link(); repairIncident(); for (const t of PRIORITY) if (techStatus(t) === 'ok') research(t); }
  }
  return { result: run.result, why: run.why, t: Math.round(n / 20) };
}

describe('mapas das cidades do Mundo', () => {
  for (const c of WORLD) it(`${c.name}: em terra, com espaço para crescer`, () => {
    setRandom(mulberry32(3)); startGame({ mode: 'scenarios', scenarioId: c.id });
    if (process.env.MAPA) { process.stdout.write(`G ${c.name}\n`); for (let y = 0; y < ROWS; y++) process.stdout.write(`G ${Array.from({ length: COLS }, (_, x) => { const q = cities().find((k) => Math.floor(k.x) === x && Math.floor(k.y) === y); return q ? q.name[0] : isWater(x, y) ? '~' : game.outside?.[y][x] ? ' ' : '.'; }).join('')}\n`); }
    const me = cities().find((q) => q.id === c.id); expect(me && isInside(Math.floor(me.x), Math.floor(me.y)) && !isWater(Math.floor(me.x), Math.floor(me.y))).toBe(true);
    let land = 0; for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (isInside(x, y) && !isWater(x, y)) land++;
    expect(land / (COLS * ROWS)).toBeGreaterThan(0.45);
    expect(game.factories.length && game.shops.length && game.homes.length === 3).toBeTruthy();
    const w = JSON.stringify([game.water, game.outside]); deserialize(JSON.parse(JSON.stringify(serialize()))); expect(JSON.stringify([game.water, game.outside])).toBe(w);
    setMapSize(34, 22);
  });
});

describe('cidades do Mundo: um jogador simples vence sem nenhuma melhoria permanente', () => {
  for (const c of WORLD) it(c.name, () => {
    const r = [8, 19, 42].map((s) => play(c.id, s)); setMapSize(34, 22);
    process.stdout.write(`W ${c.name.padEnd(20)} par ${c.par}  ${r.map((x) => `${x.result} ${x.t}s ${x.why.slice(0, 40)}`).join(' | ')}\n`);
    expect(r.filter((x) => x.result === 'venceu').length).toBeGreaterThanOrEqual(c.goal.collapse ? 2 : 3);
  });
});

describe('árvore permanente', () => {
  beforeEach(() => localStorage.clear());
  it('três fases da campanha valem uma cidade para abrir níveis', () => {
    recordWin('c_first', 10); recordWin('c_river', 10); expect(buyPermanent('motores')).toBe(true); expect(permStatus('defensiva')).toBe('cities');
    recordWin('supply_chain', 10); expect(worldProgress()).toMatchObject({ reach: 1, won: 0, phases: 3 }); expect(permStatus('defensiva')).toBe('ok');
  });
  it('cidade salva recebe só o que falta, uma vez', () => {
    startGame({ mode: 'scenarios', scenarioId: 'w_blumenau', campaign: true, perm: ['motores'] });
    const road = game.inventory.road, bridge = game.inventory.bridge, cap = game.factories[0].maxGoods;
    expect(addPermanent(['motores', 'esteira', 'galpao', 'usina', 'premoldado'])).toBe(4);
    expect(game.inventory.road).toBe(road + 10); expect(game.inventory.bridge).toBe(bridge + 1); expect(game.factories[0].maxGoods).toBe(cap + 3);
    expect(addPermanent(['motores', 'esteira', 'galpao', 'usina', 'premoldado'])).toBe(0); expect(game.inventory.road).toBe(road + 10);
  });
  it('estrelas das cidades e da campanha pagam; nível alto pede cidades conquistadas', () => {
    expect(permStatus('motores')).toBe('short');
    recordWin('c_first', 10); expect(worldProgress()).toMatchObject({ won: 0, total: 3, free: 3 });
    expect(buyPermanent('defensiva')).toBe(false); expect(buyPermanent('motores')).toBe(true); expect(permStatus('defensiva')).toBe('cities');
    recordWin('w_blumenau', 10); expect(buyPermanent('defensiva')).toBe(true); expect(permanent()).toEqual(['motores', 'defensiva']);
    expect(worldProgress().free).toBe(4); resetPermanent(); expect(worldProgress().free).toBe(6);
  });
  it('as melhorias já valem no começo da cidade, com o material delas, e ficam no save', () => {
    setRandom(mulberry32(1)); startGame({ mode: 'scenarios', scenarioId: 'w_blumenau', perm: ['usina', 'esteira', 'galpao'] });
    expect(game.factories[0].maxGoods).toBe(11); expect(game.inventory.road).toBe(SCENARIO_BY_ID.w_blumenau.inventory.road + 10);
    deserialize(JSON.parse(JSON.stringify(serialize()))); expect(game.tech).toEqual(['usina', 'esteira', 'galpao']); setMapSize(34, 22);
  });
  it('com a árvore toda aberta a última cidade sai bem mais rápido', () => {
    const all = TECHS.map((t) => t.id), sum = (/** @type {string[]} */ perm) => [2, 4].map((s) => play('w_miguel', s, perm)), A = sum([]), B = sum(all), a = { t: A[0].t + A[1].t }, b = { t: B[0].t + B[1].t }; setMapSize(34, 22);
    process.stdout.write(`W árvore: ${a.t}s -> ${b.t}s\n`); expect([...A, ...B].every((r) => r.result === 'venceu')).toBe(true); expect(b.t).toBeLessThan(a.t * 0.9);
  });
  it('cidades abrem pelas vizinhas, e dá para chegar a todas', () => {
    expect(WORLD.filter((c) => cityOpen(c.id)).map((c) => c.id)).toEqual(['w_blumenau']);
    for (let i = 0, last = ''; i < WORLD.length; i++) { const n = nextCityId(last); expect(n).toBeTruthy(); recordWin(/** @type {string} */ (n), 10); last = /** @type {string} */ (n); }
    expect(Object.keys(bestStars()).length).toBe(14); expect(nextCityId()).toBe(null); expect(worldProgress().done).toBe(true);
  });
  it('o total de estrelas do jogo basta para a árvore inteira', () => {
    const cost = TECHS.reduce((n, t) => n + STAR_COST[t.tier - 1], 0); expect(cost).toBe(72); expect((14 + 15) * 3).toBeGreaterThanOrEqual(cost);
  });
});

describe('levar estrelas e árvore para outro aparelho', () => {
  beforeEach(() => { localStorage.clear(); setRandom(mulberry32(1)); startGame({ mode: 'career', map: 'valley' }); });
  const file = (/** @type {any} */ progress) => JSON.stringify({ app: 'traffic-architect', progress });
  it('o arquivo da cidade leva o progresso, e o outro aparelho recebe tudo', () => {
    recordWin('w_blumenau', 10); recordWin('c_first', 10); buyPermanent('motores'); buyPermanent('defensiva');
    const text = /** @type {string} */ (exportSlot(/** @type {any} */ (saveSlot()).id)), before = JSON.stringify([bestStars(), permanent()]);
    localStorage.clear(); expect(importSlot(text)).toMatchObject({ ok: true, progress: { stars: 6, techs: 2 } });
    expect(JSON.stringify([bestStars(), permanent()])).toBe(before); expect(listSlots().length).toBe(1);
    expect(importSlot(text).progress).toEqual({ stars: 0, techs: 0 }); // de novo: não duplica
  });
  it('soma com o que já existe, ficando a melhor marca de cada fase', () => {
    recordWin('w_blumenau', 10); recordWin('w_itajai', 9999); buyPermanent('motores');
    importSlot(file({ stars: { w_blumenau: { stars: 1, time: 700 }, w_itajai: { stars: 3, time: 200 }, c_first: { stars: 2, time: 200 } }, tree: ['esteira'] }));
    expect(bestStars()).toEqual({ w_blumenau: { stars: 3, time: 10 }, w_itajai: { stars: 3, time: 200 }, c_first: { stars: 2, time: 200 } });
    expect(permanent().sort()).toEqual(['esteira', 'motores']);
  });
  it('as duas árvores somadas nunca custam mais do que as estrelas pagam', () => {
    recordWin('w_blumenau', 10); for (const t of ['motores', 'defensiva', 'esteira']) buyPermanent(t);
    importSlot(file({ stars: { w_blumenau: { stars: 3, time: 10 } }, tree: ['usina', 'gondolas'] }));
    expect(permanent()).toEqual(['motores', 'defensiva', 'esteira']); expect(worldProgress().spent).toBeLessThanOrEqual(worldProgress().total);
  });
  it('arquivo adulterado não inventa estrela nem melhoria', () => {
    importSlot(file({ stars: { w_blumenau: { stars: 99, time: 1 }, inventada: { stars: 3, time: 1 }, constructor: { stars: 3, time: 1 }, w_itajai: null, c_first: { stars: 3, time: 'x' } }, tree: ['autonomo', '<b>', 7] }));
    expect(bestStars()).toEqual({}); expect(permanent()).toEqual([]);
    for (const bad of [file(null), file([]), file({ stars: 'x', tree: 'y' })]) expect(() => importSlot(bad)).not.toThrow();
  });
  it('com a lista de cidades cheia o progresso entra mesmo assim; cópia antiga continua valendo', () => {
    recordWin('w_blumenau', 10); const only = exportOnlyProgress(), full = /** @type {string} */ (exportSlot(/** @type {any} */ (saveSlot()).id)), old = JSON.parse(full); delete old.progress;
    localStorage.clear(); expect(importSlot(JSON.stringify(old))).toMatchObject({ ok: true }); expect(bestStars()).toEqual({});
    expect(importSlot(only)).toEqual({ ok: true, id: null, progress: { stars: 3, techs: 0 } });
    while (listSlots().length < MAX_SLOTS) saveSlot({ asNew: true });
    localStorage.removeItem('traffic-architect-stars'); expect(importSlot(full)).toMatchObject({ ok: false, reason: 'full', progress: { stars: 3 } }); expect(worldProgress().stars).toBe(3);
  });
});
