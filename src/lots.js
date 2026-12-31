// lots.js — o pátio de cada fábrica e comércio: vagas de carro à direita e, à esquerda,
// duas faixas de caminhão no estilo drive-thru: entra de frente, para e sai de frente. Medidas em células, a partir do centro do prédio (x para o
// leste, y para o sul); a rua de entrada fica em (0, 1).
// Pátio fundo (`b.deep`): ocupa também a fileira de trás e tem dois portões para a rua, a entrada
// à direita e a saída à esquerda. Os portões ficam no eixo das células da frente, alinhados com as ruas.
// Sem espaço atrás, o prédio usa o pátio compacto, com os mesmos dois portões. As medidas do compacto estão escritas ao contrário e são espelhadas em `place`.

/** Vagas de carro (centro de cada uma), de frente para o prédio. */
export const SPOTS = [-0.56, -0.84, -1.12, -1.4].map((x) => ({ x, y: 0.12 }));
/** Faixas de carga: onde o meio do caminhão para, virado para a saída. */
export const DOCKS = [{ x: 0.77, y: -0.14 }, { x: 0.95, y: 0.175 }];
/** O mesmo no pátio fundo, com os caminhões virados para o oeste. */
export const GATES = { in: 0, out: -1 };
const DEEP = { spots: [0.72, 0.93, 1.14, 1.35].map((x) => ({ x, y: -0.3 })), docks: [{ x: -0.5, y: -0.5 }, { x: -0.62, y: -0.17 }], rig: -1, lane: 0.22 };
/** Onde para o cavalo da carreta: o baú ocupa a faixa toda. */
const RIG_X = 1.3;
/** Faixa de manobra. */
export const LANE = 0.44;

/** Carreta: o cavalo puxa o baú por um pino (`pin` atrás do meio do cavalo); `rear` = do pino até o fim do baú, `axle` = até as rodas. */
export const RIG = { pin: 0.04, rear: 0.76, axle: 0.6 };

/** Tempo de um turno na fábrica e de uma compra, em segundos. */
export const SHIFT = 20;
export const SHOPPING = 4;
/** Segundos por caixa ao carregar ou descarregar. */
export const PER_CRATE = 0.3;
/** Cargas por segundo que cada trabalhador produz. */
export const WORK_RATE = 0.15;

const LOT_SPEED = 1.35;

/**
 * Manobra no pátio: uma lista de pontos; `back` = de ré.
 * @typedef {{ x: number, y: number, back?: boolean }} Move
 */
/** @param {{ x: number, y: number }} b @param {Move[]} pts @returns {Move[]} */
const place = (b, pts) => pts.map((p) => ({ ...p, x: b.x + 0.5 + (/** @type {any} */ (b).deep ? p.x : -p.x), y: b.y + 0.5 + p.y }));

/** Da rua até passar pelo portão de entrada. @param {any} b @param {{ x: number, y: number } | undefined} at @returns {[number, number][]} */
function throughGate(b, at) {
  if (!at) return [[0, 1], [GATES.in, 0.72]];
  const x = at.x - b.x - 0.5, y = at.y - b.y - 0.5;
  return y > 1.25 || Math.abs(x - GATES.in) < 0.12 ? [[x, y], [GATES.in, 0.72]] : [[x, y], [GATES.in, y]];
}
/** @param {any} b @param {number} i @param {{ x: number, y: number }} [at] onde o carro está agora */
export const parkIn = (b, i, at) => b.deep ? place(b, round([...throughGate(b, at), [GATES.in, DEEP.lane], [DEEP.spots[i].x, DEEP.lane], [DEEP.spots[i].x, DEEP.spots[i].y]], 0.3)) : place(b, [{ x: 0, y: LANE }, { x: SPOTS[i].x, y: LANE }, SPOTS[i]]);
/** Do portão de saída até a rua. @param {Way} way @param {boolean} [rig] @returns {[number, number][]} */
const street = (way, rig = false) => (way === 'sul' ? [[GATES.out, 0.85]] : rig ? [[GATES.out - 0.06, 1.14], [-0.1, 1.14]] : [[GATES.out, 1], [-0.1, 1]]);
/** As medidas do pátio compacto são escritas ao contrário. @param {[number, number][]} pts @returns {[number, number][]} */
const flip = (pts) => pts.map(([x, y]) => [-x, y]);
/** @param {any} b @param {number} i @param {Way} [way] */
export const parkOut = (b, i, way = 'volta') => b.deep ? [...place(b, [{ x: DEEP.spots[i].x, y: DEEP.lane, back: true }]), ...place(b, round(way !== 'volta' ? [[DEEP.spots[i].x, DEEP.lane], [GATES.out, DEEP.lane], ...street(way)] : [[DEEP.spots[i].x, DEEP.lane], [GATES.in, DEEP.lane], [GATES.in, 0.9]], 0.14))] : place(b, [{ x: SPOTS[i].x, y: LANE, back: true }, { x: 0, y: LANE }, { x: 0, y: 1 }]);
/** Arredonda as esquinas do trajeto com raio `r`; o primeiro ponto é onde o veículo já está. @param {[number, number][]} pts @param {number} r @returns {Move[]} */
function round(pts, r) {
  /** @type {Move[]} */
  const out = [];
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = pts[i], n = pts[i + 1];
    if (!n) { out.push({ x, y }); break; }
    const [px, py] = pts[i - 1], a = Math.hypot(x - px, y - py), c = Math.hypot(n[0] - x, n[1] - y), q = Math.min(r, a / 2 + (i === 1 ? a / 2 : 0), c / 2 + (i === pts.length - 2 ? c / 2 : 0));
    const ax = x - ((x - px) / a) * q, ay = y - ((y - py) / a) * q, cx = x + ((n[0] - x) / c) * q, cy = y + ((n[1] - y) / c) * q;
    for (let k = 0; k <= 8; k++) { const t = k / 8, u = 1 - t; out.push({ x: u * u * ax + 2 * u * t * x + t * t * cx, y: u * u * ay + 2 * u * t * y + t * t * cy }); }
  }
  return out;
}
const stopX = (/** @type {number} */ i, /** @type {boolean | undefined} */ rig) => (rig ? RIG_X : DOCKS[i].x);
/** Lugar onde o caminhão para. @param {any} b @param {number} i @param {boolean} [rig] */
const stopAt = (b, i, rig) => (b.deep ? { x: rig ? DEEP.rig : DEEP.docks[i].x, y: DEEP.docks[i].y } : { x: stopX(i, rig), y: DOCKS[i].y });
/** Na faixa o caminhão fica sempre virado para o oeste, o lado da saída. */
const FACING = Math.PI;
/** Entra pela rua da frente e para ao lado da plataforma. @param {any} b @param {number} i @param {boolean} [rig] @param {{ x: number, y: number }} [at] onde ele está agora */
export const dockIn = (b, i, rig, at) => b.deep ? place(b, round([...throughGate(b, at), ...(rig ? /** @type {[number, number][]} */ ([[GATES.in, 0.35], [0.12, -0.05], [0.12, DEEP.docks[i].y]]) : /** @type {[number, number][]} */ ([[GATES.in, 0.3], [0.08, 0], [0.08, DEEP.docks[i].y]])), [stopAt(b, i, rig).x, DEEP.docks[i].y]], 0.42)) : place(b, round([...flip(throughGate(b, at)), [0.17, 0.36], [rig ? 0.28 : 0.19, DOCKS[i].y], [stopX(i, rig), DOCKS[i].y]], 0.48));
/**
 * Sai sempre para a frente, pelo portão da esquerda: `sul` = direto na rua que passa nele, `acesso` = pelo acesso
 * próprio até a rua da entrada. `volta` = portão fechado, contorna e sai por onde entrou.
 * @typedef {'sul' | 'acesso' | 'volta'} Way
 */
/** @param {any} b @param {number} i @param {Way} way @param {boolean} [rig] */
export function dockOut(b, i, way, rig) {
  if (b.deep) {
    const s = stopAt(b, i, rig), out = rig ? GATES.in + 0.09 : GATES.in, far = rig ? -1.27 : i ? -1.12 : -1.22;
    return place(b, round(way !== 'volta' ? [[s.x, s.y], [far, s.y], [far, 0.1], [GATES.out, 0.45], ...street(way, rig)] : [[s.x, s.y], [far, s.y], [far, DEEP.lane], [out, DEEP.lane], [out, 0.9]], 0.24));
  }
  const x = stopX(i, rig), { y } = DOCKS[i], far = rig ? 1.42 : i ? 1.2 : 1.42;
  if (way !== 'volta') return place(b, round([[x, y], [far, y], [far, 0.5], ...(way === 'sul' ? /** @type {[number, number][]} */ ([[1.02, 1.1]]) : flip(street(way, rig)))], 0.24));
  return place(b, round([[x, y], i ? [1.3, 0.28] : [1.42, y], [i ? 1.3 : 1.42, 0.5], [0, 0.5], [0, 1]], 0.3));
}
/** A rua de cada saída. @param {any} b @param {Way} way */
export const exitCell = (b, way) => (way === 'sul' ? { x: b.x - 1, y: b.y + 1 } : b.entrance);
/** Caminhão já parado na faixa. @param {any} v @param {any} b @param {number} i */
export function setAtDock(v, b, i) {
  const [p] = place(b, [stopAt(b, i, v.rig)]), a = FACING;
  Object.assign(v, { x: p.x, y: p.y, angle: a, tow: a, speed: 0 });
  v.wheel = wheelOf(v);
}

/** Onde estão as rodas do baú. @param {any} v */
const wheelOf = (v) => ({ x: v.x - Math.cos(v.angle) * RIG.pin - Math.cos(v.tow) * RIG.axle, y: v.y - Math.sin(v.angle) * RIG.pin - Math.sin(v.tow) * RIG.axle });
/** O baú segue o cavalo: as rodas de trás são arrastadas na direção do pino. @param {any} v */
export function pull(v) {
  const hx = v.x - Math.cos(v.angle) * RIG.pin, hy = v.y - Math.sin(v.angle) * RIG.pin;
  v.tow = Math.atan2(hy - v.wheel.y, hx - v.wheel.x);
  v.wheel = wheelOf(v);
}
/** Retângulos de um veículo: [x, y, ângulo, meio comprimento, meia largura]. @param {any} v @param {number} [x] @param {number} [y] @param {number} [a] @returns {number[][]} */
export function boxesOf(v, x = v.x, y = v.y, a = v.angle) {
  if (v.kind === 'car') return [[x, y, a, 0.19, 0.09]];
  if (!v.rig) return [[x, y, a, 0.31, 0.112]];
  const px = x - Math.cos(a) * RIG.pin, py = y - Math.sin(a) * RIG.pin;
  return [[x, y, a, 0.15, 0.11], [px - Math.cos(v.tow) * 0.35, py - Math.sin(v.tow) * 0.35, v.tow, 0.41, 0.115]];
}
/** Quanto dois retângulos se sobrepõem (negativo = folga). @param {number[]} a @param {number[]} b */
export function overlap(a, b) {
  let least = Infinity;
  for (const q of [a, b]) for (const t of [q[2], q[2] + Math.PI / 2]) {
    const ux = Math.cos(t), uy = Math.sin(t), r = (/** @type {number[]} */ k) => Math.abs(Math.cos(k[2] - t)) * k[3] + Math.abs(Math.sin(k[2] - t)) * k[4];
    least = Math.min(least, r(a) + r(b) - Math.abs((b[0] - a[0]) * ux + (b[1] - a[1]) * uy));
  }
  return least;
}
/** Vai encostar em alguém do mesmo pátio logo adiante na manobra? @param {any} v @param {any[]} others */
export function aboutToHit(v, others) {
  const near = others.filter((o) => o !== v && o.lot === v.lot && Math.hypot(o.x - v.x, o.y - v.y) < 1.5);
  if (!near.length) return false;
  let x = v.x, y = v.y, gone = 0;
  const now = near.map((o) => { const bs = boxesOf(o); return { bs, k: Math.max(...bs.map((b) => overlap(boxesOf(v)[0], b))) }; });
  for (const m of v.moves) {
    const d = Math.hypot(m.x - x, m.y - y);
    if (d < 0.001) continue;
    const a = Math.atan2(m.y - y, m.x - x) + (m.back ? Math.PI : 0), n = Math.ceil(d / 0.1), fx = x, fy = y;
    for (let i = 1; i <= n && gone + (d * (i - 1)) / n <= 0.4; i++) {
      const me = boxesOf(v, fx + ((m.x - fx) * i) / n, fy + ((m.y - fy) * i) / n, a)[0];
      for (const o of now) for (const b of o.bs) { const k = overlap(me, b); if (k > 0 && k > o.k + 0.01) return true; } // quem já está encostado pode se afastar
    }
    x = m.x; y = m.y; gone += d;
    if (gone > 0.4) break;
  }
  return false;
}
/** Alguém ocupa a passagem do portão de entrada, ou está saindo por ele? @param {any} b @param {any[]} others @param {any} me */
export const gateBusy = (b, others, me) => others.some((v) => v !== me && v.lot === b && v.moves.length && ((v.state === 'LEAVING' && (v.way === 'volta' || (v.kind === 'car' && v.x - b.x - 0.5 > 0)))
  || [v, ...(v.rig ? [v.wheel] : [])].some((p) => p.y - b.y - 0.5 > 0.12 && Math.abs(p.x - b.x - 0.5 - GATES.in) < 0.45)));
/** Segue a manobra devagar. Devolve true quando terminou. @param {any} v @param {number} dt */
export function maneuver(v, dt) {
  const pace = v.lot?.deep ? LOT_SPEED * 1.4 : LOT_SPEED; // o pátio fundo é maior: anda um pouco mais rápido
  let left = pace * dt;
  while (v.moves.length && left > 0) {
    const m = v.moves[0], dx = m.x - v.x, dy = m.y - v.y, d = Math.hypot(dx, dy);
    if (d > 0.001) {
      const want = Math.atan2(dy, dx) + (m.back ? Math.PI : 0);
      let diff = (want - v.angle) % (Math.PI * 2);
      if (diff > Math.PI) diff -= Math.PI * 2; else if (diff < -Math.PI) diff += Math.PI * 2;
      v.angle += diff * Math.min(1, dt * (v.kind === 'truck' ? 16 : 9) * (pace / LOT_SPEED));
    }
    if (d <= left) { v.x = m.x; v.y = m.y; left -= d; v.moves.shift(); } else { v.x += (dx / d) * left; v.y += (dy / d) * left; left = 0; }
  }
  if (v.rig) {
    pull(v);
    if (v.state === 'DOCKING') { v.tow += Math.atan2(Math.sin(v.angle - v.tow), Math.cos(v.angle - v.tow)) * Math.min(1, dt * 5); v.wheel = wheelOf(v); } // o baú alinha com a faixa
    if (!v.moves.length && v.state === 'DOCKING') { v.angle = v.tow = FACING; v.wheel = wheelOf(v); }
  }
  v.speed = v.moves.length ? pace : 0;
  return !v.moves.length;
}

/** Primeira vaga livre, ou -1. @param {any[]} list veículos @param {any} b @param {number} n quantas existem */
export function freePlace(list, b, n) {
  const used = new Set();
  for (const v of list) if (v.lot === b) used.add(v.spot);
  for (let i = 0; i < n; i++) if (!used.has(i)) return i;
  return -1;
}
