// levels.js — as fases da fábrica. Cada mapa é desenhado com letras:
//   #  parede            .  chão              S  começo do Heitor
//   E  porta do enigma   N  bilhete (pista)   H  armário (esconderijo)
//   K  cartão-chave      D  porta trancada    C  ponto de salvamento
//   G  engrenagem dourada  ~  poça de gosma (deixa o Heitor lento)
//   x  caixote           L  lâmpada           1-9 pontos de ronda dos monstros
//   M  monstro Gosma     R  monstro Robô Lata
// Os bilhetes (N) e os monstros (M/R) seguem a ordem de leitura do mapa
// (linha por linha, da esquerda para a direita).

/**
 * @typedef {{ type: 'cores', options: string[], answer: string[] }
 *   | { type: 'codigo', answer: string }
 *   | { type: 'alavancas', answer: boolean[] }
 *   | { type: 'escolha', prompt: string, options: string[], answer: string }} Puzzle
 * @typedef {{ id: string, name: string, goal: string, map: string[], notes: string[],
 *   monsters: { route: string }[], puzzle: Puzzle, question: string, extraHint: string }} Level
 */

/** @type {Level[]} */
export const LEVELS = [
  {
    id: 'portao',
    name: 'O Portão',
    goal: 'Ache os 3 bilhetes e abra a porta de cores.',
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
    notes: [
      'A primeira cor é VERMELHO, como a maçã 🍎.',
      'A segunda cor é AZUL, como o céu 🌤️.',
      'A última cor é AMARELO, como o sol ☀️.',
    ],
    monsters: [{ route: '12' }],
    puzzle: { type: 'cores', options: ['vermelho', 'azul', 'amarelo', 'verde'], answer: ['vermelho', 'azul', 'amarelo'] },
    question: 'Aperte as 3 cores na ordem certa.',
    extraHint: 'Maçã, céu e sol: vermelho, azul e amarelo.',
  },
  {
    id: 'engrenagens',
    name: 'Sala das Engrenagens',
    goal: 'Conte as engrenagens douradas ⚙️ e descubra a senha.',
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
    notes: [
      'A senha da porta é o número de engrenagens douradas ⚙️ desta sala.',
      'O Robô Lata enxerga longe, mas não vê ninguém dentro dos armários.',
      'Dica: conte com os dedos! Eu já vi engrenagem perto da poça de gosma.',
    ],
    monsters: [{ route: '12' }, { route: '3' }],
    puzzle: { type: 'codigo', answer: '5' },
    question: 'Digite a senha: quantas engrenagens douradas tem na sala?',
    extraHint: 'São 5 engrenagens: conte as que você pegou (aparecem no alto da tela).',
  },
  {
    id: 'esteiras',
    name: 'As Esteiras',
    goal: 'Pegue o cartão-chave 🔑 e acerte as alavancas.',
    map: [
      '#########################',
      '#S.....#.........#......#',
      '#..L...#..1N.....#..K..H#',
      '#......#.........#......#',
      '#..H...###..##...#..L...#',
      '#...........2...........#',
      '#.x....~~~.....R........#',
      '######.~~~..######D######',
      '#....N......#...........#',
      '#..L.....3..#.........H.#',
      '#.....M.....D.....L.....#',
      '#..........4#...N.......#',
      '#...........#C..........E',
      '#########################',
    ],
    notes: [
      'A alavanca 1 fica para CIMA ⬆️.',
      'A alavanca 2 fica para BAIXO ⬇️.',
      'As alavancas 3 e 4 ficam iguaizinhas à alavanca 1.',
    ],
    monsters: [{ route: '12' }, { route: '34' }],
    puzzle: { type: 'alavancas', answer: [true, false, true, true] },
    question: 'Deixe cada alavanca na posição certa.',
    extraHint: 'Cima, baixo, cima, cima.',
  },
  {
    id: 'laboratorio',
    name: 'Laboratório de Gosma',
    goal: 'Descubra o que vem depois na sequência dos potes.',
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
    notes: [
      'Os potes seguem um padrão: verde 🟢, roxo 🟣, verde 🟢, roxo 🟣…',
      'Depois de um pote verde 🟢 vem sempre um roxo 🟣.',
      'As Gosmas não ficam lentas na poça. Você fica! Dê a volta.',
    ],
    monsters: [{ route: '12' }, { route: '34' }],
    puzzle: { type: 'escolha', prompt: '🟢 🟣 🟢 🟣 🟢 ❓', options: ['🟢', '🟣', '🟡'], answer: '🟣' },
    question: 'Qual pote vem no lugar do ❓?',
    extraHint: 'Verde, roxo, verde, roxo, verde… e depois vem roxo!',
  },
  {
    id: 'controle',
    name: 'Sala de Controle',
    goal: 'Junte os 3 números da senha e escape da fábrica!',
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
    notes: [
      'O 1º número da senha é 2 ✌️ (dois dedinhos).',
      'O 2º número: quantos dias tem uma semana? 📅',
      'O 3º número: quantas patas tem um gato? 🐱',
    ],
    monsters: [{ route: '56' }, { route: '34' }],
    puzzle: { type: 'codigo', answer: '274' },
    question: 'Digite os 3 números da senha para abrir a saída.',
    extraHint: '2 dedinhos, 7 dias na semana e 4 patas do gato: 2 7 4.',
  },
];
