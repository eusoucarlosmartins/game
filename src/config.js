// config.js — números e tabelas do jogo (nada aqui muda durante a partida).

// Tamanho do mapa da partida atual. São `let`: quem importa enxerga a troca
// feita por setMapSize ao começar ou carregar uma partida.
export let COLS = 34;
export let ROWS = 22;

/** @param {number} cols @param {number} rows */
export function setMapSize(cols, rows) {
  COLS = cols;
  ROWS = rows;
}

export const MAP_SIZES = [
  { id: 'small', name: 'Pequeno', desc: '24 × 16 — partidas rápidas.', cols: 24, rows: 16 },
  { id: 'medium', name: 'Médio', desc: '34 × 22 — o tamanho clássico.', cols: 34, rows: 22 },
  { id: 'large', name: 'Grande', desc: '48 × 32 — metrópole, para jogar com calma.', cols: 48, rows: 32 },
];
export const SIZE_BY_ID = Object.fromEntries(MAP_SIZES.map((s) => [s.id, s]));

export const ZONE_PALETTE = {
  residential: { main: '#10b981', light: '#34d399', dark: '#047857', name: 'Residencial' },
  industrial: { main: '#f59e0b', light: '#fbbf24', dark: '#b45309', name: 'Industrial' },
  supermarket: { main: '#0284c7', light: '#38bdf8', dark: '#0369a1', name: 'Supermercado' },
  mall: { main: '#6366f1', light: '#818cf8', dark: '#4338ca', name: 'Shopping Center' },
};

/** @typedef {{ level: number, title: string, maxCars: number, pop: number, nextXp: number }} Tier */
/** @type {Tier[]} */
export const RESIDENTIAL_TIERS = [
  { level: 1, title: 'Casa Térrea', maxCars: 2, pop: 10, nextXp: 4 },
  { level: 2, title: 'Sobrado Duplo', maxCars: 3, pop: 22, nextXp: 10 },
  { level: 3, title: 'Edifício Residencial', maxCars: 4, pop: 42, nextXp: 20 },
  { level: 4, title: 'Torre Urbana', maxCars: 6, pop: 75, nextXp: Infinity },
];

export const BUS_LINE_COLORS = ['#10b981', '#f97316', '#8b5cf6', '#ec4899', '#06b6d4'];

export const WEEK_DURATION = 75; // segundos por semana
export const DAYS_PT = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB', 'DOM'];

/** Raio (células) em que um ponto de ônibus atende um prédio. */
export const BUS_REACH = 4.5;

/**
 * @typedef {'road'|'avenue'|'bridge'|'roundabout'|'light'|'bus'|'motorway'} StockKey
 * @typedef {StockKey | 'erase' | 'pan'} ToolId
 * @typedef {{ id: ToolId, name: string, key: string, stock?: StockKey, hint: string, touchHint?: string }} ToolDef
 */
/** @type {ToolDef[]} */
export const TOOLS = [
  { id: 'road', name: 'Estrada', key: '1', stock: 'road', hint: 'Arraste para construir estradas ligando Residências, Fábricas e Comércios' },
  { id: 'avenue', name: 'Avenida', key: '2', stock: 'avenue', hint: 'Arraste sobre uma estrada para virar Avenida (mais rápida) • toque de novo muda o sentido' },
  { id: 'bridge', name: 'Ponte', key: '3', stock: 'bridge', hint: 'Arraste sobre o rio para construir uma ponte' },
  { id: 'roundabout', name: 'Rotatória', key: '4', stock: 'roundabout', hint: 'Toque num cruzamento para instalar uma rotatória' },
  { id: 'light', name: 'Semáforo', key: '5', stock: 'light', hint: 'Toque num cruzamento para instalar semáforo (toque de novo alterna a fase)' },
  { id: 'bus', name: 'Ônibus', key: '6', stock: 'bus', hint: 'Toque no Ponto A (bairro) e depois no Ponto B (fábrica/comércio) — ambos sobre estrada' },
  { id: 'motorway', name: 'Expressa', key: '7', stock: 'motorway', hint: 'Toque no início e no fim da Via Expressa elevada' },
  { id: 'erase', name: 'Demolir', key: '8', hint: 'Toque ou arraste sobre vias e melhorias para demolir e recuperar o material' },
  { id: 'pan', name: 'Mover', key: '9', hint: 'Arraste para mover o mapa • pinça com dois dedos para zoom' },
];
export const TOOL_BY_ID = Object.fromEntries(TOOLS.map((t) => [t.id, t]));

/** @typedef {Record<StockKey, number>} Inventory */
/** @type {Inventory} */
export const START_INVENTORY = { road: 40, avenue: 6, bridge: 2, roundabout: 1, light: 2, bus: 2, motorway: 1 };

export const STOCK_LABEL = {
  road: 'Asfaltos', avenue: 'Avenidas', bridge: 'Ponte', roundabout: 'Rotatória',
  light: 'Semáforos', bus: 'Linha de Ônibus', motorway: 'Via Expressa',
};

/** Pacotes do fim de semana: sempre asfalto + um extra. */
export const UPGRADE_POOL = [
  { road: 24, extra: 'avenue', qty: 5 },
  { road: 20, extra: 'bus', qty: 1 },
  { road: 22, extra: 'bridge', qty: 1 },
  { road: 20, extra: 'roundabout', qty: 1 },
  { road: 18, extra: 'light', qty: 2 },
  { road: 16, extra: 'motorway', qty: 1 },
];

export const MAPS = [
  { id: 'valley', name: 'Vale Industrial', desc: 'Rio central separa o polo fabril dos bairros comerciais.' },
  { id: 'bay', name: 'Baía Comercial', desc: 'Três penínsulas ligadas por pontes estratégicas.' },
  { id: 'integrated', name: 'Metrópole Integrada', desc: 'Canal diagonal com espaço para corredores de carga.' },
  { id: 'random', name: 'Sorteado', desc: 'Rios e lagos novos a cada código. Compartilhe o código do mapa!' },
];

export const MODES = [
  { id: 'career', name: 'Carreira', desc: 'Ritmo calmo, verba toda semana. Não deixe o comércio colapsar!' },
  { id: 'creative', name: 'Criativo', desc: 'Estoque infinito (∞) para projetar sem pressa nem derrota.' },
  { id: 'scenarios', name: 'Cenários', desc: 'Puzzles logísticos com metas específicas.' },
];

/**
 * @typedef {{ x: number, y: number }} Cell
 * @typedef {{
 *   id: string, name: string, desc: string, map: string, par: number,
 *   goal: { goods: number, sales: number, pop: number, maxCongestion: number, minBusShare: number },
 *   inventory: Inventory,
 *   factories: [number, number][], supermarkets: [number, number][], malls: [number, number][],
 *   homes: [number, number, number?][], paths: [number, number][][],
 *   factoryStock?: number, mallQueue?: number,
 * }} Scenario
 */
/** @type {Scenario[]} */
export const SCENARIOS = [
  {
    id: 'supply_chain', name: '1. Cadeia de Suprimentos', desc: 'Abasteça o Shopping. Meta: 18 cargas e 35 vendas.', map: 'valley', par: 270,
    goal: { goods: 18, sales: 35, pop: 0, maxCongestion: 40, minBusShare: 0 },
    inventory: { road: 28, avenue: 6, bridge: 2, roundabout: 2, light: 2, bus: 2, motorway: 0 },
    factories: [[24, 10]], supermarkets: [], malls: [[7, 10]],
    homes: [[22, 6], [25, 15], [6, 6], [8, 15]],
    paths: [[[22, 6], [24, 11]], [[25, 15], [24, 11]], [[6, 6], [7, 11]], [[8, 15], [7, 11]]],
    factoryStock: 2, mallQueue: 4,
  },
  {
    id: 'vertical_city', name: '2. Verticalização Urbana', desc: 'Evolua os bairros. Meta: população 160+ com trânsito abaixo de 30%.', map: 'integrated', par: 360,
    goal: { goods: 12, sales: 30, pop: 160, maxCongestion: 30, minBusShare: 0 },
    inventory: { road: 26, avenue: 8, bridge: 0, roundabout: 2, light: 3, bus: 2, motorway: 1 },
    factories: [[26, 6]], supermarkets: [[7, 7]], malls: [[17, 15]],
    homes: [[6, 12, 3], [9, 14, 3], [24, 12, 3], [27, 14, 3]],
    paths: [[[6, 12], [7, 8]], [[24, 12], [26, 7]]],
  },
  {
    id: 'transit_corridor', name: '3. Expresso Operário', desc: 'Use ônibus. Meta: 45 vendas e 15% das viagens dos moradores de ônibus.', map: 'bay', par: 270,
    goal: { goods: 15, sales: 45, pop: 0, maxCongestion: 38, minBusShare: 15 },
    inventory: { road: 30, avenue: 6, bridge: 2, roundabout: 1, light: 2, bus: 4, motorway: 0 },
    factories: [[17, 6]], supermarkets: [], malls: [[28, 13]],
    homes: [[4, 7], [5, 10], [4, 14], [5, 17]],
    paths: [[[5, 10], [11, 10], [17, 7]], [[17, 7], [22, 12], [28, 14]]],
  },
  {
    id: 'island', name: '4. Ilha do Meio', desc: 'Os bairros ficam numa ilha entre dois rios. Meta: 20 cargas e 40 vendas.', map: 'bay', par: 330,
    goal: { goods: 20, sales: 40, pop: 0, maxCongestion: 45, minBusShare: 0 },
    inventory: { road: 40, avenue: 4, bridge: 3, roundabout: 1, light: 2, bus: 2, motorway: 1 },
    factories: [[28, 8]], supermarkets: [], malls: [[5, 13]],
    homes: [[15, 6], [18, 9], [15, 13], [18, 16]],
    paths: [],
  },
  {
    id: 'rush_hour', name: '5. Hora do Rush', desc: 'Muitos bairros, uma rua só não dá conta. Meta: 60 vendas com trânsito abaixo de 25%.', map: 'valley', par: 300,
    goal: { goods: 20, sales: 60, pop: 0, maxCongestion: 25, minBusShare: 0 },
    inventory: { road: 46, avenue: 10, bridge: 2, roundabout: 3, light: 4, bus: 2, motorway: 1 },
    factories: [[27, 6]], supermarkets: [[7, 15]], malls: [[27, 15]],
    homes: [[4, 5, 4], [8, 6, 4], [11, 9, 4], [4, 10, 4], [9, 11, 4], [24, 10, 4]],
    paths: [],
  },
];
export const SCENARIO_BY_ID = Object.fromEntries(SCENARIOS.map((s) => [s.id, s]));

// Veículos: velocidade em células por segundo; aceleração/frenagem em células/s².
export const VEHICLE = {
  car: { maxSpeed: 2.35, accel: 6, decel: 11, turn: 14, headway: 0.6 },
  truck: { maxSpeed: 1.75, accel: 3.8, decel: 8.5, turn: 10, headway: 0.72 },
  bus: { maxSpeed: 2.15, accel: 7, decel: 7, turn: 12, headway: 0.66 },
};
export const TRUCK_LOAD = 4;
