// levels.js — as fases da fábrica. Cada mapa é desenhado com letras:
//   #  parede            .  chão              S  começo do Heitor
//   E  porta do enigma   N  bilhete (pista)   H  armário (esconderijo)
//   K  cartão-chave      D  porta trancada    C  ponto de salvamento
//   G  engrenagem dourada  ~  poça de gosma (deixa o Heitor lento)
//   x  caixote           L  lâmpada           1-9 pontos de ronda dos monstros
//   M  monstro Gosma     R  monstro Robô Lata
// Os monstros (M/R) seguem a ordem de leitura do mapa (linha por linha, da
// esquerda para a direita). Bilhetes e coisas para contar são sorteados a cada
// partida (N e G no mapa viram chão), assim como o enigma (ver puzzles.js).

/**
 * @typedef {{ type: 'cores', options: string[], answer: string[] }
 *   | { type: 'codigo', answer: string }
 *   | { type: 'alavancas', answer: boolean[] }
 *   | { type: 'escolha', prompt: string, options: string[], answer: string }} Puzzle
 * @typedef {{ id: string, name: string, tier: number, types: string[], map: string[],
 *   monsters: { route: string }[] }} Level
 */

/** @type {Level[]} */
export const LEVELS = [
  {
    id: 'portao',
    tier: 1,
    types: ['cores', 'sequencia', 'adivinha'],
    name: 'O Portão',
    map: [
      '######################',
      '#S...#.........#....N#',
      '#....#..N...L..#.....#',
      '#....#.........#.....#',
      '#....###..######..x..#',
      '#.L......1.....H.....#',
      '#........~~......2...#',
      '#..N.....~~..........#',
      '######..####...M.....#',
      '#.C..........#.......#',
      '#..H.....x...#.......#',
      '#............#..L....E',
      '######################',
    ],
    monsters: [{ route: '12' }],
  },
  {
    id: 'engrenagens',
    tier: 2,
    types: ['contar', 'cores', 'adivinha'],
    name: 'Sala das Engrenagens',
    map: [
      '########################',
      '#S..#......G.....#.....#',
      '#...#..L.........#..G..#',
      '#...#....###.....#.....#',
      '#.N......#1#..R..x..L..#',
      '#........#.#...........#',
      '####.....#.#####.####..#',
      '#..G.....H.....#.....2.#',
      '#.....~~~......#..N....#',
      '#..L..~~~...M..#....H..#',
      '#.............3#...G...#',
      '#####..#########.......#',
      '#C..........G.....N...L#',
      '#...x..................E',
      '########################',
    ],
    monsters: [{ route: '12' }, { route: '3' }],
  },
  {
    id: 'esteiras',
    tier: 3,
    types: ['alavancas', 'sequencia', 'contar'],
    name: 'As Esteiras',
    map: [
      '#########################',
      '#S.....#.........#......#',
      '#..L...#..1..R.2.#..K..H#',
      '#H.....#.........#......#',
      '##.##..###..##...#..L...#',
      '#.......................#',
      '#.x....~~~..............#',
      '######.~~~..######D######',
      '#....N......#...........#',
      '#..L.....3..#.........H.#',
      '#.....M.....D.....L.....#',
      '#..........4#...N.......#',
      '#...........#C..........E',
      '#########################',
    ],
    monsters: [{ route: '12' }, { route: '34' }],
  },
  {
    id: 'laboratorio',
    tier: 4,
    types: ['sequencia', 'cores', 'alavancas', 'adivinha'],
    name: 'Laboratório de Gosma',
    map: [
      '########################',
      '#S...~~.....#.....N....#',
      '#....~~..L..#..1.......#',
      '#..H.~~.....#.....M..L.#',
      '#....~~.....~~.........#',
      '#.N..~~.....~~...x...2H#',
      '#....~~~~~~~~~.........#',
      '##########.#######.#####',
      '#...L......3.......~~..#',
      '#.....~~~.......H..~~..#',
      '#..C..~~~..M.......~~..#',
      '#.........4....N..L....#',
      '#..x...................E',
      '########################',
    ],
    monsters: [{ route: '12' }, { route: '34' }],
  },
  {
    id: 'controle',
    tier: 5,
    types: ['charada', 'contar', 'cores'],
    name: 'Sala de Controle',
    map: [
      '##########################',
      '#S....#.........#....N...#',
      '#..L..#.........#....L...#',
      '#.....#.........x........#',
      '#..H.....~~~.............#',
      '#.....#..~~~....#....H...#',
      '###.###.....#####.####.###',
      '#...N...L...#.....3......#',
      '#...........#..x......L..#',
      '#..x...M....D.....R......#',
      '#...........#......4..N..#',
      '#C...5......#K...........#',
      '######.######.########.###',
      '#...L......6.............#',
      '#........................E',
      '##########################',
    ],
    monsters: [{ route: '56' }, { route: '34' }],
  },
];
