// courses.js — as 80 fases da campanha, a segunda volta, o desafio do dia e a
// maratona. Cada percurso sai de um sorteio com número fixo: é sempre o mesmo.
import { PLACE } from './world.js';

/** @typedef {import('./world.js').Course} Course */
/** @typedef {import('./world.js').Place} Place */
/** @typedef {import('./world.js').Put} Put */
/** @typedef {import('./sim.js').Rules} Rules */
/** @typedef {'cargas' | 'pecas' | 'fragil' | 'resgate' | 'pesada' | 'limpa' | 'turbo' | 'chefe'} Mission */
/** @typedef {{ id: string, title: string, region: number, mission: Mission, course: Course, rules: Rules, bonus: number }} Stage */

/** @param {number} seed */
export function dice(seed) {
  let a = seed >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { r, to: (/** @type {number} */ lo, /** @type {number} */ hi) => lo + (hi - lo) * r(), int: (/** @type {number} */ lo, /** @type {number} */ hi) => Math.floor(lo + (hi - lo + 1) * r()), /** @template T @param {T[]} l @returns {T} */ of: (l) => l[Math.floor(r() * l.length)], side: () => (r() < 0.5 ? -1 : 1) };
}

/** kinds: ordem em que os trechos se alternam. wind: força do vento, de 0 a 1. */
export const REGIONS = /** @type {{ name: string, text: string, look: string, kinds: Place[], wind: number, names: string[] }[]} */ ([
  { name: 'Dunas do Sal', text: 'Areia, rampas e as primeiras entregas.', look: 'tarde', kinds: ['dunas', 'cais'], wind: 0, names: ['Primeira luz', 'Trilha do poço', 'Duna alta', 'Vila de lata', 'Copo de vidro', 'Quatro esperando', 'Rastro dourado', 'Bigorna', 'Sem tropeço', 'Farol da Areia'] },
  { name: 'Porto Velho', text: 'Contêineres, plataformas e barris soltos.', look: 'tarde', kinds: ['cais', 'patio'], wind: 0, names: ['Portão leste', 'Corredor de aço', 'Moedas do cais', 'Turno da tarde', 'Caixa de lâmpadas', 'Doca lotada', 'Sucata boa', 'Motor de navio', 'Mão firme', 'Farol do Porto'] },
  { name: 'Salinas Brancas', text: 'Chão claro, muito espaço e vento de lado.', look: 'manha', kinds: ['salina', 'dunas', 'cais'], wind: 0.35, names: ['Mar de sal', 'Vento leste', 'Espelho', 'Pirâmides', 'Vidro soprado', 'Salineiros', 'Grão de ouro', 'Dez sacos', 'Linha reta', 'Farol Branco'] },
  { name: 'Quebra-mar', text: 'Pista estreita, buracos e água dos dois lados.', look: 'nublado', kinds: ['quebramar', 'cais', 'quebramar', 'patio'], wind: 0.25, names: ['Pedra molhada', 'Primeiro salto', 'Maré cheia', 'Pedra partida', 'Ovos frescos', 'Pescadores', 'Concha rara', 'Âncora', 'Pés secos', 'Farol da Pedra'] },
  { name: 'Ponte dos Ventos', text: 'Madeira velha sobre o mar e rajadas fortes.', look: 'manha', kinds: ['ponte', 'salina', 'ponte', 'cais'], wind: 0.75, names: ['Tábua solta', 'Assobio', 'Vão livre', 'Travessia', 'Relógio antigo', 'Vigias', 'Prego de ouro', 'Trilho de ferro', 'Equilíbrio', 'Farol do Vento'] },
  { name: 'Costa da Noite', text: 'Escuro, raios e só o seu farol para guiar.', look: 'noite', kinds: ['dunas', 'quebramar', 'patio', 'ponte'], wind: 0.4, names: ['Sem lua', 'Trovão', 'Vaga-lume', 'Ronda', 'Vela acesa', 'Última chamada', 'Brilho', 'Gerador', 'Passo de gato', 'Farol da Noite'] },
  { name: 'Ilhas Partidas', text: 'Saltos longos entre uma ilha e outra.', look: 'aurora', kinds: ['ponte', 'dunas', 'quebramar', 'salina'], wind: 0.5, names: ['Arquipélago', 'De ilha em ilha', 'Salto cego', 'Canal', 'Porcelana', 'Ilhados', 'Tesouro', 'Bomba d’água', 'Fio da maré', 'Farol das Ilhas'] },
  { name: 'Olho da Tempestade', text: 'A areia já chegou. Tudo o que você aprendeu.', look: 'rubro', kinds: ['patio', 'ponte', 'dunas', 'quebramar', 'cais', 'salina'], wind: 1, names: ['Céu vermelho', 'Muralha', 'Sem descanso', 'Quase noite', 'Coração de vidro', 'Todos a bordo', 'Última peça', 'Peso do mundo', 'Sem erro', 'O Grande Farol'] },
]);
const MISSION = /** @type {Mission[]} */ (['cargas', 'cargas', 'pecas', 'turbo', 'fragil', 'resgate', 'pecas', 'pesada', 'limpa', 'chefe']);
/** Missões de cada região: a primeira e a última são fixas; no meio, cada região tem a sua ordem (o nome da fase vai junto). */
const MISSIONS = REGIONS.map((R, r) => {
  const step = [1, 3, 5, 7][r % 4], order = MISSION.map((_, i) => (i === 0 || i === 9 ? i : 1 + (((i - 1) * step + r) % 8))), names = R.names.slice();
  if (r) order.forEach((from, i) => { R.names[i] = names[from]; });
  return r ? order.map((i) => MISSION[i]) : MISSION.map((m) => (m === 'turbo' ? 'cargas' : m));
});
/** O que vale a segunda estrela. */
export const GOAL = /** @type {Record<Mission, { name: string, star: string, tip: string }>} */ ({
  cargas: { name: 'Entregas', star: 'Entregar todas as cargas com 70% ou mais', tip: 'Desvie das caixas: cada batida estraga a carga.' },
  pecas: { name: 'Caça às peças', star: 'Pegar 60% das peças da pista', tip: 'As peças douradas pagam as melhorias. Siga as fileiras.' },
  fragil: { name: 'Carga frágil', star: 'Chegar com 60% da carga ou mais', tip: 'Uma carga só, o caminho todo, e ela quebra fácil.' },
  resgate: { name: 'Resgate', star: 'Não deixar ninguém para trás', tip: 'Muitas paradas curtas. Não passe direto.' },
  pesada: { name: 'Carga pesada', star: 'Entregar todas as cargas com 70% ou mais', tip: 'Com peso, o veículo embala devagar. Não perca velocidade.' },
  limpa: { name: 'Direção limpa', star: 'No máximo 3 batidas e nenhuma queda na água', tip: 'Calma vale mais que pressa.' },
  turbo: { name: 'Derrapagem', star: 'Soltar 8 turbos de derrapagem', tip: 'Na curva, segure o freio e solte: quanto mais longa a derrapagem, maior o turbo.' },
  chefe: { name: 'Grande fuga', star: 'Entregar todas as cargas com 70% ou mais', tip: 'Percurso longo, com a tempestade colada em você.' },
});
const NAMES = /** @type {Record<Place, string[]>} */ ({
  dunas: ['Dunas do Sal', 'Duna Grande', 'Areal', 'Vale das Bandeiras'], salina: ['Salina Branca', 'Espelho de Sal', 'Campo de Sal'], cais: ['Cais Velho', 'Cais Norte', 'Doca Seca', 'Rua do Porto'],
  patio: ['Pátio dos Contêineres', 'Pátio de Manobra', 'Depósito'], quebramar: ['Quebra-mar', 'Molhe Sul', 'Paredão'], ponte: ['Ponte Velha', 'Ponte dos Ventos', 'Passarela'], farol: ['Farol'],
});
const HALF = { dunas: 14, salina: 16, cais: 9, patio: 13, quebramar: 6.5, ponte: 5.8, farol: 11 };
const CARGO = [['agua', 'Água', '💧'], ['remedio', 'Remédios', '💊'], ['pao', 'Pão', '🍞'], ['radio', 'Rádio', '📻'], ['muda', 'Mudas', '🌱'], ['carta', 'Cartas', '✉️'], ['ferro', 'Ferramentas', '🧰'], ['peixe', 'Peixe', '🐟']];
const FRAGILE = [['vidro', 'Vidros', '🫙'], ['prato', 'Porcelana', '🍽️'], ['vela', 'Velas', '🕯️'], ['ovos', 'Ovos', '🥚'], ['lampadas', 'Lâmpadas', '💡'], ['relogio', 'Relógio', '🕰️']];
const HEAVY = [['bigorna', 'Bigorna', '⚒️'], ['motor', 'Motor', '🛢️'], ['ancora', 'Âncora', '⚓'], ['gerador', 'Gerador', '🔋']];
const CARRIES = /** @type {Record<string, string>} */ ({ 'Copo de vidro': 'vidro', 'Vidro soprado': 'vidro', 'Coração de vidro': 'vidro', 'Caixa de lâmpadas': 'lampadas', 'Ovos frescos': 'ovos', 'Relógio antigo': 'relogio', 'Vela acesa': 'vela', Porcelana: 'prato', Bigorna: 'bigorna', 'Motor de navio': 'motor', Âncora: 'ancora', Gerador: 'gerador' });
const PEOPLE = [['ze', 'Pescador', '🎣'], ['nina', 'Médica', '🩺'], ['caco', 'Cachorro', '🐕'], ['lia', 'Menina', '👧'], ['tonho', 'Mecânico', '🔧']];
const SPOTS = ['posto', 'enfermaria', 'armazém', 'abrigo', 'barraca', 'vila', 'oficina'];

/**
 * Monta um percurso. hard: dificuldade dos obstáculos, de 0 a 1,3.
 * @param {number} seed @param {{ length: number, kinds: Place[], hard: number, mission: Mission, look: string, wind: number }} o @returns {Course}
 */
export function build(seed, o) {
  const D = dice(seed), d = o.hard, bends = /** @type {[number, number][]} */ ([]), zones = /** @type {Course['zones']} */ ([]), ramps = /** @type {Course['ramps']} */ ([]), gaps = /** @type {Course['gaps']} */ ([]), put = /** @type {Put[]} */ ([]), cranes = /** @type {number[]} */ ([]), pieces = /** @type {[number, number][]} */ ([]);
  /** faixas onde não entra obstáculo @type {[number, number][]} */ const busy = [];
  const free = (/** @type {number} */ a, /** @type {number} */ b) => busy.every(([x, y]) => b < x || a > y);
  let s = 0, head = 0;
  const go = (/** @type {number} */ len, /** @type {number} */ deg) => { bends.push([len, deg]); s += len; head += deg; };
  const even = (/** @type {number} */ v) => Math.round(v / 2) * 2;
  // o rumo fica sempre entre -46 e 46 graus: a estrada nunca volta nem cruza com ela mesma
  const curve = (/** @type {number} */ R) => { let to = D.to(-46, 46); if (Math.abs(to - head) < 22) to = head > 0 ? D.to(-46, head - 24) : D.to(head + 24, 46); const deg = Math.round(to - head); go(Math.max(36, even(R * Math.abs(deg) * Math.PI / 180)), deg); };
  const count = Math.max(2, Math.round(o.length / 620)), each = (o.length - 200) / count, first = D.int(0, 1) && o.kinds.length > 2 ? 1 : 0;
  for (let i = 0; i < count; i++) {
    let kind = o.kinds[(first + i) % o.kinds.length];
    if (zones.length && zones[zones.length - 1].kind === kind) kind = kind === 'cais' ? 'patio' : 'cais';
    const from = s, end = s + even(each * D.to(0.85, 1.15)), P = PLACE[kind], R = P.open || kind === 'cais' ? 96 : kind === 'patio' ? 74 : 66 - 14 * Math.min(1, d), h = HALF[kind];
    if (i === 0) go(130, 0); else go(60, 0);
    let holes = P.sea ? Math.max(1, Math.round((end - from) / (330 - 110 * Math.min(1, d)))) : 0;
    while (s < end - 40) {
      if (holes > 0 && s > from + 50 && s < end - 150) { // salto: rampa, buraco e pouso em linha reta
        holes--; const a = s + 34, len = 10, wide = Math.round(D.to(10, 11 + 5 * Math.min(1, d))), side = D.side(), w = Math.min(4.6, h - 2.1), off = side * (h - w - 0.4);
        ramps.push({ s: a, len: wide > 13 ? 12 : len, off, w, h: wide > 13 ? 2.2 : 1.8 }); const g = a + (wide > 13 ? 12 : len);
        gaps.push({ s0: g, s1: g + wide, plank: -side * (h - 1.75), off }); busy.push([a - 26, g + wide + 34]);
        for (const k of [-1, 1]) put.push(['cone', a - 9, -side * (h - 3.6) + k * 0.8]);
        go(even(34 + 12 + wide + 34), 0); curve(R); continue;
      }
      if (!P.sea && D.r() < 0.45 && s > from + 40 && s < end - 190) { // rampa solta ou plataforma
        const a = s + 24, deck = kind === 'cais' && D.r() < 0.6, side = D.side();
        if (deck) { const len = D.int(50, 80); ramps.push({ s: a, len: 12, off: side * (h - 4.4), w: 2.6, h: 2.3, deck: len }); busy.push([a - 14, a + 6], [a + len + 6, a + len + 40]); for (let k = 0; k < 9; k++) pieces.push([a + 16 + k * 5, side * (h - 4.4)]); go(even(len + 60), 0); }
        else { ramps.push({ s: a, len: 10, off: D.to(-1, 1) * (h - 5), w: 3.2, h: 1.7 }); busy.push([a - 20, a + 44]); go(80, 0); }
        continue;
      }
      if (D.r() < 0.4) go(even(D.to(50, 110 - 30 * Math.min(1, d))), 0); else curve(R);
    }
    if (kind === 'cais') for (let c = from + 110; c < s - 90; c += D.int(170, 260)) if (free(c - 14, c + 14)) cranes.push(even(c));
    const name = D.of(NAMES[kind].filter((n) => zones[zones.length - 1]?.name !== n));
    zones.push({ to: s, kind, name, half: h, ...(kind === 'dunas' ? { wave: 0.8 + 0.2 * Math.min(1, d) } : {}) });
  }
  curve(90); while (s % 2 || s - zones[zones.length - 1].to < 200) go(60, 0);
  zones.push({ to: 1e9, kind: 'farol', name: 'Farol', half: HALF.farol });
  const L = s, half = (/** @type {number} */ x) => (zones.find((z) => x < z.to) || zones[0]).half, kindAt = (/** @type {number} */ x) => (zones.find((z) => x < z.to) || zones[0]).kind;

  // ---- entregas ----
  const spot = (/** @type {number} */ at) => { let x = Math.round(at); while (!free(x - 10, x + 10) && x < L - 60) x += 6; const w = half(x) - 3.4; busy.push([x - 15, x + 15]); return { s: x, off: Math.round(D.to(-1, 1) * Math.min(5, w) * 10) / 10 }; };
  const last = { s: L - 22, off: 0 }, mk = (/** @type {string[]} */ c, /** @type {any} */ from, /** @type {any} */ to, /** @type {object} */ more = {}) => ({ id: c[0], name: c[1], emoji: c[2], from, to, place: to === last ? 'farol' : D.of(SPOTS), ...more });
  const lamp = ['lampada', 'Lâmpada do farol', '💡'], jobs = /** @type {Course['jobs']} */ ([]);
  if (o.mission === 'fragil') jobs.push(mk(D.of(FRAGILE), spot(100), last, { soft: 1.5 }));
  else {
    const n = o.mission === 'resgate' ? 5 : Math.max(2, Math.min(4, Math.round(L / 1150))), pool = (o.mission === 'resgate' ? PEOPLE : o.mission === 'pesada' ? HEAVY : CARGO).slice(), seg = (L - 60) / n;
    for (let i = 0; i < n; i++) { const c = i === n - 1 ? lamp : pool.splice(D.int(0, pool.length - 1), 1)[0], a = spot(Math.max(i * seg + (i ? 50 : 95), i ? jobs[i - 1].to.s + 34 : 0)); jobs.push(mk(c, a, i === n - 1 ? last : spot(Math.max(a.s + 90, (i + 1) * seg - 60)), o.mission === 'pesada' ? { heavy: true } : {})); }
  }

  // ---- obstáculos ----
  const gap = 54 - 24 * Math.min(1.2, d);
  let solid = 0;
  for (let x = 170; x < L - 90; x += gap * D.to(0.75, 1.3)) {
    if (!free(x - 6, x + 6)) continue;
    const k = kindAt(x), h = half(x), side = D.side(), roll = D.r(), hard = x - solid > 44 && kindAt(x - 8) === k && kindAt(x + 8) === k, moving = d > 0.12 && D.r() < 0.12 + 0.18 * d, w = D.to(0.7, 1.1 + 0.5 * d), ph = D.to(0, 6);
    if (moving) { put.push([PLACE[k].open ? 'mato' : 'rolo', x, 0, 90, { amp: h - 1.6, w, ph }]); continue; }
    if (k === 'dunas' || k === 'salina') {
      if (hard && roll < 0.65) { solid = x; const n = d > 0.5 ? 3 : 2, a = D.to(-h + 2, -h + 6); for (let i = 0; i < n; i++) put.push(['pedra', x + D.to(-3, 3), a + i * D.to(8.4, 9.4), D.int(0, 90)]); } else for (let i = 0; i < 3; i++) put.push([D.of(['caixa', 'barril']), x + D.to(-1, 1), side * (2 + i * 1.5) + D.to(-1, 4)]);
    } else if (k === 'cais') {
      if (hard && roll < 0.4) { solid = x; put.push(['container', x, side * D.to(4.6, 5.8), D.int(-5, 5)]); if (d > 0.3) put.push(['barril', x + 9, side * 2.2]); } else for (let i = 0; i < 3; i++) put.push([D.of(['caixa', 'barril', 'caixa']), x + D.to(-1, 1), side * (0.4 + i * 2)]);
    } else if (k === 'patio') {
      if (hard && roll < 0.35) { solid = x; for (const q of [-1, 1]) put.push(['container', x + q * 3, q * D.to(6.6, 8.2), D.int(-9, 9)]); } else if (hard && roll < 0.65) { solid = x; put.push(['container', x, D.to(-4, 4), 90 + D.int(-5, 5)]); } else for (let i = 0; i < 4; i++) put.push([D.of(['caixa', 'barril']), x + D.to(-1.5, 1.5), side * (i * 2 - 1) + D.to(-1, 1)]);
    } else if (k === 'farol') put.push(['caixa', x, side * D.to(2, 6)]);
    else { put.push([D.of(['caixa', 'barril']), x, side * D.to(0.5, h - 2.2)]); if (d > 0.45 && roll < 0.5) put.push(['caixa', x + 11, -side * D.to(0.8, h - 2.2)]); }
  }

  // ---- peças: fileiras que mostram o caminho livre ----
  for (let x = 70; x < L - 60; x += D.to(95, 165)) {
    const h = half(x) - 2.6; let off = D.to(-1, 1) * Math.min(h, 7);
    for (let t = 0; t < 8 && put.some((p) => p[1] > x - 6 && p[1] < x + 34 && !p[4] && Math.abs(p[2] - off) < (p[0] === 'container' ? 4.4 : 2.4)); t++) off = D.to(-1, 1) * Math.min(h, 8);
    const bend = D.to(-0.6, 0.6);
    for (let i = 0; i < 6; i++) {
      const at = x + i * 5, o2 = Math.max(-half(at) + 1.4, Math.min(half(at) - 1.4, off + Math.sin(i / 2) * bend));
      if (gaps.some((g) => at > g.s0 - 14 && at < g.s1 + 3) || ramps.some((r) => at > r.s - 1 && at < r.s + r.len + (r.deck || 0) + 1 && Math.abs(o2 - r.off) < r.w + 1.2) || put.some((p) => !p[4] && Math.abs(p[1] - at) < 3.6 && Math.abs(p[2] - o2) < 3.4)) continue;
      pieces.push([at, Math.round(o2 * 10) / 10]);
    }
  }
  return { bends, zones, ramps, gaps, jobs, put, cranes, pieces, look: o.look, wind: o.wind };
}
/** Comprimento de um percurso. @param {Course} c */
export const lengthOf = (c) => c.bends.reduce((a, b) => a + b[0], 0);
/** O mesmo percurso visto no espelho. @param {Course} c @returns {Course} */
export function mirror(c) {
  const spot = (/** @type {import('./world.js').Spot} */ p) => ({ s: p.s, off: -p.off || 0 });
  return { ...c, bends: c.bends.map(([l, g]) => [l, -g || 0]), ramps: c.ramps.map((r) => ({ ...r, off: -r.off })), gaps: c.gaps.map((g) => ({ ...g, plank: -g.plank, off: -g.off })), jobs: c.jobs.map((j) => ({ ...j, from: spot(j.from), to: spot(j.to) })), put: c.put.map(([k, s, o, a, m]) => [k, s, -o, a ? -a : a, m]), pieces: (c.pieces || []).map(([s, o]) => [s, -o]) };
}
/** Tempestade para um percurso. n: dificuldade, de 0 a 1. @param {number} len @param {number} n @param {Mission} mission @returns {Rules} */
function rules(len, n, mission) {
  const boss = mission === 'chefe' ? 1 : 0;
  return { v0: 13.5 + 5.4 * n + boss * 0.5, v1: 16.5 + 5.8 * n + boss * 0.7, gap: 150 - 36 * n, max: (170 - 52 * n) * (boss ? 0.88 : 1), soft: 0.55 + 0.65 * n, par: Math.round(len / (23.2 + 3.6 * n)) + 3 };
}
export const COUNT = REGIONS.length * 10;
/** Fase n da campanha (0 a 79). forte: segunda volta, espelhada e com a tempestade mais rápida. @param {number} n @param {boolean} [forte] @returns {Stage} */
export function stage(n, forte = false) {
  const region = Math.floor(n / 10), i = n % 10, R = REGIONS[region], k = n / (COUNT - 1), mission = MISSIONS[region][i], length = 2600 + region * 230 + i * 150 + (i === 9 ? 800 : 0);
  let course = build(9100 + n * 37, { length, kinds: R.kinds, hard: k * 0.95 + (forte ? 0.3 : 0), mission, look: forte && R.look === 'tarde' ? 'rubro' : R.look, wind: Math.min(1, R.wind * (0.6 + i * 0.05) + (forte && R.wind ? 0.15 : 0)) });
  // o nome da fase promete uma carga: é ela que aparece
  const said = CARRIES[R.names[i]], own = said && [...FRAGILE, ...HEAVY].find((c) => c[0] === said);
  if (own && !course.jobs.some((j) => j.id === own[0])) course.jobs[0] = { ...course.jobs[0], id: own[0], name: own[1], emoji: own[2] };
  if (forte) course = mirror(course);
  return { id: `${forte ? 'f' : ''}${region + 1}-${i + 1}`, title: R.names[i], region, mission, course, rules: rules(lengthOf(course), Math.min(1.25, k + (forte ? 0.2 : 0)), mission), bonus: forte ? 1.5 : 1 };
}
/** Desafio do dia: um percurso por data, igual para todo mundo. @param {string} day aaaa-mm-dd @returns {Stage} */
export function daily(day) {
  let h = 7; for (const c of day) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const D = dice(h), R = D.of(REGIONS), bag = /** @type {Place[]} */ (['dunas', 'cais', 'patio', 'quebramar', 'ponte', 'salina']), kinds = Array.from({ length: 4 }, () => bag.splice(D.int(0, bag.length - 1), 1)[0]), // sorteio próprio: igual em todo navegador
    mission = D.of(MISSION.slice(0, 9));
  const course = build(h, { length: 3200, kinds, hard: 0.5, mission, look: R.look, wind: D.r() < 0.5 ? 0.4 : 0 });
  return { id: `dia-${day}`, title: 'Desafio do dia', region: -1, mission, course, rules: rules(lengthOf(course), 0.45, mission), bonus: 2 };
}
/** Maratona: um farol atrás do outro, cada vez mais apertado. @param {number} n farol, a partir de 0 @param {number} seed @returns {Stage} */
export function marathon(n, seed) {
  const D = dice(seed + n * 101), k = Math.min(1.25, 0.1 + n * 0.09), R = REGIONS[n % REGIONS.length], course = build(seed + n * 101, { length: 1700, kinds: R.kinds, hard: k, mission: 'cargas', look: R.look, wind: R.wind * 0.8 });
  return { id: `maratona-${n}`, title: `Farol ${n + 1}`, region: -1, mission: 'cargas', course: D.r() < 0.5 ? mirror(course) : course, rules: rules(lengthOf(course), k, 'cargas'), bonus: 1 + n * 0.1 };
}
/** Dificuldade escolhida no menu, por cima da fase. @param {Rules} r @param {import('./sim.js').Level} level @returns {Rules} */
export function ease(r, level) {
  const [v, room, soft] = { facil: [0.84, 1.2, 0.6], normal: [1, 1, 1], dificil: [1.08, 0.85, 1.2] }[level];
  return { ...r, v0: r.v0 * v, v1: r.v1 * v, gap: r.gap * room, max: r.max * room, soft: r.soft * soft };
}
