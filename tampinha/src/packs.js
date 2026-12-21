// packs.js — pacotes de pistas: Fórmula 1, Brasil, Rally e Praia.
import { buildTrack, pointAt } from './track.js';
import { SCALES } from './packs-scale.js';
import { F1_SHAPES } from './f1-shapes.js';
// Fórmula 1: traçado real dos circuitos (f1-shapes.js); os outros pacotes
// são desenhados à mão numa grade de 0 a 100. `scale`
// aumenta o desenho até a pista não encostar nela mesma (calculado e
// conferido nos testes). Trechos, subidas, descidas e saltos usam a posição
// na volta de 0 a 1.

/**
 * @typedef {import('./tracks.js').TrackDef} TrackDef
 * @typedef {Partial<Omit<TrackDef, 'points' | 'id'>> & { id: string, name: string, desc: string, raw: [number, number][],
 *   level?: number, stonesAt?: number[], mudAt?: number[], crossing?: boolean, stretch?: [number, number] }} PackTrack
 */

/** Fórmula 1: traçado real (ver f1-shapes.js), nomes de brincadeira e a bandeira do país. @type {PackTrack[]} */
const F1 = [
  { id: 'bahrein', name: '🇧🇭 Sakhar', desc: 'Inspirada no circuito do Bahrein (Sakhir): retas longas no deserto.', raw: F1_SHAPES['bh-2002'], segments: [{ from: 0.42, to: 0.5, surface: 'areia' }] },
  { id: 'jeddah', name: '🇸🇦 Jidá Cornicha', desc: 'Inspirada em Jeddah (Arábia Saudita): rápida e estreita, à beira-mar.', raw: F1_SHAPES['sa-2021'], stretch: [2.4, 1] },
  { id: 'melbourne', name: '🇦🇺 Albert Parquinho', desc: 'Inspirada em Albert Park (Austrália): volta no parque, em torno do lago.', raw: F1_SHAPES['au-1953'] },
  { id: 'suzuka', name: '🇯🇵 Suzuqui', desc: 'Inspirada em Suzuka (Japão): o "8" famoso, com o viaduto (aqui a pista se cruza).', raw: F1_SHAPES['jp-1962'], crossing: true },
  { id: 'xangai', name: '🇨🇳 Xangaí', desc: 'Inspirada em Xangai (China): o caracol da curva 1 e uma reta enorme.', raw: F1_SHAPES['cn-2004'] },
  { id: 'miami', name: '🇺🇸 Miame', desc: 'Inspirada em Miami (EUA): em volta do estádio.', raw: F1_SHAPES['us-2022'], stretch: [1, 1.8] },
  { id: 'imola', name: '🇮🇹 Ímola Ferrarina', desc: 'Inspirada em Ímola (Itália): sobe e desce entre as colinas.', raw: F1_SHAPES['it-1953'], slopes: [{ from: 0.45, to: 0.58, grade: 2.2 }, { from: 0.62, to: 0.72, grade: -1.6 }] },
  { id: 'monaco', name: '🇲🇨 Monte Carlito', desc: 'Inspirada em Mônaco: ruas estreitas, o grampo e o túnel.', raw: F1_SHAPES['mc-1929'], width: 3.2, slopes: [{ from: 0.05, to: 0.18, grade: 2 }, { from: 0.4, to: 0.5, grade: -1.5 }] },
  { id: 'montreal', name: '🇨🇦 Gil Villanova', desc: 'Inspirada em Montreal (Canadá): a ilha e o "Muro dos Campeões".', raw: F1_SHAPES['ca-1978'], stretch: [1.8, 1] },
  { id: 'barcelona', name: '🇪🇸 Barcelonita', desc: 'Inspirada em Barcelona-Catalunha (Espanha): curvas de todos os tipos.', raw: F1_SHAPES['es-1991'] },
  { id: 'austria', name: '🇦🇹 Ring do Touro', desc: 'Inspirada no Red Bull Ring (Áustria): curta, com subida forte.', raw: F1_SHAPES['at-1969'], slopes: [{ from: 0.05, to: 0.3, grade: 2.4 }, { from: 0.55, to: 0.75, grade: -1.6 }] },
  { id: 'silverstone', name: '🇬🇧 Pedraprata', desc: 'Inspirada em Silverstone (Reino Unido): curvas rápidas como Maggotts e Becketts.', raw: F1_SHAPES['gb-1948'] },
  { id: 'hungaro', name: '🇭🇺 Hungaroanel', desc: 'Inspirada no Hungaroring (Hungria): travada, quase sem reta.', raw: F1_SHAPES['hu-1986'] },
  { id: 'spa', name: '🇧🇪 Espá-Francochamps', desc: 'Inspirada em Spa-Francorchamps (Bélgica): a Eau Rouge sobe forte.', raw: F1_SHAPES['be-1925'], slopes: [{ from: 0.06, to: 0.14, grade: 3.2 }, { from: 0.55, to: 0.7, grade: -2 }] },
  { id: 'zandvoort', name: '🇳🇱 Areiavoort', desc: 'Inspirada em Zandvoort (Holanda): dunas de areia e curvas inclinadas.', raw: F1_SHAPES['nl-1948'], segments: [{ from: 0.5, to: 0.56, surface: 'areia' }] },
  { id: 'monza', name: '🇮🇹 Monzinha', desc: 'Inspirada em Monza (Itália): o templo da velocidade, retas enormes.', raw: F1_SHAPES['it-1922'] },
  { id: 'baku', name: '🇦🇿 Bakuri', desc: 'Inspirada em Baku (Azerbaijão): o trecho do castelo é estreitinho!', raw: F1_SHAPES['az-2016'] },
  { id: 'singapura', name: '🇸🇬 Marina Baía', desc: 'Inspirada em Marina Bay (Singapura): corrida de rua, muitas curvas de 90°.', raw: F1_SHAPES['sg-2008'] },
  { id: 'cota', name: '🇺🇸 Circuito das Amigas', desc: 'Inspirada no Circuito das Américas (Austin, EUA): subida forte até a curva 1.', raw: F1_SHAPES['us-2012'], slopes: [{ from: 0, to: 0.06, grade: 3 }] },
  { id: 'mexico', name: '🇲🇽 Hermanos Rodriguinhos', desc: 'Inspirada no Hermanos Rodríguez (México): passa por dentro do estádio.', raw: F1_SHAPES['mx-1962'] },
  { id: 'interlagos', name: '🇧🇷 Interrios', desc: 'Inspirada em Interlagos (Brasil): o S do Senna desce e a subida dos boxes vai até a chegada.', raw: F1_SHAPES['br-1940'], slopes: [{ from: 0.02, to: 0.12, grade: -1.6 }, { from: 0.85, to: 0.99, grade: 2.2 }] },
  { id: 'lasvegas', name: '🇺🇸 Las Vegras', desc: 'Inspirada em Las Vegas (EUA): reta gigante na avenida dos cassinos.', raw: F1_SHAPES['us-2023'] },
  { id: 'catar', name: '🇶🇦 Lusalzinho', desc: 'Inspirada em Lusail (Catar): curvas rápidas e longas no deserto.', raw: F1_SHAPES['qa-2004'], segments: [{ from: 0.3, to: 0.36, surface: 'areia' }, { from: 0.7, to: 0.76, surface: 'areia' }] },
  { id: 'abudhabi', name: '🇦🇪 Yas Marinha', desc: 'Inspirada em Yas Marina (Abu Dhabi): passa por baixo do hotel.', raw: F1_SHAPES['ae-2009'] },
];

/** @type {PackTrack[]} */
const BRASIL = [
  { id: 'interlagos-br', name: '🇧🇷 Interrios (SP)', desc: 'Inspirada em Interlagos: S do Senna em descida, Junção e a subida até a reta.', raw: F1[20].raw, slopes: F1[20].slopes },
  { id: 'goiania', name: '🇧🇷 Goianão (GO)', desc: 'Retão e curvas de média velocidade.', raw: [[10, 70], [75, 72], [90, 60], [80, 45], [60, 48], [50, 35], [70, 25], [60, 10], [30, 12], [15, 30], [22, 48]] },
  { id: 'cascavel', name: '🇧🇷 Cascavelha (PR)', desc: 'Oval achatado, rapidíssimo.', raw: [[15, 60], [50, 66], [85, 60], [92, 45], [85, 32], [50, 28], [15, 32], [8, 45]] },
  { id: 'velocitta', name: '🇧🇷 Velocittá (SP)', desc: 'Sobe e desce no meio do mato.', raw: [[15, 80], [55, 85], [75, 72], [65, 58], [85, 45], [80, 25], [60, 15], [45, 28], [30, 18], [12, 30], [25, 50], [10, 62]], slopes: [{ from: 0.15, to: 0.3, grade: 2.4 }, { from: 0.5, to: 0.62, grade: -1.8 }] },
  { id: 'santacruz', name: '🇧🇷 Santa Cruz do Sol (RS)', desc: 'Travado e técnico.', raw: [[15, 70], [60, 75], [75, 60], [60, 48], [80, 35], [65, 18], [42, 25], [30, 12], [12, 25], [25, 45], [10, 55]] },
  { id: 'curitiba', name: '🇧🇷 Curitibinha (PR)', desc: 'Retas boas e a curva do S.', raw: [[10, 65], [80, 68], [92, 50], [78, 35], [55, 40], [45, 25], [25, 20], [10, 35], [22, 50]] },
  { id: 'taruma', name: '🇧🇷 Tarumãzinho (RS)', desc: 'Antigo, rápido, com descida forte.', raw: [[15, 70], [70, 78], [90, 60], [82, 35], [60, 22], [35, 25], [15, 40]], slopes: [{ from: 0.35, to: 0.5, grade: -1.8 }, { from: 0.7, to: 0.85, grade: 1.8 }] },
  { id: 'rua-bairro', name: 'Rua do Bairro (o clássico)', desc: 'Calçada, terra e grama: como na infância.', raw: [[10, 70], [45, 78], [70, 70], [90, 55], [80, 35], [60, 30], [50, 15], [25, 15], [12, 35]], surface: 'asfalto', segments: [{ from: 0.3, to: 0.48, surface: 'barro' }, { from: 0.62, to: 0.78, surface: 'grama' }], stones: [] },
];

/** Rally: do mais fácil ao mais difícil (`level` de 1 a 10; ordem conferida simulando um jogador médio). @type {PackTrack[]} */
const RALLY = [
  { id: 'r-portugal', level: 1, name: 'Rally de Portugal', desc: 'Estrada de terra batida, larga e tranquila.', surface: 'barro', width: 5.2, raw: [[10, 70], [40, 80], [70, 72], [90, 50], [75, 28], [50, 20], [25, 25], [12, 45]] },
  { id: 'r-finlandia', level: 2, name: 'Rally da Finlândia', desc: 'Lombadas e saltos em estrada rápida de cascalho.', surface: 'cascalho', width: 4.8, raw: [[10, 70], [40, 80], [72, 75], [90, 55], [80, 30], [55, 18], [30, 22], [12, 42]], jumps: [{ at: 0.12 }, { at: 0.42 }, { at: 0.72 }], slopes: [{ from: 0.06, to: 0.11, grade: 1.8 }, { from: 0.36, to: 0.41, grade: 1.8 }] },
  { id: 'r-suecia', level: 3, name: 'Rally da Suécia', desc: 'Neve: escorrega muito, a força tem que ser pouca.', surface: 'neve', width: 4.8, raw: [[10, 75], [45, 85], [78, 75], [90, 50], [72, 32], [82, 15], [55, 10], [32, 22], [15, 40]] },
  { id: 'r-montecarlo', level: 4, name: 'Rally de Monte Carlo', desc: 'Asfalto com trechos de neve e subida de serra.', surface: 'asfalto', width: 4.4, raw: [[10, 80], [40, 88], [68, 78], [90, 60], [75, 45], [88, 25], [65, 10], [40, 18], [25, 35], [8, 55]], segments: [{ from: 0.3, to: 0.45, surface: 'neve' }, { from: 0.7, to: 0.8, surface: 'neve' }], slopes: [{ from: 0.1, to: 0.3, grade: 2.2 }, { from: 0.45, to: 0.6, grade: -1.6 }] },
  { id: 'r-sardenha', level: 5, name: 'Rally da Sardenha', desc: 'Cascalho e trechos de areia.', surface: 'cascalho', width: 5, raw: [[10, 75], [50, 85], [80, 75], [90, 50], [70, 35], [80, 15], [50, 10], [30, 25], [12, 40]], segments: [{ from: 0.35, to: 0.5, surface: 'areia' }] },
  { id: 'r-sertoes', level: 6, name: 'Rally dos Sertões (Brasil)', desc: 'Areia, cascalho e saltos no sertão.', surface: 'cascalho', width: 4.6, raw: [[10, 75], [45, 88], [80, 78], [92, 55], [75, 40], [88, 18], [60, 8], [38, 22], [22, 40], [8, 58]], segments: [{ from: 0.2, to: 0.35, surface: 'areia' }, { from: 0.55, to: 0.68, surface: 'areia' }], jumps: [{ at: 0.45 }, { at: 0.8 }], stonesAt: [0.1, 0.72] },
  { id: 'r-quenia', level: 7, name: 'Safari Rally (Quênia)', desc: 'Barro, lama e areia na savana.', surface: 'barro', width: 4.6, raw: [[10, 70], [40, 82], [75, 78], [90, 55], [78, 35], [85, 15], [58, 8], [35, 18], [18, 35]], segments: [{ from: 0.25, to: 0.38, surface: 'areia' }, { from: 0.6, to: 0.7, surface: 'lama' }], mudAt: [0.15, 0.85] },
  { id: 'r-acropole', level: 8, name: 'Rally Acrópole (Grécia)', desc: 'Pedras soltas e subida pelas montanhas.', surface: 'cascalho', width: 4.8, raw: [[10, 80], [45, 85], [75, 75], [88, 52], [70, 40], [85, 20], [60, 10], [35, 20], [20, 40], [8, 58]], slopes: [{ from: 0.25, to: 0.45, grade: 2 }, { from: 0.55, to: 0.7, grade: -1.6 }], stonesAt: [0.15, 0.38, 0.62, 0.82] },
  { id: 'r-montanha', level: 9, name: 'Subida da Montanha', desc: 'Quase tudo subida, com curvas fechadas e descida perigosa.', surface: 'asfalto', width: 4, raw: [[10, 85], [40, 90], [55, 75], [35, 65], [55, 52], [80, 55], [90, 38], [70, 28], [82, 12], [55, 8], [30, 15], [15, 35], [8, 60]], slopes: [{ from: 0.02, to: 0.55, grade: 1.6 }, { from: 0.62, to: 0.95, grade: -1.4 }], segments: [{ from: 0.45, to: 0.55, surface: 'cascalho' }] },
  { id: 'r-dakar', level: 10, name: 'Rally Dakar (deserto)', desc: 'Dunas: subidas e descidas na areia, saltos e pedras. O mais difícil!', surface: 'areia', width: 4.4, raw: [[10, 75], [40, 88], [72, 82], [92, 60], [80, 38], [92, 18], [62, 8], [40, 20], [22, 38], [8, 55]], slopes: [{ from: 0.1, to: 0.2, grade: 2.4 }, { from: 0.2, to: 0.28, grade: -2 }, { from: 0.5, to: 0.6, grade: 2.4 }, { from: 0.6, to: 0.66, grade: -2 }], jumps: [{ at: 0.3 }, { at: 0.68 }], segments: [{ from: 0.4, to: 0.48, surface: 'cascalho' }], stonesAt: [0.43, 0.88] },
];

/** @type {PackTrack[]} */
const PRAIA = [
  { id: 'p-areia', name: 'Areia da Praia', desc: 'Pista riscada na areia: atola e desvia.', surface: 'areia', width: 5.2, raw: [[10, 65], [45, 75], [80, 68], [92, 45], [70, 28], [40, 25], [15, 38]] },
  { id: 'p-molhada', name: 'Beira-mar', desc: 'Areia fofa e areia molhada (que escorrega mais).', surface: 'areia', width: 5, raw: [[10, 70], [40, 80], [75, 75], [90, 52], [72, 35], [80, 15], [50, 12], [25, 25], [12, 45]], segments: [{ from: 0.15, to: 0.4, surface: 'barro' }, { from: 0.6, to: 0.75, surface: 'barro' }] },
  { id: 'p-dunas', name: 'Dunas', desc: 'Sobe e desce dunas, com salto no topo.', surface: 'areia', width: 5, raw: [[10, 70], [45, 82], [80, 72], [90, 48], [65, 32], [80, 12], [45, 10], [25, 28], [12, 48]], slopes: [{ from: 0.1, to: 0.22, grade: 2.2 }, { from: 0.24, to: 0.34, grade: -1.8 }, { from: 0.55, to: 0.65, grade: 2.2 }], jumps: [{ at: 0.23 }, { at: 0.66 }] },
];

export const GROUPS = [
  { id: 'classicas', name: 'Clássicas', emoji: '🏁', list: /** @type {PackTrack[]} */ ([]) },
  { id: 'praia', name: 'Praia', emoji: '🏖️', list: PRAIA },
  { id: 'brasil', name: 'Brasil', emoji: '🇧🇷', list: BRASIL },
  { id: 'rally', name: 'Rally', emoji: '🚙', list: RALLY },
  { id: 'f1', name: 'Fórmula 1', emoji: '🏎️', list: F1 },
];

const FLAG = /^\p{Regional_Indicator}{2}/u;

/**
 * Transforma o desenho (grade 0–100) numa pista do jogo, no tamanho certo.
 * @param {PackTrack} pt @param {string} group @param {number} [scale]
 * @returns {TrackDef}
 */
export function packDef(pt, group, scale = SCALES[pt.id] || 60) {
  const k = scale / 100;
  /** @type {TrackDef} */
  const def = {
    // a bandeira no começo do nome vira o ícone da pista
    id: pt.id, name: pt.name.replace(FLAG, '').trim(), desc: pt.desc, emoji: (pt.name.match(FLAG) || [])[0] || GROUPS.find((g) => g.id === group)?.emoji || '🏁', group,
    surface: pt.surface || 'asfalto', width: pt.width || (group === 'f1' ? 3.4 : 4.6), laps: pt.laps || 1,
    // stretch: abre um pouco as pistas muito finas (os trechos paralelos não se encostam)
    points: pt.raw.map(([x, y]) => /** @type {[number, number]} */ ([x * k * (pt.stretch ? pt.stretch[0] : 1), y * k * (pt.stretch ? pt.stretch[1] : 1)])),
    segments: pt.segments || [], slopes: pt.slopes || [], jumps: pt.jumps || [], stones: [], patches: [],
  };
  if (pt.stonesAt || pt.mudAt) {
    const T = buildTrack(def);
    (pt.stonesAt || []).forEach((f, i) => {
      const p = pointAt(T, f * T.length), off = (i % 2 ? 0.25 : -0.25) * def.width;
      /** @type {any[]} */ (def.stones).push({ x: p.x - Math.sin(p.a) * off, y: p.y + Math.cos(p.a) * off, r: 0.55 });
    });
    (pt.mudAt || []).forEach((f) => {
      const p = pointAt(T, f * T.length);
      /** @type {any[]} */ (def.patches).push({ x: p.x, y: p.y, r: 2.2, surface: 'lama' });
    });
  }
  return def;
}
