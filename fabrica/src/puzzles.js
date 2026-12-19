// puzzles.js — sorteia o enigma de cada partida e escreve os bilhetes com as
// pistas. São vários tipos e, dentro de cada tipo, muitas variações (cores,
// objetos, números, charadas), para o enigma nunca ficar decorado.

/** Gerador de números aleatórios com semente (mesma semente = mesmo sorteio). @param {number} seed */
export function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** @template T @param {() => number} r @param {T[]} arr @returns {T} */
export const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
/** @template T @param {() => number} r @param {T[]} arr @returns {T[]} */
export function shuffle(r, arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/**
 * @typedef {import('./levels.js').Puzzle} Puzzle
 * @typedef {{ type: string, puzzle: Puzzle, question: string, notes: string[], extraHint: string,
 *   items?: { icon: string, name: string, count: number }[] }} Riddle
 */

const ORD = ['primeira', 'segunda', 'terceira', 'quarta'];
const ORDM = ['1º', '2º', '3º', '4º', '5º'];

// ---------- cores na ordem ----------
export const COLORS = {
  vermelho: { hex: '#ef4444', things: ['a maçã 🍎', 'o morango 🍓', 'o caminhão de bombeiro 🚒', 'a joaninha 🐞'] },
  azul: { hex: '#3b82f6', things: ['o céu 🌤️', 'o mar 🌊', 'a baleia 🐳', 'a gota de água 💧'] },
  amarelo: { hex: '#facc15', things: ['o sol ☀️', 'a banana 🍌', 'o pintinho 🐤', 'o milho 🌽'] },
  verde: { hex: '#22c55e', things: ['a folha 🍃', 'o sapo 🐸', 'o brócolis 🥦', 'o cacto 🌵'] },
  roxo: { hex: '#a855f7', things: ['a uva 🍇', 'a berinjela 🍆'] },
  laranja: { hex: '#f97316', things: ['a laranja 🍊', 'a cenoura 🥕', 'a abóbora 🎃'] },
};
/** @param {() => number} r @param {number} tier */
function cores(r, tier) {
  const n = tier >= 4 ? 4 : 3;
  const options = shuffle(r, Object.keys(COLORS)).slice(0, tier >= 3 ? 6 : 4);
  const answer = shuffle(r, options).slice(0, n);
  // nas fases mais difíceis o bilhete fala do objeto, não da cor
  const byThing = tier >= 2 && r() < 0.6;
  const notes = answer.map((c, i) => {
    const thing = pick(r, COLORS[/** @type {keyof typeof COLORS} */ (c)].things);
    return byThing ? `A ${ORD[i]} cor é a cor d${thing.slice(0, 1) === 'a' ? 'a' : 'o'} ${thing.slice(2)}.` : `A ${ORD[i]} cor é ${c.toUpperCase()}, como ${thing}.`;
  });
  // com 4 cores ainda são 3 bilhetes: o último junta duas
  const finalNotes = n === 4 ? [notes[0], notes[1], `${notes[2]} ${notes[3].replace('A quarta', 'E a quarta')}`] : notes;
  return /** @type {Riddle} */ ({
    type: 'cores',
    puzzle: { type: 'cores', options: shuffle(r, options), answer },
    question: `Aperte as ${n} cores na ordem certa.`,
    notes: finalNotes,
    extraHint: `A ordem é: ${answer.join(', ')}.`,
  });
}

// ---------- contar coisas espalhadas ----------
const COUNTABLE = [
  { icon: '⚙️', name: 'engrenagens douradas' },
  { icon: '🔋', name: 'pilhas' },
  { icon: '🔩', name: 'parafusos' },
  { icon: '🧸', name: 'ursinhos perdidos' },
  { icon: '⭐', name: 'estrelas' },
  { icon: '🍬', name: 'balas' },
];
/** @param {() => number} r @param {number} tier */
function contar(r, tier) {
  const [a, b] = shuffle(r, COUNTABLE);
  if (tier >= 4 && r() < 0.6) {
    // soma de duas coisas
    const na = 2 + Math.floor(r() * 4), nb = 1 + Math.floor(r() * 4);
    const total = na + nb;
    return /** @type {Riddle} */ ({
      type: 'contar',
      puzzle: { type: 'codigo', answer: String(total) },
      question: `Digite a senha: quantas ${a.name} ${a.icon} MAIS quantas ${b.name} ${b.icon}?`,
      notes: [
        `A senha é a soma: ${a.name} ${a.icon} + ${b.name} ${b.icon} desta sala.`,
        `Pegue tudo o que brilhar no chão. O número de cada um aparece no alto da tela.`,
        `Dica: junte os dedinhos das duas mãos para somar!`,
      ],
      extraHint: `São ${na} ${a.name} e ${nb} ${b.name}: ${na} + ${nb} = ${total}.`,
      items: [{ ...a, count: na }, { ...b, count: nb }],
    });
  }
  const n = 3 + Math.floor(r() * (tier >= 3 ? 7 : 4));
  return /** @type {Riddle} */ ({
    type: 'contar',
    puzzle: { type: 'codigo', answer: String(n) },
    question: `Digite a senha: quantas ${a.name} ${a.icon} tem na sala?`,
    notes: [
      `A senha da porta é o número de ${a.name} ${a.icon} desta sala.`,
      `Pegue todas! O número aparece no alto da tela.`,
      pick(r, ['Dica: conte com os dedos!', 'Olhe nos cantos: elas gostam de se esconder.', 'Não esqueça das que ficam perto dos monstros!']),
    ],
    extraHint: `São ${n} ${a.name}.`,
    items: [{ ...a, count: n }],
  });
}

// ---------- charadas de números (senha de 3 dígitos) ----------
/** @type {[string, number][]} */
const NUMBER_RIDDLES = [
  ['quantas patas tem um gato? 🐱', 4], ['quantas rodas tem uma bicicleta? 🚲', 2], ['quantos dias tem uma semana? 📅', 7],
  ['quantos dedos tem uma mão? ✋', 5], ['quantas patas tem uma aranha? 🕷️', 8], ['quantas rodas tem um triciclo?', 3],
  ['quantos lados tem um triângulo? 🔺', 3], ['quantos lados tem um quadrado? 🟥', 4], ['quantas patas tem um pato? 🦆', 2],
  ['quantas cores tem o semáforo? 🚦', 3], ['quantas patas tem uma formiga? 🐜', 6], ['quantas rodas tem um carro? 🚗', 4],
  ['quantos olhos você tem? 👀', 2], ['quantos narizes você tem? 👃', 1], ['quantas patas tem um cachorro? 🐶', 4],
  ['quantas asas tem um passarinho? 🐦', 2], ['quantos braços tem um polvo? 🐙', 8], ['quantas pontas tem uma estrela? ⭐', 5],
  ['quantas rodas tem um monociclo?', 1], ['quanto é zero mais zero?', 0],
];
/** @param {() => number} r */
function charada(r) {
  const used = new Set();
  /** @type {[string, number][]} */
  const parts = [];
  while (parts.length < 3) {
    if (r() < 0.45) {
      // conta de somar com resultado até 9
      const a = 1 + Math.floor(r() * 5), b = 1 + Math.floor(r() * (9 - a));
      parts.push([`quanto é ${a} + ${b}?`, a + b]);
    } else {
      const q = pick(r, NUMBER_RIDDLES);
      if (used.has(q[0])) continue;
      used.add(q[0]);
      parts.push(q);
    }
  }
  const answer = parts.map((p) => p[1]).join('');
  return /** @type {Riddle} */ ({
    type: 'charada',
    puzzle: { type: 'codigo', answer },
    question: 'Digite os 3 números da senha.',
    notes: parts.map((p, i) => `O ${ORDM[i]} número da senha: ${p[0]}`),
    extraHint: `A senha é ${answer.split('').join(' ')}.`,
  });
}

// ---------- alavancas ----------
/** @param {() => number} r @param {number} tier */
function alavancas(r, tier) {
  const n = tier >= 4 ? 5 : 4;
  const ans = Array.from({ length: n }, () => r() < 0.5);
  if (ans.every((v) => v === ans[0])) ans[Math.floor(r() * n)] = !ans[0];
  const word = (/** @type {boolean} */ v) => (v ? 'para CIMA ⬆️' : 'para BAIXO ⬇️');
  /** @type {string[]} */
  let notes;
  const style = Math.floor(r() * 3);
  if (style === 0) {
    // uma por bilhete, a última junta o resto
    notes = [`A alavanca 1 fica ${word(ans[0])}.`, `A alavanca 2 fica ${word(ans[1])}.`,
      ans.slice(2).map((v, i) => `A alavanca ${i + 3} fica ${word(v)}.`).join(' ')];
  } else if (style === 1) {
    // desenho com setas, dividido em pedaços
    const arrows = ans.map((v) => (v ? '⬆️' : '⬇️'));
    notes = [`Um desenho na parede começa assim: ${arrows.slice(0, 2).join(' ')} …`, `… e continua: ${arrows.slice(2).join(' ')}`, 'O desenho mostra as alavancas da esquerda para a direita.'];
  } else {
    const ups = ans.map((v, i) => (v ? i + 1 : 0)).filter(Boolean);
    const downs = ans.map((v, i) => (v ? 0 : i + 1)).filter(Boolean);
    notes = [`Para CIMA ⬆️ ficam as alavancas: ${ups.join(' e ')}.`, `Para BAIXO ⬇️ ficam as alavancas: ${downs.join(' e ')}.`, `São ${n} alavancas, contando da esquerda.`];
  }
  return /** @type {Riddle} */ ({
    type: 'alavancas',
    puzzle: { type: 'alavancas', answer: ans },
    question: 'Deixe cada alavanca na posição certa.',
    notes,
    extraHint: ans.map((v) => (v ? 'cima' : 'baixo')).join(', ') + '.',
  });
}

// ---------- o que vem depois (sequências) ----------
const SYMBOLS = [['🟢', '🟣', '🟡', '🔵', '🔴', '🟠'], ['🐶', '🐱', '🐭', '🐰', '🐸'], ['⭐', '🌙', '☀️', '☁️'], ['🍎', '🍌', '🍇', '🍊'], ['🔺', '🟦', '⚪', '🔷']];
/** @param {() => number} r @param {number} tier */
function sequencia(r, tier) {
  const set = shuffle(r, pick(r, SYMBOLS));
  const kinds = tier >= 3 ? ['AB', 'ABC', 'AAB', 'ABB', 'num'] : ['AB', 'AB', 'ABC'];
  const kind = pick(r, kinds);
  if (kind === 'num') {
    const stepN = pick(r, [1, 2, 3]);
    const start = 1 + Math.floor(r() * 3);
    const seq = [0, 1, 2, 3].map((i) => start + i * stepN);
    const answer = String(start + 4 * stepN);
    const opts = shuffle(r, [answer, String(start + 4 * stepN + 1), String(start + 3 * stepN + 1)].filter((v, i, a) => a.indexOf(v) === i));
    return /** @type {Riddle} */ ({
      type: 'sequencia',
      puzzle: { type: 'escolha', prompt: `${seq.join('  ')}  ❓`, options: opts, answer },
      question: 'Qual número vem no lugar do ❓?',
      notes: [`Os números da porta crescem sempre do mesmo jeito.`, `De um número para o próximo, some ${stepN}.`, `Comece no ${seq[3]} e some ${stepN}.`],
      extraHint: `${seq[3]} + ${stepN} = ${answer}.`,
    });
  }
  const [a, b, c] = set;
  const unit = kind === 'AB' ? [a, b] : kind === 'ABC' ? [a, b, c] : kind === 'AAB' ? [a, a, b] : [a, b, b];
  const shown = Array.from({ length: kind === 'AB' ? 5 : 7 }, (_, i) => unit[i % unit.length]);
  const answer = unit[shown.length % unit.length];
  const opts = shuffle(r, [...new Set([a, b, c, set[3]])].slice(0, 3));
  if (!opts.includes(answer)) opts[0] = answer;
  return /** @type {Riddle} */ ({
    type: 'sequencia',
    puzzle: { type: 'escolha', prompt: `${shown.join(' ')} ❓`, options: shuffle(r, opts), answer },
    question: 'Qual vem no lugar do ❓?',
    notes: [`Na porta tem uma fila de desenhos que se repete: ${unit.join(' ')}, ${unit.join(' ')}…`, `O pedacinho que se repete tem ${unit.length} desenhos.`, `Leia a fila em voz alta e continue do mesmo jeito.`],
    extraHint: `A fila repete ${unit.join(' ')}. Depois do último vem ${answer}.`,
  });
}

// ---------- adivinha (charada de escolher) ----------
/** @type {[string, string, string[]][]} */
const GUESS = [
  ['Sou amarela, comprida, e o macaco adora.', '🍌', ['🍎', '🍇']], ['Tenho tromba e orelhas enormes.', '🐘', ['🦒', '🐷']],
  ['Faço "miau" e gosto de leite.', '🐱', ['🐶', '🐮']], ['Pulo muito e guardo o filhote na bolsa.', '🦘', ['🐰', '🐸']],
  ['Brilho de noite no céu e mudo de forma.', '🌙', ['☀️', '⭐']], ['Tenho rodas e pedais, e você me pedala.', '🚲', ['🚗', '🛴']],
  ['Sou redonda, vou para o gol e todo mundo me chuta.', '⚽', ['🏀', '🎾']], ['Tenho pescoço comprido e como folhas das árvores.', '🦒', ['🐘', '🐪']],
  ['Faço "muuu" e dou leite.', '🐮', ['🐷', '🐑']], ['Sou gelado, doce, e derreto no calor.', '🍦', ['🍰', '🍪']],
  ['Moro no mar, tenho oito braços.', '🐙', ['🐟', '🦀']], ['Sou verde, pulo e faço "croac".', '🐸', ['🐢', '🦎']],
  ['Caio do céu quando chove.', '💧', ['❄️', '🔥']], ['Tenho espinhos e moro no deserto.', '🌵', ['🌳', '🌻']],
  ['Toco "trim-trim" e você fala comigo.', '📞', ['📺', '📷']], ['Ando devagar e carrego minha casa nas costas.', '🐢', ['🐌', '🦔']],
  ['Sou o rei da selva e tenho juba.', '🦁', ['🐯', '🐻']], ['Tenho asas, faço "piu-piu" e moro no ninho.', '🐦', ['🦋', '🐝']],
  ['Faço mel e zumbo.', '🐝', ['🦋', '🐞']], ['Apago o fogo com água e tenho uma escada.', '🚒', ['🚑', '🚓']],
];
/** @param {() => number} r */
function adivinha(r) {
  const [a, b] = shuffle(r, GUESS);
  // duas charadas: a porta pede o que é igual a uma delas (a outra é a pista "falsa")
  const q = a;
  const opts = shuffle(r, [q[1], ...q[2]]);
  return /** @type {Riddle} */ ({
    type: 'adivinha',
    puzzle: { type: 'escolha', prompt: '🤔 ❓', options: opts, answer: q[1] },
    question: `A porta pergunta: "${q[0]}" Quem sou eu?`,
    notes: [`A porta faz uma pergunta de adivinhar. Pense nos bichos e nas coisas que você conhece!`, `Uma dica: a resposta da porta NÃO é ${b[1]}.`, `Outra dica: a resposta começa com a letra ${NAMES[q[1]] ? NAMES[q[1]][0] : '?'}.`],
    extraHint: `É ${NAMES[q[1]] || q[1]} ${q[1]}!`,
  });
}
/** @type {Record<string, string>} */
const NAMES = { '🍌': 'BANANA', '🐘': 'ELEFANTE', '🐱': 'GATO', '🦘': 'CANGURU', '🌙': 'LUA', '🚲': 'BICICLETA', '⚽': 'BOLA', '🦒': 'GIRAFA', '🐮': 'VACA', '🍦': 'SORVETE', '🐙': 'POLVO', '🐸': 'SAPO', '💧': 'GOTA DE CHUVA', '🌵': 'CACTO', '📞': 'TELEFONE', '🐢': 'TARTARUGA', '🦁': 'LEÃO', '🐦': 'PASSARINHO', '🐝': 'ABELHA', '🚒': 'CAMINHÃO DE BOMBEIRO' };

const MAKERS = { cores, contar, charada: (/** @type {() => number} */ r) => charada(r), alavancas, sequencia, adivinha: (/** @type {() => number} */ r) => adivinha(r) };
export const PUZZLE_TYPES = /** @type {(keyof typeof MAKERS)[]} */ (Object.keys(MAKERS));

/**
 * Sorteia o enigma de uma fase.
 * @param {() => number} r @param {number} tier dificuldade (1 a 5) @param {string[]} types tipos permitidos
 * @returns {Riddle}
 */
export function makeRiddle(r, tier, types) {
  const t = /** @type {keyof typeof MAKERS} */ (pick(r, types));
  return MAKERS[t](r, tier);
}

// ---------- enigmas rápidos (modo pega-pega): a própria porta traz tudo ----------
/** @param {() => number} r */
function conta(r) {
  const minus = r() < 0.35;
  const a = 2 + Math.floor(r() * 7), b = 1 + Math.floor(r() * (minus ? a - 1 : 9 - a));
  const ans = minus ? a - b : a + b;
  return /** @type {Riddle} */ ({
    type: 'conta', puzzle: { type: 'codigo', answer: String(ans) },
    question: `Quanto é ${a} ${minus ? '−' : '+'} ${b}?`, notes: [], extraHint: `${ans}`,
  });
}
/** @param {() => number} r */
function coresVer(r) {
  const answer = shuffle(r, Object.keys(COLORS)).slice(0, 3);
  const icons = answer.map((c) => pick(r, COLORS[/** @type {keyof typeof COLORS} */ (c)].things).split(' ').pop());
  return /** @type {Riddle} */ ({
    type: 'coresVer', puzzle: { type: 'cores', options: shuffle(r, Object.keys(COLORS)), answer },
    question: `Aperte as cores destas coisas, na ordem: ${icons.join('  ')}`, notes: [], extraHint: answer.join(', '),
  });
}
/** @param {() => number} r */
function alavancasVer(r) {
  const R = alavancas(r, 2);
  const arrows = /** @type {boolean[]} */ (R.puzzle.answer).map((v) => (v ? '⬆️' : '⬇️')).join(' ');
  return /** @type {Riddle} */ ({ ...R, type: 'alavancasVer', question: `Deixe as alavancas assim: ${arrows}`, notes: [] });
}
/** @param {() => number} r */
function saida(r) {
  const a = conta(r), b = conta(r);
  const code = String(a.puzzle.answer) + String(b.puzzle.answer);
  return /** @type {Riddle} */ ({
    type: 'saida', puzzle: { type: 'codigo', answer: code },
    question: `Senha da saída: primeiro o resultado de ${a.question.replace('Quanto é ', '').replace('?', '')}, depois o de ${b.question.replace('Quanto é ', '').replace('?', '')}.`,
    notes: [], extraHint: code,
  });
}
const QUICK = { conta, coresVer, alavancasVer, sequencia: (/** @type {() => number} */ r) => sequencia(r, 2), adivinha: (/** @type {() => number} */ r) => adivinha(r) };
/** Enigma rápido de porta (sem bilhetes). @param {() => number} r */
export function quickRiddle(r) {
  return QUICK[/** @type {keyof typeof QUICK} */ (pick(r, Object.keys(QUICK)))](r);
}
/** Enigma da saída do pega-pega. @param {() => number} r */
export const exitRiddle = (r) => saida(r);
