// zoning.js — o plano da cidade: áreas pintadas pelo jogador para residências (R),
// indústria (I) e comércio (C). Prédio novo procura primeiro a área do seu tipo e
// nunca nasce na área de outro.
import { game, random, emit } from './state.js';
import { cellKey, isInside, isWater } from './grid.js';

/** @typedef {'R' | 'I' | 'C'} ZoneKind */
export const ZONE_KINDS = /** @type {const} */ ([
  { id: 'R', name: 'Residencial', icon: '🏠', color: '#10b981' },
  { id: 'I', name: 'Industrial', icon: '🏭', color: '#f59e0b' },
  { id: 'C', name: 'Comercial', icon: '🛍️', color: '#38bdf8' },
]);
export const ZONE_COLOR = Object.fromEntries(ZONE_KINDS.map((z) => [z.id, z.color]));

/** Pinta (ou limpa, com null) um retângulo. Devolve quantas células mudaram. @param {{x:number,y:number}} a @param {{x:number,y:number}} b @param {ZoneKind | null} kind */
export function paintZone(a, b, kind) {
  let n = 0;
  for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) {
    const k = cellKey(x, y);
    if (kind ? !isInside(x, y) || isWater(x, y) || game.zones.get(k) === kind : !game.zones.has(k)) continue;
    if (kind) game.zones.set(k, kind); else game.zones.delete(k);
    n++;
  }
  if (n) { full.clear(); emit('zones'); }
  return n;
}

/** A célula está reservada para outro tipo? @param {number} x @param {number} y @param {ZoneKind} kind */
export function zonedForOther(x, y, kind) {
  if (!game.zones.size) return false;
  const z = game.zones.get(cellKey(x, y));
  return Boolean(z) && z !== kind;
}

/** Tipos que já avisaram falta de espaço (até o plano mudar). */
const full = new Set();
/** Sorteia, dentro da área do tipo, um lugar que serve. @param {ZoneKind} kind @param {(x: number, y: number) => boolean} fits @returns {{ x: number, y: number } | null} */
export function zonedSpot(kind, fits) {
  if (!game.zones.size) return null;
  const list = [];
  let any = false;
  for (const [k, z] of game.zones) {
    if (z !== kind) continue;
    any = true;
    const [x, y] = k.split(',').map(Number);
    if (fits(x, y)) list.push({ x, y });
  }
  if (list.length) return list[Math.floor(random() * list.length)];
  if (any && !full.has(kind)) {
    full.add(kind);
    emit('toast', `Sem espaço na área ${ZONE_KINDS.find((z) => z.id === kind)?.name.toLowerCase()}: pinte mais.`);
  }
  return null;
}
/** Esta célula está na área do tipo? @param {number} x @param {number} y @param {ZoneKind} kind */
export const inZone = (x, y, kind) => game.zones.get(cellKey(x, y)) === kind;
