// config.js — números e tabelas do jogo (nada aqui muda durante a partida).
import { LONG_SCENARIOS } from './long-phases.js';
import { BRASIL_SCENARIOS, BRASIL_ACTS } from './brasil.js';
import { WORLD_SCENARIOS } from './world-cities.js';


// Tamanho do mapa da partida atual. São `let`: quem importa enxerga a troca
// feita por setMapSize ao começar ou carregar uma partida.
export let COLS = 34;
export let ROWS = 22;

/** @param {number} cols @param {number} rows */
export function setMapSize(cols, rows) {
  COLS = cols;
  ROWS = rows;
}

/** `old` é a grade de antes dos pátios de duas fileiras: ainda vale nas fases prontas e nos jogos salvos naquela época. @type {{ id: string, name: string, desc: string, cols: number, rows: number, old?: [number, number] }[]} */
export const MAP_SIZES = [
  { id: 'small', name: 'Pequeno', desc: '30 × 20 — partidas rápidas.', cols: 30, rows: 20, old: [24, 16] },
  { id: 'medium', name: 'Médio', desc: '42 × 28 — o tamanho clássico.', cols: 42, rows: 28, old: [34, 22] },
  { id: 'large', name: 'Grande', desc: '56 × 38 — metrópole, para jogar com calma.', cols: 56, rows: 38, old: [48, 32] },
  { id: 'huge', name: 'Gigante', desc: '64 × 44 — o maior de todos.', cols: 64, rows: 44 },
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
 * @typedef {'road'|'avenue'|'bridge'|'roundabout'|'light'|'bus'|'motorway'|'depot'} StockKey
 * @typedef {StockKey | 'zone' | 'erase' | 'pan'} ToolId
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
  { id: 'motorway', name: 'Expressa', key: '7', stock: 'motorway', hint: 'Toque no início e no fim. Depois, arraste as bolinhas para fazer curvas' },
  { id: 'depot', name: 'Frota', key: 'f', stock: 'depot', hint: 'Toque numa área verde para abrir uma transportadora: 2 caminhões que levam mercadoria às lojas e matéria-prima às fábricas' },
  { id: 'zone', name: 'Zonear', key: 'g', hint: 'Escolha a área e arraste no mapa: os prédios novos nascem no lugar que você planejou' },
  { id: 'erase', name: 'Demolir', key: '8', hint: 'Toque ou arraste sobre vias e melhorias para demolir e recuperar o material' },
  { id: 'pan', name: 'Mover', key: '9', hint: 'Arraste para mover o mapa • pinça com dois dedos para zoom' },
];
export const TOOL_BY_ID = Object.fromEntries(TOOLS.map((t) => [t.id, t]));

/** @typedef {Record<StockKey, number>} Inventory */
/** @type {Inventory} */
export const START_INVENTORY = { road: 40, avenue: 6, bridge: 2, roundabout: 1, light: 2, bus: 2, motorway: 1, depot: 1 };

/** Nome no plural certo: "1 ponte", "3 pontes". @param {number} n @param {keyof typeof STOCK_LABEL} k */
export const countLabel = (n, k) => `${n} ${{ road: ['asfalto', 'asfaltos'], avenue: ['avenida', 'avenidas'], bridge: ['ponte', 'pontes'], roundabout: ['rotatória', 'rotatórias'], light: ['semáforo', 'semáforos'], bus: ['linha de ônibus', 'linhas de ônibus'], motorway: ['via expressa', 'vias expressas'], depot: ['transportadora', 'transportadoras'] }[k][n === 1 ? 0 : 1]}`;
export const STOCK_LABEL = {
  road: 'Asfaltos', avenue: 'Avenidas', bridge: 'Ponte', roundabout: 'Rotatória',
  light: 'Semáforos', bus: 'Linha de Ônibus', motorway: 'Via Expressa', depot: 'Transportadora',
};

/** Pacotes do fim de semana: sempre asfalto + um extra. */
/** Parte do asfalto da verba semanal e das etapas que chega nas fases com meta: inteiro, sobravam centenas. */
export const TIGHT = 0.25;
export const UPGRADE_POOL = [
  { road: 24, extra: 'avenue', qty: 5 },
  { road: 20, extra: 'bus', qty: 1 },
  { road: 22, extra: 'bridge', qty: 1 },
  { road: 20, extra: 'roundabout', qty: 1 },
  { road: 18, extra: 'light', qty: 2 },
  { road: 16, extra: 'motorway', qty: 1 },
  { road: 14, extra: 'depot', qty: 1 }, // só onde há transportadora (setup.js)
];

export const MAPS = [
  { id: 'valley', name: 'Vale Industrial', desc: 'Rio central separa o polo fabril dos bairros comerciais.' },
  { id: 'bay', name: 'Baía Comercial', desc: 'Três penínsulas ligadas por pontes estratégicas.' },
  { id: 'integrated', name: 'Metrópole Integrada', desc: 'Canal diagonal com espaço para corredores de carga.' },
  { id: 'sc', name: 'Santa Catarina', desc: 'O estado em miniatura: serra, litoral, a ilha e 14 cidades. Tamanho Gigante.' },
  { id: 'random', name: 'Sorteado', desc: 'Rios e lagos novos a cada código. Compartilhe o código do mapa!' },
];

export const MODES = [
  { id: 'world', name: 'Mundo', desc: 'Conquiste Santa Catarina cidade por cidade e abra a árvore permanente.' },
  { id: 'campaign', name: 'Campanha', desc: '40 fases em 9 atos: da primeira rua à volta pelo Brasil, até São Paulo. O jeito de zerar!' },
  { id: 'daily', name: 'Desafio do dia', desc: 'Um mapa novo por dia, igual para todo mundo. Vença em dias seguidos e aumente a sequência!' },
  { id: 'career', name: 'Carreira', desc: 'Ritmo calmo, verba toda semana. Não deixe o comércio colapsar!' },
  { id: 'creative', name: 'Criativo', desc: 'Estoque infinito (∞) para projetar sem pressa nem derrota.' },
  { id: 'scenarios', name: 'Cenários', desc: 'Puzzles logísticos com metas específicas.' },
];

/**
 * @typedef {{ x: number, y: number }} Cell
 * @typedef {{
 *   id: string, name: string, desc: string, map: string, par: number,
 *   goal: { goods: number, sales: number, pop: number, maxCongestion: number, minBusShare: number,
 *     orders?: number, raw?: number, fleet?: number, planned?: number, hold?: number, survive?: number, timeLimit?: number, collapse?: boolean, demand?: number },
 *   kind?: 'build' | 'fix', brief?: string, size?: string, seed?: number, hidden?: boolean,
 *   tools?: string[], grow?: boolean, weekRoads?: number, events?: boolean, weekly?: boolean, startLike?: 'career',
 *   avenues?: [number, number, number, number, (0 | 1 | -1)?][], lights?: [number, number][], roundabouts?: [number, number][],
 *   busLines?: [number, number, number, number][], motorways?: [number, number, number, number][],
 *   script?: { at: number, event: string, duration?: number, edge?: [number, number, number, number] }[],
 *   chain?: 1 | 2, orders?: boolean, stages?: { name: string, text: string, goal: Partial<Scenario['goal']>, reward?: Partial<Inventory>, chain?: 1 | 2 }[],
 *   inventory: Partial<Inventory>,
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
    inventory: { road: 40, avenue: 8, bridge: 0, roundabout: 2, light: 3, bus: 2, motorway: 1 },
    factories: [[26, 6]], supermarkets: [[7, 7]], malls: [[17, 15]],
    homes: [[6, 12, 3], [9, 14, 3], [24, 12, 3], [27, 14, 3]],
    paths: [[[6, 12], [7, 8]], [[24, 12], [26, 7]]],
  },
  {
    id: 'transit_corridor', name: '3. Expresso Operário', desc: 'Use ônibus. Meta: 34 vendas e 15% das viagens dos moradores de ônibus.', map: 'bay', par: 270,
    goal: { goods: 15, sales: 34, pop: 0, maxCongestion: 38, minBusShare: 15 },
    inventory: { road: 30, avenue: 6, bridge: 2, roundabout: 1, light: 2, bus: 4, motorway: 0 },
    factories: [[17, 6]], supermarkets: [], malls: [[28, 13]],
    homes: [[4, 7], [5, 10], [4, 14], [5, 17]],
    paths: [[[5, 10], [11, 10], [17, 7]], [[17, 7], [22, 12], [28, 14]]],
  },
  {
    id: 'island', name: '4. Ilha do Meio', desc: 'Os bairros ficam numa ilha entre dois rios. Meta: 20 cargas e 36 vendas.', map: 'bay', par: 330,
    goal: { goods: 20, sales: 36, pop: 0, maxCongestion: 45, minBusShare: 0 },
    inventory: { road: 40, avenue: 4, bridge: 3, roundabout: 1, light: 2, bus: 2, motorway: 1 },
    factories: [[28, 8]], supermarkets: [], malls: [[5, 13]],
    homes: [[15, 6], [18, 9], [15, 13], [18, 16]],
    paths: [],
  },
  {
    id: 'rush_hour', name: '5. Hora do Rush', desc: 'Muitos bairros, uma rua só não dá conta. Meta: 50 vendas com trânsito abaixo de 25%.', map: 'valley', par: 300,
    goal: { goods: 20, sales: 50, pop: 0, maxCongestion: 25, minBusShare: 0 },
    inventory: { road: 60, avenue: 10, bridge: 2, roundabout: 3, light: 4, bus: 2, motorway: 1 },
    factories: [[27, 6]], supermarkets: [[7, 15]], malls: [[27, 15]],
    homes: [[4, 5, 4], [8, 6, 4], [11, 9, 4], [4, 10, 4], [9, 11, 4], [24, 10, 4]],
    paths: [],
  },
  {
    id: 'fix_detour', kind: 'fix', name: '🔧 Volta ao Lago', map: 'lake', par: 360,
    desc: 'Fábrica e mercado ligados só pela volta do lago. Meta: 32 vendas sem o mercado colapsar.',
    brief: 'O único caminho entre a fábrica e o mercado dá a volta no lago inteiro: o caminhão demora demais e as prateleiras esvaziam. Encurte o caminho.',
    goal: { goods: 0, sales: 32, pop: 0, maxCongestion: 100, minBusShare: 0, timeLimit: 600, collapse: true, demand: 1.35 },
    inventory: { road: 14, avenue: 4, bridge: 1, roundabout: 1, light: 0, bus: 0, motorway: 0 },
    factories: [[29, 11]], supermarkets: [[5, 11]], malls: [],
    homes: [[4, 5, 4], [8, 4, 4], [4, 17, 4], [8, 18, 4], [27, 5, 4], [30, 17, 4]],
    paths: [
      [[5, 12], [5, 15], [4, 16], [4, 17]], [[5, 12], [7, 12], [8, 13], [8, 18]], [[5, 12], [5, 7], [4, 6], [4, 5]], [[5, 7], [8, 4]],
      [[29, 12], [29, 16], [30, 17]], [[29, 12], [29, 7], [27, 5]],
      // a volta: de cima, contornando o lago pela borda
      [[8, 4], [8, 2], [31, 2], [31, 7], [29, 7]],
    ],
  },
  {
    id: 'fix_oneway', kind: 'fix', name: '🔧 Mão Errada', map: 'plain', par: 210,
    desc: 'A avenida principal ficou em mão única para o lado errado. Meta: 46 vendas sem o shopping colapsar.',
    brief: 'Pintaram as setas da avenida principal ao contrário: os caminhões da fábrica dão uma volta enorme até o shopping. Toque nas avenidas com a ferramenta Avenida para mudar o sentido.',
    goal: { goods: 0, sales: 46, pop: 0, maxCongestion: 100, minBusShare: 0, timeLimit: 600, collapse: true, demand: 1.5 },
    inventory: { road: 6, avenue: 0, bridge: 0, roundabout: 0, light: 0, bus: 0, motorway: 0 },
    factories: [[5, 10]], supermarkets: [], malls: [[29, 10]],
    homes: [[26, 15, 4], [30, 15, 4], [24, 7, 4], [9, 15, 4]],
    paths: [
      [[5, 11], [29, 11]],
      [[5, 11], [2, 11], [2, 2], [32, 2], [32, 11], [29, 11]],
      [[26, 15], [26, 11]], [[30, 15], [30, 12], [29, 11]], [[24, 7], [24, 11]], [[9, 15], [9, 11]],
    ],
    avenues: Array.from({ length: 24 }, (_, i) => /** @type {[number, number, number, number, -1]} */ ([5 + i, 11, 6 + i, 11, -1])),
  },
  {
    id: 'fix_isolated', kind: 'fix', name: '🔧 Bairro Esquecido', map: 'plain', par: 360,
    desc: 'Cinco casas no nordeste nunca foram ligadas à cidade. Meta: população 330 em 8 minutos.',
    brief: 'Um loteamento inteiro ficou sem rua. Com pouco asfalto, ligue as casas esquecidas à cidade para elas crescerem.',
    goal: { goods: 0, sales: 0, pop: 330, maxCongestion: 100, minBusShare: 0, timeLimit: 480 },
    inventory: { road: 30, avenue: 2, bridge: 0, roundabout: 0, light: 0, bus: 0, motorway: 0 },
    factories: [[6, 14]], supermarkets: [[14, 17]], malls: [],
    homes: [[4, 8, 4], [8, 8, 4], [11, 12, 4], [4, 18, 4], [24, 4], [27, 6], [30, 4], [25, 9], [29, 9]],
    paths: [[[6, 15], [14, 15], [14, 18]], [[4, 8], [4, 15], [6, 15]], [[8, 8], [8, 15]], [[11, 12], [11, 15]], [[4, 18], [4, 15]]],
  },
  {
    id: 'fix_bus', kind: 'fix', name: '🔧 Ônibus Vazios', map: 'plain', par: 240,
    desc: 'As linhas de ônibus param longe de tudo. Meta: 20% das viagens de ônibus por 20 s e 30 vendas.',
    brief: 'As duas linhas de ônibus ligam pontos onde não mora nem trabalha ninguém. Demolir um ponto devolve a linha ao estoque: refaça-as perto dos bairros e dos destinos.',
    goal: { goods: 0, sales: 30, pop: 0, maxCongestion: 100, minBusShare: 20, hold: 20, timeLimit: 600 },
    inventory: { road: 10, avenue: 0, bridge: 0, roundabout: 0, light: 0, bus: 0, motorway: 0 },
    factories: [[28, 5]], supermarkets: [], malls: [[28, 16]],
    homes: [[4, 6, 10], [6, 9, 10], [4, 12, 10], [6, 15, 10]],
    paths: [
      [[5, 4], [5, 17]], [[4, 6], [5, 6]], [[6, 9], [5, 9]], [[4, 12], [5, 12]], [[6, 15], [5, 15]],
      [[5, 11], [28, 11]], [[28, 6], [28, 11]], [[28, 11], [28, 17]],
    ],
    busLines: [[16, 11, 24, 11], [10, 11, 20, 11]],
  },
  {
    id: 'fix_bridge', kind: 'fix', name: '🔧 Ponte Única', map: 'valley', par: 300,
    desc: 'A cidade depende de uma ponte só, e ela vai rachar em 1:20. Meta: aguentar até 5:00 com 50 vendas.',
    brief: 'Os engenheiros avisaram: a única ponte da cidade vai ser interditada daqui a pouco. Garanta outra travessia antes que os dois lados fiquem isolados.',
    goal: { goods: 0, sales: 50, pop: 0, maxCongestion: 100, minBusShare: 0, survive: 300, collapse: true },
    inventory: { road: 16, avenue: 2, bridge: 1, roundabout: 0, light: 0, bus: 0, motorway: 0 },
    factories: [[27, 8], [23, 4]], supermarkets: [[9, 5]], malls: [[27, 15]],
    homes: [[4, 5, 10], [6, 11, 10], [4, 15, 10], [9, 17, 10], [30, 5, 4], [30, 12, 4]],
    paths: [
      [[9, 9], [27, 9]], [[9, 6], [9, 9]], [[4, 5], [4, 9], [9, 9]], [[6, 11], [6, 9]], [[4, 15], [4, 9]], [[9, 17], [9, 9]],
      [[27, 9], [27, 16]], [[30, 5], [30, 9], [27, 9]], [[30, 12], [30, 9]], [[23, 5], [23, 9]],
    ],
    script: [{ at: 80, event: 'ponte', duration: 900, edge: [15, 9, 16, 9] }],
  },
  // ---- fases longas (campanha, ato IV) ----
  ...LONG_SCENARIOS,
  ...BRASIL_SCENARIOS,
  // ---- fases só da campanha ----
  {
    id: 'c_first', hidden: true, name: 'Primeira Rua', map: 'plain', size: 'small', par: 150,
    desc: 'Ligue as casas à fábrica e ao mercado. Meta: 8 cargas e 12 vendas.',
    brief: 'Uma vila pequena precisa da primeira rua. Ligue as casas, a fábrica e o mercado.',
    goal: { goods: 8, sales: 12, pop: 0, maxCongestion: 100, minBusShare: 0 },
    inventory: { road: 30, avenue: 0, bridge: 0, roundabout: 0, light: 0, bus: 0, motorway: 0 },
    tools: ['road'],
    factories: [[14, 7]], supermarkets: [[7, 7]], malls: [],
    homes: [[7, 12], [10, 11], [14, 12]],
    paths: [],
  },
  {
    id: 'c_river', hidden: true, name: 'Do Outro Lado', map: 'valley', size: 'small', par: 240,
    desc: 'Um rio separa a fábrica do mercado. Meta: 12 cargas e 24 vendas.',
    brief: 'Agora há um rio no caminho. Arrastar uma estrada sobre a água constrói uma ponte: cada travessia custa 1 ponte.',
    goal: { goods: 12, sales: 24, pop: 0, maxCongestion: 100, minBusShare: 0 },
    inventory: { road: 34, avenue: 0, bridge: 2, roundabout: 0, light: 0, bus: 0, motorway: 0 },
    tools: ['road', 'bridge'],
    factories: [[19, 6]], supermarkets: [[4, 6]], malls: [],
    homes: [[4, 11], [8, 12], [17, 11], [20, 11]],
    paths: [],
  },
  {
    id: 'c_metro', hidden: true, name: 'Metrópole', map: 'random', seed: 31337, size: 'large', par: 540,
    desc: 'Mapa grande, a cidade cresce sozinha. Meta: população 450 e 120 vendas em 15 minutos.',
    brief: 'Bem-vindo ao mapa grande. A cidade vai crescer e pedir novas ligações o tempo todo; a verba chega toda semana. Planeje avenidas e uma via expressa para os trajetos longos.',
    goal: { goods: 0, sales: 120, pop: 450, maxCongestion: 100, minBusShare: 0, timeLimit: 900 },
    inventory: { road: 50, avenue: 6, bridge: 3, roundabout: 2, light: 2, bus: 2, motorway: 1 },
    startLike: 'career', grow: true, weekly: true, factories: [], supermarkets: [], malls: [], homes: [], paths: [],
  },
  {
    id: 'c_storm', hidden: true, name: 'Tempestade', map: 'random', seed: 2024, size: 'large', par: 480,
    desc: 'Chuva, acidentes e uma ponte rachada no mesmo dia. Meta: aguentar até 8:00 com 120 vendas.',
    brief: 'A previsão é de tempestade: chuva forte, batidas e uma ponte que pode ser interditada. Tenha caminhos alternativos e não deixe nenhuma loja colapsar.',
    goal: { goods: 0, sales: 120, pop: 0, maxCongestion: 100, minBusShare: 0, survive: 480, collapse: true, demand: 0.85 },
    inventory: { road: 50, avenue: 6, bridge: 5, roundabout: 2, light: 2, bus: 2, motorway: 1 },
    startLike: 'career', grow: true, weekly: true, factories: [], supermarkets: [], malls: [], homes: [], paths: [],
    script: [
      { at: 150, event: 'chuva', duration: 60 },
      { at: 240, event: 'acidente', duration: 45 },
      { at: 320, event: 'ponte', duration: 60 },
      { at: 420, event: 'chuva', duration: 50 },
    ],
  },
  {
    id: 'c_final', hidden: true, name: 'Capital', map: 'random', seed: 77777, size: 'large', par: 900,
    desc: 'O teste final: população 900 e 300 vendas em 25 minutos, com eventos e sem deixar loja colapsar.',
    brief: 'É a hora da capital. Tudo o que você aprendeu vale aqui: pontes, avenidas, rotatórias, ônibus, via expressa e reparos rápidos. Os eventos estão ligados e nenhuma loja pode colapsar.',
    goal: { goods: 0, sales: 300, pop: 900, maxCongestion: 100, minBusShare: 0, timeLimit: 1500, collapse: true, demand: 0.85 },
    inventory: { road: 60, avenue: 8, bridge: 4, roundabout: 3, light: 3, bus: 3, motorway: 2 },
    startLike: 'career', grow: true, weekly: true, events: true, factories: [], supermarkets: [], malls: [], homes: [], paths: [],
  },
];
export const SCENARIO_BY_ID = Object.fromEntries([...SCENARIOS, ...WORLD_SCENARIOS].map((s) => [s.id, s]));

// Veículos: velocidade em células por segundo; aceleração/frenagem em células/s².
export const VEHICLE = {
  car: { maxSpeed: 2.35, accel: 6, decel: 11, turn: 14, gap: 0.2 },
  truck: { maxSpeed: 1.75, accel: 3.8, decel: 8.5, turn: 10, gap: 0.1 },
  bus: { maxSpeed: 2.15, accel: 7, decel: 7, turn: 12, gap: 0.1 },
};
export const TRUCK_LOAD = 6;

// ---------- campanha: 9 atos, 40 fases ----------
/** @type {{ id: string, name: string, desc: string, phases: { id: string, tools?: string[] }[] }[]} */
export const CAMPAIGN = [
  {
    id: 'I', name: 'Ato I · Vila', desc: 'O básico: estradas, pontes e avenidas.',
    phases: [
      { id: 'c_first' },
      { id: 'c_river' },
      { id: 'supply_chain', tools: ['road', 'bridge', 'avenue'] },
      { id: 'fix_detour', tools: ['road', 'bridge', 'avenue', 'roundabout'] },
      { id: 'vertical_city', tools: ['road', 'bridge', 'avenue', 'roundabout', 'light'] },
    ],
  },
  {
    id: 'II', name: 'Ato II · Cidade', desc: 'Consertos, ônibus e rotas mais espertas.',
    phases: [
      { id: 'fix_oneway', tools: ['road', 'bridge', 'avenue', 'roundabout', 'light'] },
      { id: 'transit_corridor', tools: ['road', 'bridge', 'avenue', 'roundabout', 'light', 'bus'] },
      { id: 'fix_bus', tools: ['road', 'bridge', 'avenue', 'roundabout', 'light', 'bus'] },
      { id: 'island' },
      { id: 'fix_isolated' },
    ],
  },
  {
    id: 'III', name: 'Ato III · Metrópole', desc: 'Mapas grandes, emergências e o final.',
    phases: [
      { id: 'rush_hour' },
      { id: 'fix_bridge' },
      { id: 'c_metro' },
      { id: 'c_storm' },
      { id: 'c_final' },
    ],
  },
  {
    id: 'IV', name: 'Ato IV · Região', desc: 'Fases longas, em etapas: zoneamento, frota, fazendas e pedidos.',
    phases: LONG_SCENARIOS.map((s) => ({ id: s.id })),
  },
  ...BRASIL_ACTS,
];
/** Fases em ordem, com o ato de cada uma. */
export const CAMPAIGN_PHASES = CAMPAIGN.flatMap((act) => act.phases.map((p) => ({ ...p, act: act.id })));
