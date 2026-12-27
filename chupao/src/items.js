// items.js — tudo o que se compra. Preços de jogo; tamanhos inspirados nos reais
// (toco ~5 m³, truck ~12 m³, carreta ~30 m³; chupão medido pela polegada do tubo).

/** Ferramenta da sua mão. rate: m³/s segurando o dedo. wet: funciona dentro d'água. */
export const TOOLS = [
  { name: 'Mãos', emoji: '🤲', price: 0, rate: 0.12, radius: 4.2, wet: false },
  { name: 'Pá', emoji: '🥄', price: 20, rate: 0.3, radius: 4.8, wet: false },
  { name: 'Pá de concha', emoji: '⛏️', price: 260, rate: 0.7, radius: 5.4, wet: false },
  { name: 'Mangote de 2"', emoji: '🪠', price: 2200, rate: 1.8, radius: 6.7, wet: true },
  { name: 'Mangote de 4"', emoji: '🪠', price: 24000, rate: 5, radius: 7.9, wet: true },
  { name: 'Mangote de 8"', emoji: '🌪️', price: 260000, rate: 14, radius: 10.4, wet: true },
  { name: 'Tromba gigante', emoji: '🐘', price: 1300000, rate: 40, radius: 14.2, wet: true },
];
/** Peneira: quanto lava por segundo e por quanto a areia sai. */
export const SIEVES = [
  { name: 'Sem peneira', emoji: '—', price: 0, rate: 0, value: 45, desc: 'areia suja, vai para aterro' },
  { name: 'Peneira de mão', emoji: '🕸️', price: 180, rate: 0.6, value: 70, desc: 'tira pedra e raiz' },
  { name: 'Peneira vibratória', emoji: '📳', price: 6000, rate: 4, value: 85, desc: 'areia média para reboco' },
  { name: 'Lavador de areia', emoji: '💦', price: 60000, rate: 15, value: 100, desc: 'areia lavada para concreto' },
  { name: 'Classificadora', emoji: '🌀', price: 380000, rate: 45, value: 120, desc: 'separa fina, média e grossa' },
  { name: 'Usina de areia', emoji: '🏭', price: 1500000, rate: 160, value: 140, desc: 'areia seca e ensacada' },
];
/** cap: quanto guarda; cart: quanto você vende por toque. */
export const YARDS = [
  { name: 'Canto do terreno', price: 0, cap: 8, cart: 0.5 }, { name: 'Pátio de terra', price: 120, cap: 40, cart: 0.8 },
  { name: 'Pátio com baias', price: 3000, cap: 250, cart: 1.5 }, { name: 'Pátio drenado', price: 40000, cap: 1200, cart: 3 },
  { name: 'Silos', price: 280000, cap: 5000, cart: 7 }, { name: 'Porto de areia', price: 1100000, cap: 20000, cart: 15 },
];
/** Segundos entre um carrinho e outro (o tamanho dele cresce com o pátio: `cart`, em m³). */
export const CART_WAIT = 0.7;

/** @typedef {{ id: string, name: string, emoji: string, price: number, grow: number, max: number, rate: number, kind: 'dry' | 'wet', radius: number, licence?: boolean, only?: string, desc: string }} Machine
 * only: máquina de um lugar só */
/** @type {Machine[]} */
export const MACHINES = [
  { id: 'ajudante', name: 'Ajudante', emoji: '👷', price: 110, grow: 1.4, max: 8, rate: 0.16, kind: 'dry', radius: 4.2, desc: 'cava sozinho com a pá' },
  { id: 'retro', name: 'Retroescavadeira', emoji: '🚜', price: 3800, grow: 1.4, max: 5, rate: 1, kind: 'dry', radius: 5.4, desc: 'tira o monte seco' },
  { id: 'escavadeira', name: 'Escavadeira', emoji: '🏗️', price: 32000, grow: 1.4, max: 5, rate: 2.6, kind: 'dry', radius: 7.9, desc: 'braço longo, balde grande' },
  { id: 'chupao6', name: 'Chupão de 6"', emoji: '🚤', price: 7000, grow: 1.45, max: 5, rate: 2, kind: 'wet', radius: 6.7, licence: true, desc: 'balsa com bomba: suga areia com água' },
  { id: 'chupao12', name: 'Chupão de 12"', emoji: '⛴️', price: 90000, grow: 1.4, max: 5, rate: 7, kind: 'wet', radius: 9.2, licence: true, desc: 'draga de sucção e recalque' },
  { id: 'chupaorei', name: 'Chupão Rei de 24"', emoji: '👑', price: 700000, grow: 1.5, max: 3, rate: 24, kind: 'wet', radius: 12.9, licence: true, desc: 'engole a lagoa' },
  // no deserto não tem água para bombear: o serviço pesado é destas
  { id: 'carregadeira', name: 'Pá carregadeira', emoji: '🚜', price: 7000, grow: 1.45, max: 5, rate: 2, kind: 'dry', radius: 6.7, licence: true, only: 'deserto', desc: 'concha larga na frente' },
  { id: 'dragline', name: 'Dragline', emoji: '🏗️', price: 90000, grow: 1.4, max: 5, rate: 7, kind: 'dry', radius: 9.2, licence: true, only: 'deserto', desc: 'guindaste que arrasta um balde enorme' },
  { id: 'roda', name: 'Roda de caçambas', emoji: '🎡', price: 700000, grow: 1.5, max: 3, rate: 24, kind: 'dry', radius: 12.9, licence: true, only: 'deserto', desc: 'a maior máquina que anda no mundo' },
];
/** @typedef {{ id: string, name: string, emoji: string, price: number, grow: number, max: number, cap: number, trip: number, desc: string }} Truck */
/** @type {Truck[]} trip: segundos de ida e volta */
export const TRUCKS = [
  { id: 'kombi', name: 'Kombi', emoji: '🚐', price: 220, grow: 1.4, max: 5, cap: 1, trip: 8, desc: 'leva 1 m³ no aperto' },
  { id: 'toco', name: 'Caminhão toco', emoji: '🚚', price: 2800, grow: 1.4, max: 5, cap: 5, trip: 10, desc: 'caçamba de 5 m³' },
  { id: 'truck', name: 'Caminhão truck', emoji: '🚛', price: 18000, grow: 1.4, max: 5, cap: 12, trip: 11, desc: 'caçamba de 12 m³' },
  { id: 'carreta', name: 'Carreta', emoji: '🚛', price: 85000, grow: 1.4, max: 6, cap: 30, trip: 12, desc: 'leva 30 m³' },
  { id: 'trem', name: 'Trem de areia', emoji: '🚂', price: 600000, grow: 1.5, max: 5, cap: 350, trip: 16, desc: 'vagões com 350 m³' },
];
/** Melhorias em níveis. */
export const PERKS = [
  { id: 'licenca', name: 'Licença ambiental', emoji: '📜', price: 1800, grow: 1, max: 1, desc: 'libera cavar abaixo do nível da água e usar chupão' },
  { id: 'cafe', name: 'Café forte', emoji: '☕', price: 300, grow: 3.2, max: 5, desc: 'sua ferramenta e os ajudantes +25%' },
  { id: 'motor', name: 'Motor a diesel', emoji: '🔧', price: 14000, grow: 2.6, max: 5, desc: 'máquinas e chupões +15%' },
  { id: 'estrada', name: 'Estrada melhor', emoji: '🛣️', price: 1200, grow: 3.2, max: 5, desc: 'caminhões 15% mais rápidos' },
  { id: 'freguesia', name: 'Freguesia', emoji: '🤝', price: 700, grow: 3.4, max: 6, desc: 'areia vale 6% a mais' },
  { id: 'mudas', name: 'Replantio da margem', emoji: '🌳', price: 900, grow: 2.1, max: 8, desc: 'planta mudas em volta; obra séria paga 3% a mais' },
];
/** As máquinas que servem num lugar: onde não há água, saem os chupões. @param {string} place */
export const machinesFor = (place) => MACHINES.filter((m) => (m.only ? m.only === place : place !== 'deserto' || m.kind === 'dry'));
