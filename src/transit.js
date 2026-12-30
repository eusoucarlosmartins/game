// transit.js — linhas de ônibus: dois pontos sobre estrada, ligados ida e volta.
import { BUS_LINE_COLORS } from './config.js';
import { game, emit, nextId } from './state.js';
import { isInside, isWater } from './grid.js';
import { hasRoadAt, hasStock, useStock } from './roads.js';
import { findPath } from './pathfind.js';
import { createBus } from './vehicles.js';

/** @typedef {import('./state.js').BusStop} BusStop */

/** Ponto que está esperando o segundo toque. @type {BusStop | null} */
export let pendingStop = null;
export function cancelPendingStop() {
  if (pendingStop && !pendingStop.lineIds.length) game.busStops = game.busStops.filter((s) => s !== pendingStop);
  pendingStop = null;
}

/** @type {WeakMap<object, { v: number, runs: number[][][] }>} */ const routes = new WeakMap();
/** Caminho da linha pelas ruas, em trechos (a via expressa fica de fora). Vazio se a rua foi cortada. @param {import('./state.js').BusLine} line @returns {number[][][]} */
export function lineRuns(line) {
  const had = routes.get(line);
  if (had && had.v === game.graphVersion) return had.runs;
  /** @type {number[][][]} */ const runs = [];
  /** @type {{ x: number, y: number } | null} */ let last = null;
  for (const c of findPath(line.stopA, line.stopB) || []) {
    if (!last || Math.abs(c.x - last.x) > 1 || Math.abs(c.y - last.y) > 1) runs.push([]);
    runs[runs.length - 1].push([c.x + 0.5, c.y + 0.5]); last = c;
  }
  routes.set(line, { v: game.graphVersion, runs });
  return runs;
}

/** Linha pronta (cidades de missão), sem cobrar estoque. @param {{x:number,y:number}} a @param {{x:number,y:number}} b */
export function addBusLine(a, b) {
  const stop = (/** @type {{x:number,y:number}} */ p) => {
    let s = game.busStops.find((q) => q.x === p.x && q.y === p.y);
    if (!s) game.busStops.push((s = { id: nextId('PT'), x: p.x, y: p.y, lineIds: [] }));
    return s;
  };
  const sa = stop(a), sb = stop(b);
  const path = findPath(sa, sb);
  if (!path) return null;
  const line = { id: `L${game.busLines.length + 1}`, color: BUS_LINE_COLORS[game.busLines.length % BUS_LINE_COLORS.length], stopA: sa, stopB: sb };
  game.busLines.push(line);
  sa.lineIds.push(line.id);
  sb.lineIds.push(line.id);
  game.buses.push(createBus(line, path));
  return line;
}

/** Toque com a ferramenta Ônibus. @param {number} x @param {number} y */
export function busClick(x, y) {
  if (!isInside(x, y) || isWater(x, y) || !hasRoadAt(x, y)) {
    emit('toast', 'O ponto de ônibus precisa ficar sobre uma estrada em terra firme.');
    return false;
  }
  if (!pendingStop && !hasStock('bus')) {
    emit('toast', 'Sem linhas de ônibus no estoque!');
    emit('sound', 'alert');
    return false;
  }
  let stop = game.busStops.find((s) => s.x === x && s.y === y);
  if (!stop) {
    stop = { id: nextId('PT'), x, y, lineIds: [] };
    game.busStops.push(stop);
    emit('fx', { x, y, color: '#10b981', n: 8 });
    emit('sound', 'click');
  }
  if (!pendingStop) {
    pendingStop = stop;
    emit('toast', 'Ponto A marcado! Agora toque no Ponto B, perto de uma fábrica ou comércio.');
    return true;
  }
  if (pendingStop === stop) {
    cancelPendingStop();
    emit('toast', 'Ponto cancelado.');
    return false;
  }
  const a = pendingStop;
  if (!findPath(a, stop) || !findPath(stop, a)) {
    emit('toast', 'Os dois pontos precisam estar ligados por estrada, na ida e na volta!');
    emit('sound', 'alert');
    return false;
  }
  if (!useStock('bus')) {
    cancelPendingStop();
    return false;
  }
  const line = { id: `L${game.busLines.length + 1}`, color: BUS_LINE_COLORS[game.busLines.length % BUS_LINE_COLORS.length], stopA: a, stopB: stop };
  game.busLines.push(line);
  a.lineIds.push(line.id);
  stop.lineIds.push(line.id);
  game.buses.push(createBus(line, /** @type {any} */ (findPath(a, stop))));
  pendingStop = null;
  emit('sound', 'motorway');
  emit('toast', `Linha de ônibus ${line.id} em operação!`);
  return true;
}
