// state.js — o estado da partida (um único objeto) e um barramento de eventos
// para a simulação avisar som, partículas e interface sem depender deles.
import { START_INVENTORY } from './config.js';

/**
 * @typedef {import('./config.js').Inventory} Inventory
 * @typedef {{ x: number, y: number }} Cell
 * @typedef {{ a: Cell, b: Cell, isBridge: boolean, isAvenue: boolean, oneWay: 0 | 1 | -1, heat: number, paid?: 'road' | 'bridge' | null, blocked?: 'acidente' | 'ponte' | null, flow?: number, flooded?: boolean }} Edge
 * @typedef {{ x: number, y: number, type: 'none' | 'roundabout' | 'light', phase: 'NS' | 'EW', timer: number }} RoadNode
 * @typedef {{ id: string, a: Cell, b: Cell, heat: number, via?: { x: number, y: number }[] }} Motorway
 * @typedef {{ id: string, x: number, y: number, lineIds: string[] }} BusStop
 * @typedef {{ id: string, color: string, stopA: BusStop, stopB: BusStop }} BusLine
 * @typedef {{ id: string, x: number, y: number, tier: number, xp: number, anim: number, cars: any[], bornAt: number }} Home
 * @typedef {{ id: string, x: number, y: number, entrance: Cell, deep: boolean, workers: number, crew: number[], goods: number, maxGoods: number, progress: number, anim: number, truck: any, bornAt: number, raw: number, lvl: number, use: number }} Factory
 * @typedef {{ id: string, x: number, y: number, entrance: Cell, deep: boolean, goods: number, maxGoods: number, progress: number, anim: number, truck: any, truck2?: any, bornAt: number, lvl: number, use: number }} Farm
 * @typedef {{ id: string, x: number, y: number, entrance: Cell, deep: boolean, anim: number, trucks: any[], bornAt: number, lvl: number, use: number }} Depot
 * @typedef {{ id: string, type: 'supermarket' | 'mall', x: number, y: number, entrance: Cell, deep: boolean, goods: number, maxGoods: number, queue: number, maxQueue: number, shopperTimer: number, alert: number, anim: number, bornAt: number, lvl: number, use: number }} Shop
 */

export function newGame() {
  return {
    mode: /** @type {'career'|'creative'|'scenarios'} */ ('career'),
    map: 'valley',
    size: 'medium',
    cols: 34,
    rows: 22,
    seed: 1, // código do mapa sorteado
    scenarioId: '',
    running: false,
    over: false,
    speed: 1,
    time: 0, // segundos de simulação desde o início
    /** @type {boolean[][]} */
    water: [],
    outside: /** @type {boolean[][] | null} terra fora da divisa: aparece, mas não dá para construir */ (null),
    /** @type {Map<string, Edge>} */
    edges: new Map(),
    /** @type {Map<string, Set<string>>} índice célula → arestas que tocam nela */
    adj: new Map(),
    /** @type {Map<string, RoadNode>} */
    nodes: new Map(),
    /** @type {Motorway[]} */
    motorways: [],
    graphVersion: 0,
    /** @type {BusStop[]} */
    busStops: [],
    /** @type {BusLine[]} */
    busLines: [],
    /** @type {Home[]} */
    homes: [],
    /** @type {Factory[]} */
    factories: [],
    /** @type {Shop[]} */
    shops: [],
    /** @type {Farm[]} matéria-prima para as fábricas */
    farms: [],
    /** @type {Depot[]} transportadoras construídas pelo jogador */
    depots: [],
    /** @type {Map<string, import('./zoning.js').ZoneKind>} plano da cidade: célula → área */
    zones: new Map(),
    chain: /** @type {0 | 1 | 2} matéria-prima: não existe, acelera a fábrica, ou é obrigatória */ (0),
    planned: 0, // prédios que nasceram na área certa
    rawMoved: 0, // matéria-prima entregue às fábricas
    depotGoods: 0, // cargas levadas pelas transportadoras
    orders: false, // há pedidos nesta partida?
    order: /** @type {import('./orders.js').Order | null} */ (null),
    orderTimer: 150,
    ordersDone: 0,
    rush: false, // há hora do rush?
    economy: false, // há dinheiro nesta partida?
    money: 300,
    ledger: { sales: 0, freight: 0, orders: 0, tax: 0, upkeep: 0 },
    report: /** @type {{ sales: number, freight: number, orders: number, tax: number, upkeep: number } | null} */ (null),
    /** @type {Record<string, number>} */ bought: {},
    stage: 0, // etapa da fase longa
    /** @type {any[]} */
    cars: [],
    /** @type {any[]} */
    trucks: [],
    /** @type {any[]} */
    buses: [],
    /** @type {Inventory} */
    inventory: { ...START_INVENTORY },
    /** @type {string[]} tecnologias pesquisadas */
    tech: [],
    rp: 0, // pontos de pesquisa
    rpFrac: 0, // fração do bônus de pesquisa ainda sem virar ponto
    /** @type {string[]} marcos atingidos */
    milestones: [],
    /** @type {Record<string, number>} compras na loja de pesquisa */
    rpBuys: {},
    milestoneTimer: 0,
    /** @type {import('./events.js').ActiveEvent | null} */
    event: null,
    eventTimer: 200,
    eventCount: 0,
    goods: 0, // cargas entregues
    sales: 0, // vendas
    busTrips: 0,
    carTrips: 0, // viagens de moradores de carro que chegaram ao destino
    /** @type {number[]} momentos (time) das últimas viagens */
    trips: [],
    congestion: 0,
    week: 1,
    weekTimer: 0,
    spawnTimer: 32,
    spawnInterval: 32,
    nextId: 1,
    /** @type {import('./config.js').Scenario['goal'] | null} */
    goal: null,
    helps: 0, // ajudas usadas nesta partida
    arrived: 0, // chegadas que já vieram (fases prontas)
    arriveTimer: 5,
    goalHeld: 0, // segundos seguidos com a meta cumprida
    /** @type {string[] | null} ferramentas liberadas (campanha); null = todas */
    tools: null,
    campaign: false, // partida aberta pela campanha
    endgameDone: false, // a carreira já chegou a Megalópole
    scriptIdx: 0, // próximo acontecimento programado do cenário
  };
}

/** @typedef {ReturnType<typeof newGame>} Game */

/** O jogo em andamento (trocado inteiro ao iniciar ou carregar). */
export let game = newGame();
/** @param {Game} g */
export function setGame(g) { game = g; }

/** Todos os prédios com pátio e entrada. @returns {(Factory | Shop | Farm | Depot)[]} */
export const works = () => [...game.factories, ...game.shops, ...game.farms, ...game.depots];

export const infinite = () => game.mode === 'creative';

/** @param {string} prefix */
export function nextId(prefix) {
  return `${prefix}-${game.nextId++}`;
}

// ---------- eventos ----------
/** @type {Map<string, ((p: any) => void)[]>} */
const listeners = new Map();
/** @param {string} type @param {(p: any) => void} fn */
export function on(type, fn) {
  if (!listeners.has(type)) listeners.set(type, []);
  /** @type {((p: any) => void)[]} */ (listeners.get(type)).push(fn);
}
/** @param {string} type @param {any} [payload] */
export function emit(type, payload) {
  for (const fn of listeners.get(type) || []) fn(payload);
}

// ---------- aleatório (substituível nos testes) ----------
let rnd = Math.random;
/** @param {() => number} fn */
export function setRandom(fn) { rnd = fn; }
export const random = () => rnd();

/** Gerador determinístico para testes e terreno. @param {number} seed */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
