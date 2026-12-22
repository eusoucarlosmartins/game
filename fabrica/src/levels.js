// levels.js — as fases da fábrica. O mapa de cada partida é montado por gen.js
// (salas sorteadas), usando estas letras:
//   #  parede            .  chão              S  começo do Heitor
//   E  porta do enigma   N  bilhete (pista)   H  armário (esconderijo)
//   K  cartão vermelho   D  porta vermelha    C  ponto de salvamento
//   J  cartão azul       Q  porta azul        T  gerador de energia
//   G  engrenagem dourada  ~  poça de gosma (deixa o Heitor lento)
//   x  caixote           L  lâmpada           1-9 pontos de ronda dos monstros
//   M  monstro Gosma     R  monstro Robô Lata
// Os monstros (M/R) seguem a ordem de leitura do mapa (linha por linha, da
// esquerda para a direita). Bilhetes, fusíveis, brinquedos e coisas para contar
// são sorteados a cada partida, assim como o enigma (ver puzzles.js).

/**
 * @typedef {{ type: 'cores', options: string[], answer: string[] }
 *   | { type: 'codigo', answer: string }
 *   | { type: 'alavancas', answer: boolean[] }
 *   | { type: 'escolha', prompt: string, options: string[], answer: string }} Puzzle
 * @typedef {{ id: string, name: string, desc: string, tier: number, types: string[],
 *   fuses: number, toys: number, floor: [string, string], wall: string,
 *   gen?: import('./gen.js').GenDef, map?: string[], monsters?: { route: string }[] }} Level
 */

/** @type {Level[]} */
export const LEVELS = [
  { id: 'portao', name: 'O Portão', desc: 'Ache os bilhetes e responda', tier: 1, types: ['cores', 'sequencia', 'adivinha'],
    fuses: 0, toys: 1, floor: ['#5d6675', '#57606f'], wall: '#7c5a3a', gen: { cols: 3, rows: 2, locks: 0, gosmas: 1, robos: 0 } },
  { id: 'engrenagens', name: 'Sala das Engrenagens', desc: 'Ligue o gerador com os fusíveis', tier: 2, types: ['contar', 'cores', 'adivinha'],
    fuses: 2, toys: 1, floor: ['#6b6256', '#645b50'], wall: '#8a5a2b', gen: { cols: 3, rows: 3, locks: 0, gosmas: 2, robos: 0 } },
  { id: 'esteiras', name: 'As Esteiras', desc: 'A porta vermelha precisa de cartão', tier: 3, types: ['alavancas', 'sequencia', 'contar'],
    fuses: 0, toys: 2, floor: ['#4f6272', '#495b6a'], wall: '#5b6b7d', gen: { cols: 4, rows: 3, locks: 1, gosmas: 1, robos: 1 } },
  { id: 'laboratorio', name: 'Laboratório de Gosma', desc: 'Muita gosma no chão!', tier: 4, types: ['sequencia', 'cores', 'alavancas', 'adivinha'],
    fuses: 3, toys: 2, floor: ['#4d6b5a', '#476352'], wall: '#3f6b4f', gen: { cols: 4, rows: 3, locks: 1, gosmas: 2, robos: 1, mud: true } },
  { id: 'controle', name: 'Sala de Controle', desc: 'Dois cartões: vermelho e azul', tier: 5, types: ['charada', 'contar', 'cores'],
    fuses: 0, toys: 2, floor: ['#565b7a', '#505572'], wall: '#4f4a78', gen: { cols: 4, rows: 4, locks: 2, gosmas: 1, robos: 2 } },
  { id: 'deposito', name: 'O Depósito', desc: 'Corredores compridos e robôs', tier: 4, types: ['contar', 'alavancas', 'adivinha', 'charada'],
    fuses: 3, toys: 2, floor: ['#6e5f4a', '#675944'], wall: '#7a6338', gen: { cols: 5, rows: 3, locks: 1, gosmas: 1, robos: 2 } },
  { id: 'fundicao', name: 'A Fundição', desc: 'Quente, grande e cheia de monstros', tier: 5, types: ['charada', 'sequencia', 'alavancas', 'cores'],
    fuses: 3, toys: 3, floor: ['#6a4f4b', '#634944'], wall: '#8b3f2f', gen: { cols: 5, rows: 4, locks: 2, gosmas: 2, robos: 2 } },
  { id: 'escape', name: 'O Grande Escape', desc: 'A fábrica inteira: ache a bola!', tier: 5, types: ['charada', 'contar', 'cores', 'alavancas', 'sequencia', 'adivinha'],
    fuses: 4, toys: 3, floor: ['#44505f', '#3e4956'], wall: '#334e68', gen: { cols: 5, rows: 4, locks: 2, gosmas: 2, robos: 2, mud: true } },
];
