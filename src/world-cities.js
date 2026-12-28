// world-cities.js — as 14 cidades do modo Mundo: onde ficam no estado, quais vizinhas
// abrem depois delas e a missão de cada uma. Só dados (config.js monta os cenários).

/**
 * @typedef {{ id: string, name: string, lon: number, lat: number, cx?: number, cy?: number, pin?: [number, number], big?: boolean, need: string[],
 *   tag: string, desc: string, brief: string, par: number, size?: string, goal: Partial<import('./config.js').Scenario['goal']>,
 *   inventory: import('./config.js').Inventory, events?: boolean, script?: { at: number, event: string, duration?: number }[] }} WorldCity
 */
/** @param {number} road @param {number} bridge @param {number} [avenue] @param {number} [bus] @param {number} [motorway] */
const kit = (road, bridge, avenue = 4, bus = 1, motorway = 1) => ({ road, avenue, bridge, roundabout: 2, light: 2, bus, motorway, depot: 0 });

/** `need`: basta uma delas conquistada. `cx`/`cy`: centro do recorte do mapa. `pin`: lugar no mapinha do menu, afastado das vizinhas para caber o dedo. @type {WorldCity[]} */
export const WORLD = [
  { id: 'w_blumenau', name: 'Blumenau', pin: [77, 36], lon: -49.12, lat: -27.08, big: true, need: [], tag: '🍺 Vale', par: 200,
    desc: 'O começo de tudo, no vale do Itajaí-Açu.', brief: 'O rio corta a cidade ao meio. Ligue fábrica, mercado e casas, e deixe a cidade crescer: a verba chega toda semana.',
    goal: { sales: 30, pop: 60 }, inventory: kit(45, 3) },
  { id: 'w_itajai', name: 'Itajaí', pin: [88, 27], lon: -48.84, lat: -26.7, cx: -49.05, cy: -26.75, big: true, need: ['w_blumenau'], tag: '🚢 Porto', par: 340,
    desc: 'Cidade portuária: aqui o que conta é carga entregue.', brief: 'O porto não para. Dê caminho livre para os caminhões entre as fábricas e as lojas.',
    goal: { goods: 70 }, inventory: kit(45, 3, 6) },
  { id: 'w_riosul', name: 'Rio do Sul', pin: [67.5, 45], lon: -49.66, lat: -27.38, need: ['w_blumenau'], tag: '🌧️ Enchente', par: 320,
    desc: 'A chuva sobe o rio e alaga as ruas da margem.', brief: 'Vem chuva forte, mais de uma vez. As ruas na beira do rio alagam: tenha um caminho alternativo longe da água.',
    goal: { sales: 65, pop: 100 }, inventory: kit(50, 3), script: [{ at: 90, event: 'chuva', duration: 45 }, { at: 200, event: 'chuva', duration: 50 }, { at: 310, event: 'chuva', duration: 50 }] },
  { id: 'w_joinville', name: 'Joinville', pin: [82, 12], lon: -48.98, lat: -26.32, cx: -49.15, cy: -26.5, big: true, need: ['w_itajai'], tag: '🏭 Indústria', par: 400,
    desc: 'A maior cidade do estado: muita fábrica e muita gente.', brief: 'Cidade de indústria forte. Cresça a população e entregue muita carga ao mesmo tempo.',
    goal: { goods: 90, pop: 200 }, inventory: kit(50, 3, 8, 2) },
  { id: 'w_floripa', name: 'Florianópolis', lon: -48.26, lat: -27.6, cx: -48.62, cy: -27.6, big: true, need: ['w_itajai', 'w_tubarao'], tag: '🏝️ Ilha', par: 390,
    desc: 'Metade na ilha, metade no continente.', brief: 'A cidade nasce na ilha e cresce nos dois lados. Cada travessia custa pontes: capriche nas poucas que tiver.',
    goal: { sales: 90, pop: 150 }, inventory: kit(50, 6, 6, 2) },
  { id: 'w_mafra', name: 'Mafra', lon: -49.85, lat: -26.4, cy: -26.6, need: ['w_joinville', 'w_riosul'], tag: '💥 Batidas', par: 360,
    desc: 'Entroncamento de estradas, com batidas no caminho.', brief: 'Muita estrada, muita batida. Toque no trecho fechado para liberar e construa mais de uma rota.',
    goal: { goods: 75, sales: 95 }, inventory: kit(50, 3), script: [{ at: 120, event: 'acidente', duration: 40 }, { at: 220, event: 'acidente', duration: 40 }, { at: 320, event: 'acidente', duration: 45 }] },
  { id: 'w_lages', name: 'Lages', lon: -50.3, lat: -27.86, big: true, need: ['w_riosul', 'w_joaquim'], tag: '✊ Greves', par: 390,
    desc: 'Na serra, com greves parando as fábricas.', brief: 'As fábricas daqui param de tempos em tempos. Ligue várias delas às mesmas lojas para não faltar mercadoria.',
    goal: { sales: 115, pop: 210 }, inventory: kit(50, 3), script: [{ at: 130, event: 'greve', duration: 35 }, { at: 250, event: 'greve', duration: 40 }, { at: 360, event: 'greve', duration: 40 }] },
  { id: 'w_tubarao', name: 'Tubarão', lon: -49.02, lat: -28.28, cx: -49.12, cy: -28.25, need: ['w_floripa', 'w_criciuma', 'w_riosul'], tag: '🌉 Pontes', par: 370,
    desc: 'As pontes daqui racham no pior momento.', brief: 'Uma ponte vai ser interditada mais de uma vez. Guarde uma de reserva para o conserto.',
    goal: { sales: 105, pop: 160 }, inventory: kit(50, 5), script: [{ at: 140, event: 'ponte', duration: 45 }, { at: 280, event: 'ponte', duration: 50 }] },
  { id: 'w_criciuma', name: 'Criciúma', lon: -49.4, lat: -28.7, cx: -49.45, cy: -28.62, big: true, need: ['w_tubarao', 'w_joaquim'], tag: '⛏️ Carga pesada', par: 470,
    desc: 'Terra do carvão e da cerâmica: carga que não acaba.', brief: 'Carga pesada o dia inteiro. Avenidas e a carreta fazem diferença aqui.',
    goal: { goods: 130 }, inventory: kit(50, 3, 8) },
  { id: 'w_joaquim', name: 'São Joaquim', lon: -49.92, lat: -28.2, cx: -50.0, cy: -28.1, need: ['w_lages', 'w_tubarao'], tag: '❄️ Pouco asfalto', par: 400,
    desc: 'Alto da serra: pouco asfalto para muito chão.', brief: 'Subir asfalto até aqui é caro. Comece com pouco e faça cada estrada servir a mais de um prédio.',
    goal: { sales: 120, pop: 200 }, inventory: kit(32, 2, 2) },
  { id: 'w_cacador', name: 'Caçador', lon: -50.9, lat: -26.75, cx: -50.75, cy: -26.85, need: ['w_mafra', 'w_lages'], tag: '🌲 Madeira', par: 440,
    desc: 'Madeira e papel: população e carga juntas.', brief: 'Três metas de uma vez: carga, venda e gente. Equilibre a cidade.',
    goal: { goods: 115, sales: 140, pop: 280 }, inventory: kit(50, 3, 6, 2) },
  { id: 'w_joacaba', name: 'Joaçaba', lon: -51.7, lat: -27.12, cx: -51.5, cy: -27.05, need: ['w_cacador', 'w_lages'], tag: '⏱️ Contra o relógio', par: 450,
    desc: 'Prazo curto, com o Rio do Peixe no meio.', brief: 'O prazo é apertado e o rio divide a cidade. Decida cedo onde vão as pontes.',
    goal: { sales: 160, pop: 300, timeLimit: 840 }, inventory: kit(55, 4, 6, 2) },
  { id: 'w_chapeco', name: 'Chapecó', lon: -52.3, lat: -27.04, cx: -52.35, cy: -26.9, big: true, need: ['w_joacaba'], tag: '🏙️ Metrópole', par: 560, size: 'large',
    desc: 'A capital do Oeste, num mapa grande.', brief: 'Mapa grande e cidade grande. Use avenidas nos troncos e a via expressa nos trajetos longos.',
    goal: { sales: 230, pop: 520, timeLimit: 1320 }, inventory: kit(60, 4, 8, 3, 2) },
  { id: 'w_miguel', name: 'São Miguel do Oeste', lon: -53.45, lat: -26.75, cx: -53.0, cy: -26.8, need: ['w_chapeco'], tag: '👑 Última fronteira', par: 640, size: 'large',
    desc: 'A última cidade: tudo pode acontecer e nenhuma loja pode parar.', brief: 'Chegou ao extremo oeste! Os acontecimentos estão ligados e, se uma loja colapsar, a cidade se perde.',
    goal: { sales: 290, pop: 680, timeLimit: 1500, collapse: true, demand: 0.85 }, inventory: kit(60, 4, 8, 3, 2), events: true },
];
export const WORLD_BY_ID = Object.fromEntries(WORLD.map((c) => [c.id, c]));

/** As missões no formato dos cenários. @type {import('./config.js').Scenario[]} */
export const WORLD_SCENARIOS = WORLD.map((c) => ({
  id: c.id, hidden: true, name: c.name, desc: c.desc, brief: c.brief, map: `sc:${c.id}`, size: c.size || 'medium', par: c.par,
  goal: { goods: 0, sales: 0, pop: 0, maxCongestion: 100, minBusShare: 0, ...c.goal }, inventory: c.inventory,
  startLike: 'career', grow: true, weekly: true, events: Boolean(c.events), script: c.script,
  factories: [], supermarkets: [], malls: [], homes: [], paths: [],
}));
