// packs.js — pacotes de pistas: Fórmula 1, Brasil, Rally e Praia.
import { buildTrack, pointAt } from './track.js';
import { SCALES } from './packs-scale.js';
// Os traçados são INSPIRADOS nos circuitos de verdade, desenhados à mão
// numa grade de 0 a 100 (formato aproximado, não é cópia exata). `scale`
// aumenta o desenho até a pista não encostar nela mesma (calculado e
// conferido nos testes). Trechos, subidas, descidas e saltos usam a posição
// na volta de 0 a 1.

/**
 * @typedef {import('./tracks.js').TrackDef} TrackDef
 * @typedef {Partial<Omit<TrackDef, 'points' | 'id'>> & { id: string, name: string, desc: string, raw: [number, number][],
 *   level?: number, stonesAt?: number[], mudAt?: number[] }} PackTrack
 */

/** @type {PackTrack[]} */
const F1 = [
  { id: 'bahrein', name: 'Bahrein (Sakhir)', desc: 'Retas longas no deserto, com areia nas bordas.', raw: [[20, 80], [70, 80], [82, 72], [76, 60], [60, 58], [55, 45], [70, 35], [85, 30], [88, 15], [70, 10], [45, 18], [30, 30], [25, 45], [12, 55], [10, 70]], segments: [{ from: 0.42, to: 0.5, surface: 'areia' }] },
  { id: 'jeddah', name: 'Arábia Saudita (Jeddah)', desc: 'Rápida e estreita, cheia de curvas à beira-mar.', raw: [[15, 90], [20, 60], [14, 45], [22, 30], [16, 15], [30, 8], [42, 20], [38, 35], [48, 48], [44, 62], [52, 75], [48, 88], [35, 95]] },
  { id: 'melbourne', name: 'Austrália (Albert Park)', desc: 'Volta no parque em torno do lago.', raw: [[20, 75], [55, 85], [80, 78], [90, 60], [80, 45], [88, 28], [70, 12], [48, 15], [40, 28], [25, 22], [10, 35], [12, 55]] },
  { id: 'suzuka', name: 'Japão (Suzuka)', desc: 'Os "S" famosos e a curva 130R (sem o cruzamento do 8).', raw: [[15, 60], [30, 72], [42, 62], [52, 72], [62, 60], [72, 70], [85, 62], [88, 45], [75, 35], [80, 20], [65, 10], [45, 15], [35, 28], [20, 30], [10, 42]] },
  { id: 'xangai', name: 'China (Xangai)', desc: 'O caracol da curva 1 e uma reta enorme.', raw: [[15, 85], [80, 85], [90, 75], [80, 62], [55, 60], [50, 45], [65, 35], [70, 20], [55, 10], [35, 12], [30, 25], [38, 35], [25, 45], [10, 55], [8, 72]] },
  { id: 'miami', name: 'Miami', desc: 'Em volta do estádio, com chicane apertada.', raw: [[10, 70], [60, 78], [85, 72], [92, 55], [80, 48], [85, 35], [70, 25], [50, 30], [40, 20], [20, 18], [12, 32], [22, 45], [8, 55]] },
  { id: 'imola', name: 'Emília-Romanha (Imola)', desc: 'Sobe e desce no meio das colinas.', raw: [[10, 60], [30, 75], [55, 80], [75, 70], [90, 52], [82, 35], [70, 30], [62, 15], [42, 12], [30, 25], [18, 22], [8, 38]], slopes: [{ from: 0.45, to: 0.58, grade: 2.2 }, { from: 0.62, to: 0.72, grade: -1.6 }] },
  { id: 'monaco', name: 'Mônaco', desc: 'Ruas estreitas, a curva do grampo e o túnel.', width: 3.4, raw: [[20, 80], [55, 84], [70, 76], [78, 62], [70, 52], [80, 42], [92, 38], [90, 26], [76, 22], [62, 30], [50, 24], [36, 30], [28, 42], [18, 50], [10, 64]], slopes: [{ from: 0.05, to: 0.18, grade: 2 }, { from: 0.4, to: 0.5, grade: -1.5 }] },
  { id: 'montreal', name: 'Canadá (Montreal)', desc: 'Ilha comprida com chicanes e o "Muro dos Campeões".', raw: [[10, 50], [25, 40], [45, 42], [65, 38], [85, 30], [95, 42], [85, 52], [65, 58], [45, 55], [25, 62], [12, 62]] },
  { id: 'barcelona', name: 'Espanha (Barcelona)', desc: 'Curvas de todos os tipos; boa para treinar.', raw: [[15, 80], [70, 82], [88, 70], [80, 55], [88, 40], [75, 25], [55, 30], [45, 15], [25, 12], [15, 25], [28, 40], [20, 55], [8, 65]] },
  { id: 'austria', name: 'Áustria (Red Bull Ring)', desc: 'Curta, com subida forte na curva 1.', raw: [[15, 75], [60, 70], [85, 50], [90, 25], [75, 18], [55, 30], [40, 45], [28, 40], [12, 50]], slopes: [{ from: 0.05, to: 0.3, grade: 2.4 }, { from: 0.55, to: 0.75, grade: -1.6 }] },
  { id: 'silverstone', name: 'Grã-Bretanha (Silverstone)', desc: 'Curvas rápidas, como Maggotts e Becketts.', raw: [[30, 85], [65, 80], [80, 68], [70, 55], [85, 45], [80, 30], [92, 18], [75, 8], [55, 18], [45, 10], [28, 18], [20, 35], [10, 50], [18, 68]] },
  { id: 'hungaro', name: 'Hungria (Hungaroring)', desc: 'Travada e cheia de curvas, quase sem reta.', raw: [[15, 70], [55, 75], [72, 65], [62, 52], [78, 42], [70, 28], [52, 32], [45, 18], [28, 15], [22, 30], [35, 42], [20, 50], [8, 58]] },
  { id: 'spa', name: 'Bélgica (Spa)', desc: 'A Eau Rouge sobe forte; floresta em volta.', raw: [[30, 90], [40, 75], [38, 60], [50, 45], [70, 30], [88, 15], [92, 30], [80, 48], [85, 65], [70, 78], [55, 72], [45, 88]], slopes: [{ from: 0.08, to: 0.22, grade: 3.2 }, { from: 0.55, to: 0.7, grade: -2 }] },
  { id: 'zandvoort', name: 'Holanda (Zandvoort)', desc: 'Dunas de areia e curvas inclinadas.', raw: [[15, 75], [60, 82], [80, 72], [72, 58], [85, 45], [78, 25], [60, 20], [45, 32], [30, 22], [15, 35], [25, 52], [10, 60]], segments: [{ from: 0.5, to: 0.56, surface: 'areia' }], slopes: [{ from: 0.2, to: 0.28, grade: -1.4 }] },
  { id: 'monza', name: 'Itália (Monza)', desc: 'O templo da velocidade: retas enormes.', raw: [[30, 90], [85, 88], [92, 75], [88, 50], [80, 25], [70, 10], [55, 12], [50, 28], [35, 38], [18, 45], [10, 62], [15, 80]] },
  { id: 'baku', name: 'Azerbaijão (Baku)', desc: 'O trecho do castelo é estreitinho!', raw: [[10, 85], [85, 85], [90, 70], [75, 60], [80, 45], [65, 38], [55, 25], [40, 22], [32, 35], [22, 32], [15, 50], [8, 68]] },
  { id: 'singapura', name: 'Singapura (Marina Bay)', desc: 'Corrida de rua à noite, muitas curvas de 90°.', raw: [[10, 80], [45, 82], [50, 70], [70, 70], [75, 55], [90, 50], [88, 30], [70, 28], [65, 15], [40, 12], [35, 28], [20, 30], [18, 50], [8, 58]] },
  { id: 'cota', name: 'Estados Unidos (Austin)', desc: 'Subida forte até a curva 1 e os "esses".', raw: [[10, 70], [8, 50], [22, 40], [35, 48], [48, 38], [60, 48], [72, 40], [90, 42], [92, 62], [75, 75], [55, 70], [35, 82], [18, 82]], slopes: [{ from: 0, to: 0.08, grade: 3 }] },
  { id: 'mexico', name: 'México (Hermanos Rodríguez)', desc: 'Passa por dentro do estádio.', raw: [[10, 75], [80, 78], [92, 65], [85, 50], [90, 35], [72, 30], [60, 15], [40, 18], [30, 32], [42, 42], [30, 55], [12, 58]] },
  { id: 'interlagos', name: 'Brasil (Interlagos)', desc: 'O S do Senna desce; a subida dos boxes até a chegada.', raw: [[15, 80], [15, 40], [25, 15], [45, 12], [50, 25], [40, 35], [50, 45], [70, 40], [88, 25], [92, 45], [80, 60], [65, 58], [60, 72], [80, 80], [70, 92], [40, 92]], slopes: [{ from: 0.02, to: 0.12, grade: -1.6 }, { from: 0.85, to: 0.99, grade: 2.2 }] },
  { id: 'lasvegas', name: 'Las Vegas', desc: 'Reta gigante na avenida dos cassinos.', raw: [[10, 70], [20, 50], [40, 48], [50, 35], [70, 30], [92, 15], [95, 40], [85, 60], [60, 72], [30, 78]] },
  { id: 'catar', name: 'Catar (Lusail)', desc: 'Curvas rápidas e longas no deserto.', raw: [[15, 80], [70, 82], [88, 65], [78, 50], [88, 35], [70, 18], [50, 25], [35, 12], [15, 20], [25, 38], [12, 55]], segments: [{ from: 0.3, to: 0.36, surface: 'areia' }, { from: 0.7, to: 0.76, surface: 'areia' }] },
  { id: 'abudhabi', name: 'Abu Dhabi (Yas Marina)', desc: 'Passa por baixo do hotel e termina à noite.', raw: [[10, 75], [40, 82], [70, 80], [90, 70], [85, 50], [70, 45], [80, 25], [60, 12], [40, 22], [25, 15], [12, 30], [25, 48], [10, 58]] },
];

/** @type {PackTrack[]} */
const BRASIL = [
  { id: 'interlagos-br', name: 'Interlagos (SP)', desc: 'S do Senna em descida, Junção e a subida até a reta.', raw: F1[20].raw, slopes: F1[20].slopes },
  { id: 'goiania', name: 'Goiânia (GO)', desc: 'Retão e curvas de média velocidade.', raw: [[10, 70], [75, 72], [90, 60], [80, 45], [60, 48], [50, 35], [70, 25], [60, 10], [30, 12], [15, 30], [22, 48]] },
  { id: 'cascavel', name: 'Cascavel (PR)', desc: 'Oval achatado, rapidíssimo.', raw: [[15, 60], [50, 66], [85, 60], [92, 45], [85, 32], [50, 28], [15, 32], [8, 45]] },
  { id: 'velocitta', name: 'Velocitta (SP)', desc: 'Sobe e desce no meio do mato.', raw: [[15, 80], [55, 85], [75, 72], [65, 58], [85, 45], [80, 25], [60, 15], [45, 28], [30, 18], [12, 30], [25, 50], [10, 62]], slopes: [{ from: 0.15, to: 0.3, grade: 2.4 }, { from: 0.5, to: 0.62, grade: -1.8 }] },
  { id: 'santacruz', name: 'Santa Cruz do Sul (RS)', desc: 'Travado e técnico.', raw: [[15, 70], [60, 75], [75, 60], [60, 48], [80, 35], [65, 18], [42, 25], [30, 12], [12, 25], [25, 45], [10, 55]] },
  { id: 'curitiba', name: 'Curitiba (PR)', desc: 'Retas boas e a curva do S.', raw: [[10, 65], [80, 68], [92, 50], [78, 35], [55, 40], [45, 25], [25, 20], [10, 35], [22, 50]] },
  { id: 'taruma', name: 'Tarumã (RS)', desc: 'Antigo, rápido, com descida forte.', raw: [[15, 70], [70, 78], [90, 60], [82, 35], [60, 22], [35, 25], [15, 40]], slopes: [{ from: 0.35, to: 0.5, grade: -1.8 }, { from: 0.7, to: 0.85, grade: 1.8 }] },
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

/**
 * Transforma o desenho (grade 0–100) numa pista do jogo, no tamanho certo.
 * @param {PackTrack} pt @param {string} group @param {number} [scale]
 * @returns {TrackDef}
 */
export function packDef(pt, group, scale = SCALES[pt.id] || 60) {
  const k = scale / 100;
  /** @type {TrackDef} */
  const def = {
    id: pt.id, name: pt.name, desc: pt.desc, emoji: GROUPS.find((g) => g.id === group)?.emoji || '🏁', group,
    surface: pt.surface || 'asfalto', width: pt.width || (group === 'f1' ? 3.8 : 4.6), laps: pt.laps || 1,
    points: pt.raw.map(([x, y]) => /** @type {[number, number]} */ ([x * k, y * k])),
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
