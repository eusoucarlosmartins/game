// offers.js — ajudas, anúncios e a versão completa. No site tudo está aberto e as ajudas
// saem de graça; no aplicativo (native.store) há cadeado e anúncio. Sem regras de tela aqui.
import { game, emit } from './state.js';
import { native } from './native.js';
import { isDaily } from './daily.js';
import { isWorld } from './world.js';
import { phaseIndex } from './campaign.js';

export const PRICE = 'R$ 14,90';
/** Ajudas por partida e o que cada uma entrega. */
export const MAX_HELP = 2;
export const HELP = { road: 8, bridge: 1 };
/** Dias perdidos que dá para recuperar por mês. */
export const MAX_RESCUE = 5;
/** Tempo mínimo entre anúncios de tela cheia, em ms. */
export const AD_GAP = 5 * 60 * 1000;
const FREE = ['campaign', 'daily'], OWNED = 'traffic-architect-full', RESCUED = 'traffic-architect-rescued';

/** @param {string} key @param {any} fallback */
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; } catch { return fallback; } };
/** @param {string} key @param {any} v */
const write = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch { return false; } };

let bought = false; // vale até fechar, mesmo se o aparelho não conseguir guardar
/** Tem a versão completa: comprou, ou está no site. */
export const full = () => !native.store || bought || read(OWNED, false) === true;
/** @param {boolean} on */
export const setFull = (on) => { bought = on; return write(OWNED, on); };

/** Modo do menu a que uma cidade pertence. @param {{ mode: string, scenarioId?: string }} g */
export const modeOf = (g) => {
  const id = g.scenarioId || '';
  return g.mode !== 'scenarios' ? g.mode : isWorld(id) ? 'world' : isDaily(id) ? 'daily' : phaseIndex(id) >= 0 ? 'campaign' : 'scenarios';
};
/** @param {string} mode */
export const locked = (mode) => !full() && !FREE.includes(mode);

// ---------- anúncios ----------
/** O relógio começa ao abrir o jogo: ninguém vê anúncio nos primeiros minutos. */
let last = Date.now();
export const adShown = (now = Date.now()) => { last = now; };
/** Hora de um anúncio entre fases? */
export function breakDue(now = Date.now()) {
  if (now < last) last = now; // relógio do aparelho foi atrasado
  return !full() && now - last >= AD_GAP;
}

// ---------- ajuda na fase ----------
export const helpsLeft = () => (game.mode === 'scenarios' && game.scenarioId && !game.over ? MAX_HELP - game.helps : 0);
/** @param {'road' | 'bridge'} kind */
export function giveHelp(kind) {
  if (helpsLeft() <= 0 || !HELP[kind]) return false;
  game.helps++;
  game.inventory[kind] += HELP[kind];
  emit('inventory');
  return true;
}

// ---------- recuperar um dia ----------
const list = () => { const l = read(RESCUED, []); return /** @type {string[]} */ (Array.isArray(l) ? l.filter((d) => typeof d === 'string') : []); };
/** Dia do desafio, sem o nível. @param {string} id */
const dayOf = (id) => id.slice(0, 10);
/** @param {string} id */
export const rescued = (id) => list().includes(dayOf(id));
/** Recuperações que restam no mês do desafio. @param {string} id */
export const rescuesLeft = (id) => MAX_RESCUE - list().filter((d) => d.slice(0, 8) === id.slice(0, 8)).length;
/** Abre um dia perdido para jogar. Repetir o mesmo dia não gasta outra vez. @param {string} id */
export function rescue(id) {
  if (!isDaily(id)) return false;
  if (rescued(id)) return true;
  return rescuesLeft(id) > 0 && write(RESCUED, [...list(), dayOf(id)].slice(-60));
}
