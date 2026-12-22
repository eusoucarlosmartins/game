// gen.js — monta a fábrica de cada partida: salas em grade ligadas por
// passagens (um "labirinto" sempre com saída), portas com cartão no caminho,
// gerador, armários, bandeirinhas e monstros. Devolve o mapa em letras (as
// mesmas de levels.js), então o resto do jogo nem percebe a diferença.
import { shuffle, pick } from './puzzles.js';

/** @typedef {{ cols: number, rows: number, locks: number, gosmas: number, robos: number, mud?: boolean }} GenDef */

const RW = 8, RH = 6; // tamanho de dentro de cada sala

/** Miolos de sala (6×4). A volta da sala fica sempre livre, então nada tranca a passagem. */
const ROOMS = [
  ['......', '......', '......', '......'],
  ['......', '.x..x.', '.x..x.', '......'],
  ['......', '..##..', '..##..', '......'],
  ['x....x', '......', '......', 'x....x'],
  ['......', '.xxx..', '...xx.', '......'],
  ['......', '.####.', '......', '......'],
  ['......', '.#..#.', '.#..#.', '......'],
  ['..x...', '......', '...x..', '......'],
];
const MUD_ROOMS = [
  ['......', '..~~..', '.~~~~.', '......'],
  ['~~....', '~~....', '....~~', '....~~'],
];

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** @param {() => number} r @param {GenDef} def */
export function generate(r, def) {
  const { cols, rows } = def;
  const W = cols * (RW + 1) + 1, H = rows * (RH + 1) + 1;
  const g = Array.from({ length: H }, () => Array.from({ length: W }, () => '#'));
  const id = (/** @type {number} */ cx, /** @type {number} */ cy) => cy * cols + cx;
  const xy = (/** @type {number} */ i) => [i % cols, Math.floor(i / cols)];
  const neighbours = (/** @type {number} */ i) => {
    const [x, y] = xy(i);
    return SIDES.map(([dx, dy]) => [x + dx, y + dy]).filter(([a, b]) => a >= 0 && b >= 0 && a < cols && b < rows).map(([a, b]) => id(a, b));
  };

  // árvore de passagens: busca em profundidade a partir de um canto sorteado
  const start = pick(r, [id(0, 0), id(cols - 1, 0), id(0, rows - 1), id(cols - 1, rows - 1)]);
  const parent = new Array(cols * rows).fill(-1);
  const depth = new Array(cols * rows).fill(-1);
  depth[start] = 0;
  const stack = [start];
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const free = neighbours(cur).filter((n) => depth[n] < 0);
    if (!free.length) { stack.pop(); continue; }
    const next = pick(r, free);
    parent[next] = cur; depth[next] = depth[cur] + 1;
    stack.push(next);
  }
  // a saída fica na sala de borda mais distante do começo
  const border = [...depth.keys()].filter((i) => { const [x, y] = xy(i); return x === 0 || y === 0 || x === cols - 1 || y === rows - 1; });
  const exitRoom = border.reduce((a, b) => (depth[b] > depth[a] ? b : a), border[0]);
  /** caminho do começo até a saída */
  const way = [exitRoom];
  while (way[0] !== start) way.unshift(parent[way[0]]);
  // portas trancadas espalhadas pelo caminho; cada uma abre uma "zona" nova
  const locks = Math.min(def.locks, way.length - 2);
  /** @type {Map<number, number>} sala → número da porta que fica antes dela */
  const lockAt = new Map();
  for (let k = 0; k < locks; k++) lockAt.set(way[Math.max(1, Math.round(((k + 1) * (way.length - 1)) / (locks + 1)))], k);
  /** zona de cada sala (quantas portas trancadas há no caminho até ela) */
  const zone = new Array(cols * rows).fill(0);
  const byDepth = [...depth.keys()].sort((a, b) => depth[a] - depth[b]);
  for (const i of byDepth) if (i !== start) zone[i] = lockAt.has(i) ? /** @type {number} */ (lockAt.get(i)) + 1 : zone[parent[i]];

  const origin = (/** @type {number} */ i) => { const [x, y] = xy(i); return [1 + x * (RW + 1), 1 + y * (RH + 1)]; };
  // miolo das salas
  for (let i = 0; i < cols * rows; i++) {
    const [ox, oy] = origin(i);
    const tpl = i === start ? ROOMS[0] : pick(r, def.mud && r() < 0.35 ? MUD_ROOMS : ROOMS);
    for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) g[oy + y][ox + x] = '.';
    tpl.forEach((row, y) => [...row].forEach((ch, x) => { g[oy + 1 + y][ox + 1 + x] = ch; }));
  }
  /** abre a passagem entre duas salas vizinhas */
  const open = (/** @type {number} */ a, /** @type {number} */ b, /** @type {string} */ ch) => {
    const [ax, ay] = xy(a), [bx, by] = xy(b);
    const [ox, oy] = origin(Math.min(a, b));
    if (ay === by && ax !== bx) for (const y of [2, 3]) g[oy + y][ox + RW] = ch;
    else for (const x of [3, 4]) g[oy + RH][ox + x] = ch;
  };
  for (let i = 0; i < cols * rows; i++) {
    if (i === start) continue;
    open(i, parent[i], lockAt.has(i) ? (lockAt.get(i) === 0 ? 'D' : 'Q') : '.');
  }
  // passagens a mais (dentro da mesma zona) para dar rotas de fuga
  for (let i = 0; i < cols * rows; i++) {
    for (const n of neighbours(i)) {
      if (n > i && parent[n] !== i && parent[i] !== n && zone[i] === zone[n] && r() < 0.8) open(i, n, '.');
    }
  }

  // ---- o que fica nas salas ----
  /** casa livre da volta da sala (nunca na frente de uma passagem) */
  const SPOTS = [[0, 0], [1, 0], [6, 0], [7, 0], [0, 5], [1, 5], [6, 5], [7, 5]];
  const put = (/** @type {number} */ i, /** @type {string} */ ch) => {
    const [ox, oy] = origin(i);
    const free = shuffle(r, SPOTS).find(([x, y]) => g[oy + y][ox + x] === '.');
    if (free) g[oy + free[1]][ox + free[0]] = ch;
    return free;
  };
  const roomsOf = (/** @type {number} */ z) => shuffle(r, [...zone.keys()].filter((i) => zone[i] === z));
  { const [ox, oy] = origin(start); g[oy + 2][ox + 2] = 'S'; }
  // cartões: na zona antes da porta, na sala mais funda (dá para explorar até achar)
  for (let k = 0; k < locks; k++) {
    const rooms = roomsOf(k).filter((i) => i !== start);
    const room = rooms.sort((a, b) => depth[b] - depth[a])[0] ?? start;
    put(room, k === 0 ? 'K' : 'J');
  }
  // bandeirinhas: logo depois de cada porta e no meio do caminho
  /** @type {Set<number>} */
  const flags = new Set([...lockAt.keys()]);
  flags.add(way[Math.floor(way.length / 2)]);
  for (const i of flags) if (i !== start) put(i, 'C');
  for (let i = 0; i < cols * rows; i++) {
    if (i !== start && r() < 0.4) put(i, 'H');
    if (r() < 0.55) put(i, 'L');
  }
  { const [ox, oy] = origin(exitRoom); g[oy + 3][ox + 3] === '.' && (g[oy + 3][ox + 3] = 'L'); }
  // porta da saída e gerador ficam na parede de fora / de cima
  {
    const [x, y] = xy(exitRoom), [ox, oy] = origin(exitRoom);
    if (x === cols - 1) g[oy + 4][W - 1] = 'E';
    else if (x === 0) g[oy + 4][0] = 'E';
    else if (y === rows - 1) g[H - 1][ox + 5] = 'E';
    else g[0][ox + 5] = 'E';
  }
  {
    const room = roomsOf(locks).find((i) => i !== exitRoom && i !== start) ?? exitRoom;
    const [ox, oy] = origin(room);
    const cell = [1, 6, 2, 5].map((x) => [ox + x, oy - 1]).find(([x, y]) => g[y][x] === '#');
    if (cell) g[cell[1]][cell[0]] = 'T';
  }

  // ---- monstros: longe do começo e das bandeirinhas, com ronda até a sala ao lado ----
  const want = def.gosmas + def.robos;
  const safe = [...g.entries()].flatMap(([y, row]) => row.flatMap((ch, x) => (ch === 'S' || ch === 'C' ? [[x, y]] : [])));
  const home = (/** @type {number} */ i) => { const [ox, oy] = origin(i); return [[3, 0], [4, 5], [0, 2], [7, 3]].map(([x, y]) => [ox + x, oy + y]).find(([x, y]) => g[y][x] === '.' && safe.every(([a, b]) => Math.hypot(a - x, b - y) >= 7)); };
  // salas do começo e das bandeirinhas são lugar seguro: monstro não ronda ali
  const quiet = new Set([start, ...flags]);
  const candidates = shuffle(r, [...zone.keys()].filter((i) => !quiet.has(i))).filter((i) => home(i));
  // uma sala por monstro; se faltar sala, repete
  /** @type {{ x: number, y: number, kind: string }[]} */
  const list = [];
  const kinds = [...Array(def.gosmas).fill('M'), ...Array(def.robos).fill('R')];
  for (const room of candidates) {
    if (list.length >= want) break;
    const h = home(room);
    if (!h) continue;
    g[h[1]][h[0]] = kinds[list.length];
    list.push({ x: h[0], y: h[1], kind: kinds[list.length] });
    // ronda: ponto na própria sala e numa vizinha da mesma zona
    const linked = neighbours(room).filter((n) => zone[n] === zone[room] && !quiet.has(n) && (parent[n] === room || parent[room] === n));
    const far = linked.length ? pick(r, linked) : room;
    for (const i of [far, room]) {
      const [ox, oy] = origin(i);
      const spot = shuffle(r, [[1, 0], [6, 0], [1, 5], [6, 5], [0, 4], [7, 1]]).map(([x, y]) => [ox + x, oy + y]).find(([x, y]) => g[y][x] === '.' && !(x === h[0] && y === h[1]));
      const n = (list.length - 1) * 2 + (i === far ? 1 : 2);
      if (spot) g[spot[1]][spot[0]] = String(n);
      else list[list.length - 1].kind += ''; // sem lugar: o monstro fica de vigia
    }
  }
  // a ronda segue a ordem de leitura do mapa, como o resto do jogo espera
  const order = list.map((m, k) => ({ ...m, k })).sort((a, b) => a.y - b.y || a.x - b.x);
  const monsters = order.map((m) => ({ route: [m.k * 2 + 1, m.k * 2 + 2].filter((n) => g.some((row) => row.includes(String(n)))).join('') }));
  return { map: g.map((row) => row.join('')), monsters };
}
