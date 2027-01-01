// city3d.js — a cidade em 3D: terreno com rios, ruas com calçada e faixas, pontes,
// viadutos, prédios, trânsito, dia e noite. Só lê o estado do jogo; nunca muda regra.
import * as THREE from 'three';
import { stage, look, land, waterMat, many, wipe, drawn } from '../comum/cena.js';
import { COLS, ROWS } from './config.js';
import { game, mulberry32, works } from './state.js';
import { cellKey, isWater, isInside, underExpress, onYard } from './grid.js';
import { cam, view, focal, pitch, freeCenter } from './camera.js';
import { eventOn, incidentEdge } from './events.js';
import { ui, trees, plantTrees, mapKey, occupiedCells, heatColor, smoke } from './render.js';
import { curveOf, along, nearest, expressY, EXPRESS } from './express.js';
import { roadHalf, ringOf, stopSpot, clearOfRoads, expressEnds } from './roads.js';
import { highland, isSC } from './sc.js';
import { RIG, GATES } from './lots.js';
import { exitOpen } from './vehicles.js';
import { looks } from './prizes.js';
import * as M from './city-models.js';
import * as Y from './city-yards.js';
import { early, tight } from './city-stages.js';

const DAY = look({ top: 0x6ea8dc, mid: 0xbcd6e8, low: 0xe8e4d0, hill: 0x8fae88, fog: 0xc6d6d4, far: 0.0012, sun: 0xfff0d2, sunK: 3.3, amb: 1.35, env: 0.55, expo: 1.08, tint: [1.02, 1, 0.97], shade: [0.96, 0.99, 1.06], sat: 1.16 });
const NIGHT = look({ top: 0x0c1630, mid: 0x1c2c50, low: 0x34406a, hill: 0x18223a, fog: 0x141e38, far: 0.0014, sun: 0xb8c8f4, sunK: 1.25, amb: 1.15, env: 0.34, expo: 1.2, tint: [1.04, 1, 0.98], shade: [0.97, 0.99, 1.08], sat: 0.96, night: true });
/** A noite com o reflexo do céu do dia: por isso ele entra bem mais fraco. */
const DARK = { ...NIGHT, env: 0.1 };
const SEA = [{ deep: 0x1c78a8, shallow: 0x58c0d0, sky: 0xb4dcf0 }, { deep: 0x143250, shallow: 0x28607c, sky: 0x34527c }];
const WATER_Y = -0.13, DECK = 0.16;

const wet = (/** @type {number} */ x, /** @type {number} */ y) => (isWater(Math.min(COLS - 1, Math.max(0, x)), Math.min(ROWS - 1, Math.max(0, y))) ? 1 : 0);
/** Quanto de água há em volta do ponto (0 a 1), suave entre as células. @param {number} x @param {number} y */
export function wetness(x, y) {
  const i = Math.floor(x - 0.5), j = Math.floor(y - 0.5), u = x - 0.5 - i, v = y - 0.5 - j;
  return (wet(i, j) * (1 - u) + wet(i + 1, j) * u) * (1 - v) + (wet(i, j + 1) * (1 - u) + wet(i + 1, j + 1) * u) * v;
}
/** Altura do asfalto: nas pontes ele sobe por cima da água. @param {number} x @param {number} y */
export const roadY = (x, y) => wetness(x, y) * DECK;
export { expressY };

/** @type {Record<number, number[]>} */ const circles = {};
/** Pontos do círculo de n lados, calculados uma vez. @param {number} n */
const circle = (n) => (circles[n] ||= Array.from({ length: n + 1 }, (_, i) => [Math.cos((i / n) * Math.PI * 2), Math.sin((i / n) * Math.PI * 2)]).flat());

/** Junta quadriláteros coloridos numa malha só. @param {(x: number, z: number) => number} [H] altura do piso, somada em cada ponto */
function sheet(H) {
  /** @type {number[]} */ const P = [];
  /** @type {number[]} */ const C = [];
  const col = new THREE.Color();
  /** @type {string | number | null} */ let last = null;
  /** @param {number[]} a @param {number[]} b @param {number[]} c @param {number[]} d @param {string | number} color */
  const quad = (a, b, c, d, color) => {
    if (last !== color) col.set((last = color));
    const w = H && S.wet, [r, g, l] = [col.r, col.g, col.b], ya = a[1] + (w ? H(a[0], a[2]) : 0), yb = b[1] + (w ? H(b[0], b[2]) : 0), yc = c[1] + (w ? H(c[0], c[2]) : 0), yd = d[1] + (w ? H(d[0], d[2]) : 0);
    P.push(a[0], ya, a[2], b[0], yb, b[2], c[0], yc, c[2], a[0], ya, a[2], c[0], yc, c[2], d[0], yd, d[2]); C.push(r, g, l, r, g, l, r, g, l, r, g, l, r, g, l, r, g, l);
  };
  const S = {
    /** Perto da água? Longe dela o piso é plano e a conta da altura é dispensada. */
    wet: true,
    quad,
    /** Faixa deitada entre dois pontos. @param {number} ax @param {number} ay @param {number} az @param {number} bx @param {number} by @param {number} bz @param {number} w meia largura @param {string | number} color @param {number} [off] deslocada para a direita */
    strip(ax, ay, az, bx, by, bz, w, color, off = 0) {
      const l = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l, nz = (bx - ax) / l, p = off + w, q = off - w;
      quad([ax + nx * q, ay, az + nz * q], [ax + nx * p, ay, az + nz * p], [bx + nx * p, by, bz + nz * p], [bx + nx * q, by, bz + nz * q], color);
    },
    /** Viga com lados (tabuleiro, mureta). @param {number[]} a @param {number[]} b @param {number} w @param {number} up @param {number} down @param {string | number} color @param {number} [off] */
    beam(a, b, w, up, down, color, off = 0) {
      const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = -(b[2] - a[2]) / l, nz = (b[0] - a[0]) / l;
      const at = (/** @type {number[]} */ p, /** @type {number} */ s, /** @type {number} */ y) => [p[0] + nx * (off + s), p[1] + y, p[2] + nz * (off + s)];
      quad(at(a, -w, up), at(a, w, up), at(b, w, up), at(b, -w, up), color);
      quad(at(a, w, up), at(a, w, -down), at(b, w, -down), at(b, w, up), color);
      quad(at(a, -w, -down), at(a, -w, up), at(b, -w, up), at(b, -w, -down), color);
    },
    /** @param {number} x @param {number} y @param {number} z @param {number} r @param {string | number} color @param {number} [n] */
    disc(x, y, z, r, color, n = 16) {
      col.set((last = color));
      const c = circle(n), w = H && S.wet; let X = x + r, Z = z, Y = y + (w ? H(X, Z) : 0); const mid = y + (w ? H(x, z) : 0);
      for (let i = 1; i <= n; i++) { const X1 = x + c[i * 2] * r, Z1 = z + c[i * 2 + 1] * r, Y1 = y + (w ? H(X1, Z1) : 0); P.push(x, mid, z, X1, Y1, Z1, X, Y, Z); C.push(col.r, col.g, col.b, col.r, col.g, col.b, col.r, col.g, col.b); X = X1; Z = Z1; Y = Y1; }
    },
    geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); return g; },
  };
  return S;
}

/** @param {HTMLCanvasElement} canvas @param {number} quality */
export function createCity(canvas, quality) {
  const S = stage(canvas, { sun: [-0.5, 0.95, 0.42], quality, far: 700 }), { scene, camera } = S;
  S.renderer.info.autoReset = false;
  const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02 });
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.15 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x3f6076, roughness: 0.2, metalness: 0.35, emissive: 0xffc46a, emissiveIntensity: 0 });
  const roadMat = (/** @type {number} */ k) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -k });
  const glow = drawn(64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,220,150,1)'); g.addColorStop(0.4, 'rgba(255,190,100,.35)'); g.addColorStop(1, 'rgba(255,170,80,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  const poolMat = new THREE.MeshBasicMaterial({ map: glow, transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 });

  const dummy = new THREE.Object3D(), tone = new THREE.Color();
  /** Lista de cópias refeita a cada quadro, que cresce quando precisa. @param {THREE.BufferGeometry} g @param {THREE.Material} mat @param {boolean} [cast] */
  function crowd(g, mat, cast = true) {
    let cap = 32, n = 0; const make = () => { const m = new THREE.InstancedMesh(g, mat, cap); m.castShadow = cast; m.receiveShadow = cast; m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, tone.set(0xffffff)); scene.add(m); return m; };
    let mesh = make();
    return {
      begin() { n = 0; },
      /** @param {number} x @param {number} y @param {number} z @param {number} [a] @param {number} [k] @param {string | number} [c] @param {number} [pitchA] */
      put(x, y, z, a = 0, k = 1, c = 0xffffff, pitchA = 0) {
        if (n >= cap) { cap *= 2; const old = mesh; mesh = make(); mesh.instanceMatrix.array.set(old.instanceMatrix.array); /** @type {THREE.InstancedBufferAttribute} */ (mesh.instanceColor).array.set(/** @type {THREE.InstancedBufferAttribute} */ (old.instanceColor).array); scene.remove(old); old.dispose(); }
        dummy.position.set(x, y, z); dummy.rotation.set(0, a, pitchA, 'YXZ'); dummy.scale.setScalar(Math.max(0.001, k)); dummy.updateMatrix(); mesh.setMatrixAt(n, dummy.matrix); mesh.setColorAt(n, tone.set(c)); n++;
      },
      end() { mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true; /** @type {THREE.InstancedBufferAttribute} */ (mesh.instanceColor).needsUpdate = true; },
    };
  }
  const pair = (/** @type {{ body: THREE.BufferGeometry, glass: THREE.BufferGeometry }} */ g) => { const b = crowd(g.body, solid), w = crowd(g.glass, glass, false); return { begin() { b.begin(); w.begin(); }, end() { b.end(); w.end(); }, put(/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ k, /** @type {string | number} */ c) { b.put(x, 0, z, 0, k, c); w.put(x, 0, z, 0, k); } }; };
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const lampMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const T = {
    car: crowd(M.car(), paint), truck: crowd(M.truck(), paint), farmTruck: crowd(M.truck(0x4d9a2c), paint), depotTruck: crowd(M.truck(0x2563eb), paint), tractor: crowd(M.tractor(), paint), trailer: crowd(M.trailer(), paint), bus: crowd(M.bus(), paint),
    crate: crowd(M.crate(), solid), person: crowd(M.person(), solid), stop: crowd(M.stop(), solid), signal: crowd(M.signal(), solid), lamp: crowd(new THREE.IcosahedronGeometry(0.05, 1), lampMat, false),
    island: crowd(M.island(), solid), barrier: crowd(M.barrier(), solid),
    puff: crowd(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.42, depthWrite: false, roughness: 1 }), false),
    beam: crowd(flat, poolMat, false),
  };
  /** Prédios de trabalho por tipo, tamanho do terreno e estágio; cada peça só é montada quando aparece. @type {Map<string, ReturnType<typeof pair>[]>} */
  const built = new Map();
  /** @type {{ begin(): void, end(): void }[]} */ const lists = Object.values(T);
  /** Casa do estágio, na cor de telhado escolhida. @param {number} tier */
  const house = (tier) => { const k = `h${tier}${looks.roofId}`; let p = built.get(k); if (!p) { p = [pair(M.home(tier, looks.roof.map((c) => parseInt(c.slice(1), 16))))]; built.set(k, p); p[0].begin(); lists.push(p[0]); } return p[0]; };
  /** @param {import('./city-stages.js').Name} name @param {any} b */
  const work = (name, b) => {
    const k = `${name}${b.deep ? 'D' : 'C'}${b.lvl}`; let p = built.get(k);
    if (!p) {
      /** @type {any} */ const g = b.deep ? (b.lvl > 1 ? Y[name]() : early(name, b.lvl)) : b.lvl === 1 ? M[name]() : tight(name, b.lvl);
      p = [pair(g), ...(g.more ? [pair(g.more)] : [])]; built.set(k, p); for (const q of p) { q.begin(); lists.push(q); }
    }
    for (const q of p) q.put(b.x + 0.5, b.y + 0.5, b.anim, 0xffffff);
  };

  /** @type {THREE.Group | null} */ let ground = null;
  /** @type {THREE.Group | null} */ let net = null;
  /** @type {THREE.Group | null} */ let green = null;
  /** @type {THREE.LineSegments | null} */ let grid = null;
  let skied = false;
  /** @type {THREE.ShaderMaterial | null} */ let sea = null; const tmp = new THREE.Color();
  let groundKey = '', netKey = -1, greenKey = '', lit = -1, beat = 0, lastGame = /** @type {any} */ (null);
  /** @type {THREE.Group | null} */ let lights = null;

  function buildGround() {
    if (ground) wipe(ground); S.clearFloors();
    ground = new THREE.Group(); scene.add(ground);
    const rnd = mulberry32(77), nz = Array.from({ length: 4096 }, () => rnd());
    const n1 = (/** @type {number} */ x, /** @type {number} */ y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, q = (/** @type {number} */ a, /** @type {number} */ b) => nz[(((a * 57 + b * 131) % 4096) + 4096) % 4096]; const s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v); return (q(i, j) * (1 - s) + q(i + 1, j) * s) * (1 - t) + (q(i, j + 1) * (1 - s) + q(i + 1, j + 1) * s) * t; };
    const bed = (/** @type {number} */ x, /** @type {number} */ y) => { const f = (wetness(x - 0.3, y - 0.3) + wetness(x + 0.3, y - 0.3) + wetness(x - 0.3, y + 0.3) + wetness(x + 0.3, y + 0.3)) / 4 + (n1(x * 1.7, y * 1.7) - 0.5) * 0.14, k = Math.max(0, Math.min(1, (f - 0.4) / 0.4)); return -k * k * (3 - 2 * k) * 0.5; };
    const abroad = (/** @type {number} */ x, /** @type {number} */ y) => Boolean(game.outside?.[Math.floor(y)]?.[Math.floor(x)]);
    const out = (/** @type {number} */ x, /** @type {number} */ y) => Math.max(0, -x, x - COLS, -y, y - ROWS, abroad(x, y) ? 1 : 0), serra = isSC(game.map);
    const grass = [0x86b65c, 0x9cc46a, 0x74a552].map((c) => new THREE.Color(c)), sand = new THREE.Color(0xe2cf9c), mud = new THREE.Color(0x6f7a58), far = new THREE.Color(0x7fa35e), high = new THREE.Color(0xb9b27a);
    const map = drawn(128, (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 128, 128); const r = mulberry32(5); for (let i = 0; i < 900; i++) { c.fillStyle = r() < 0.5 ? 'rgba(90,110,60,.13)' : 'rgba(255,255,220,.2)'; c.fillRect(r() * 128, r() * 128, 1 + r() * 3, 1 + r() * 2); } });
    map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(0.5, 0.5);
    ground.add(land(S, {
      x0: 0, x1: COLS, z0: 0, z1: ROWS, step: COLS > 50 ? 0.36 : 0.25, // o mapa gigante usa malha mais leve
      H: bed, mat: new THREE.MeshStandardMaterial({ map, roughness: 1 }),
      paint(x, z, y, c) {
        const a = n1(x * 0.28, z * 0.28), b = n1(x * 1.3 + 9, z * 1.3);
        c.copy(grass[0]).lerp(grass[1], Math.max(0, a * 1.6 - 0.5)).lerp(grass[2], b * 0.45);
        if (y < -0.005) c.lerp(sand, Math.min(1, -y * 14)).lerp(mud, Math.max(0, Math.min(1, (-y - 0.16) * 5)));
        if (serra && highland(x, z)) c.lerp(high, 0.38);
        const o = out(x, z); if (o > 0) c.lerp(far, 0.5).multiplyScalar(0.84);
      },
    }));
    // água: um plano só, com a cor pela profundidade
    const w = COLS + 56, h = ROWS + 56, g = new THREE.PlaneGeometry(w, h, Math.round(w * (COLS > 50 ? 1.4 : 2)), Math.round(h * (COLS > 50 ? 1.4 : 2))).rotateX(-Math.PI / 2).translate(COLS / 2, WATER_Y, ROWS / 2), p = g.attributes.position, D = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) D[i] = WATER_Y - bed(p.getX(i), p.getZ(i));
    g.setAttribute('depth', new THREE.BufferAttribute(D, 1));
    sea = waterMat(S, { ...SEA[0], fog: DAY.fog }, 0.16); lit = -1; const wm = new THREE.Mesh(g, sea);
    wm.frustumCulled = false; ground.add(wm);
    // mar aberto em volta, para não acabar num quadrado quando se olha de longe
    if (serra) for (const [x0, x1, z0, z1] of [[-28, COLS + 220, -150, -28], [-28, COLS + 220, ROWS + 28, ROWS + 150], [COLS + 28, COLS + 220, -28, ROWS + 28]]) {
      const fg = new THREE.PlaneGeometry(x1 - x0, z1 - z0, Math.round((x1 - x0) / 2), Math.round((z1 - z0) / 2)).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, WATER_Y, (z0 + z1) / 2), q = fg.attributes.position;
      fg.setAttribute('depth', new THREE.BufferAttribute(Float32Array.from({ length: q.count }, (_, i) => WATER_Y - bed(q.getX(i), q.getZ(i))), 1));
      const fm = new THREE.Mesh(fg, wm.material); fm.frustumCulled = false; ground.add(fm);
    }
    // quadriculado da área de obra
    const P = []; for (let y = 2; y < ROWS - 2; y++) for (let x = 1; x < COLS - 1; x++) { if (isWater(x, y) || abroad(x, y)) continue; P.push(x, 0.012, y, x + 1, 0.012, y, x, 0.012, y, x, 0.012, y + 1); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    grid = new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: 0xd8ecc8, transparent: true, opacity: 0.13, depthWrite: false })); grid.frustumCulled = false; ground.add(grid);
    // fora da área de obra: tudo mais escuro (terra e água), com um risco claro no limite
    const Q = /** @type {number[]} */ ([]), L = /** @type {number[]} */ ([]), quad = (/** @type {number[]} */ to, /** @type {number} */ x0, /** @type {number} */ z0, /** @type {number} */ x1, /** @type {number} */ z1, /** @type {number} */ y) => to.push(x0, y, z0, x0, y, z1, x1, y, z0, x1, y, z0, x0, y, z1, x1, y, z1);
    const R0 = 260, xa = 1, xb = COLS - 1, za = 2, zb = ROWS - 2, e = 0.045;
    quad(Q, -R0, -R0, COLS + R0, za, 0.02); quad(Q, -R0, zb, COLS + R0, ROWS + R0, 0.02); quad(Q, -R0, za, xa, zb, 0.02); quad(Q, xb, za, COLS + R0, zb, 0.02);
    for (let y = za; y < zb; y++) for (let x = xa; x < xb; x++) {
      if (!isInside(x, y)) { quad(Q, x, y, x + 1, y + 1, 0.02); continue; }
      if (!isInside(x - 1, y)) quad(L, x - e, y - e, x + e, y + 1 + e, 0.024);
      if (!isInside(x + 1, y)) quad(L, x + 1 - e, y - e, x + 1 + e, y + 1 + e, 0.024);
      if (!isInside(x, y - 1)) quad(L, x - e, y - e, x + 1 + e, y + e, 0.024);
      if (!isInside(x, y + 1)) quad(L, x - e, y + 1 - e, x + 1 + e, y + 1 + e, 0.024);
    }
    for (const [pts, color, opacity] of /** @type {[number[], number, number][]} */ ([[Q, 0x12301c, 0.5], [L, 0xf4f0d8, 0.6]])) {
      const og = new THREE.BufferGeometry(); og.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const om = new THREE.Mesh(og, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })); om.frustumCulled = false; om.renderOrder = 1; ground.add(om);
    }
    // mata em volta do mapa
    const r = mulberry32(COLS * 7 + game.seed), A = [], B = [];
    for (let i = 0; i < 2600 && A.length + B.length < 460; i++) {
      const x = -26 + r() * (COLS + 52), z = -30 + r() * (ROWS + 50), o = out(x, z); if (o < 0.6 || wetness(x, z) > 0.1 || n1(x * 0.22 + 40, z * 0.22) < 0.48) continue;
      (r() < 0.45 ? B : A).push({ x, z, a: r() * 6.3, k: 0.5 + r() * 0.45, c: [0xffffff, 0xdcecc0, 0xc4dcae][Math.floor(r() * 3)] });
    }
    // do outro lado da divisa: mata fechada
    if (game.outside) for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (abroad(x, y) && r() < 0.34) (r() < 0.5 ? B : A).push({ x: x + 0.2 + r() * 0.6, z: y + 0.2 + r() * 0.6, a: r() * 6.3, k: 0.4 + r() * 0.35, c: [0xffffff, 0xdcecc0, 0xc4dcae][Math.floor(r() * 3)] });
    ground.add(many(M.tree(0), solid, A), many(M.tree(1), solid, B));
    groundKey = mapKey();
  }

  function buildGreen(/** @type {Set<string>} */ busy) {
    if (green) wipe(green); green = new THREE.Group(); scene.add(green);
    /** @type {{ x: number, z: number, a: number, k: number, c: number }[][]} */ const list = [[], []];
    for (const t of trees) { if (busy.has(cellKey(Math.floor(t.x), Math.floor(t.y))) || wetness(t.x, t.y) > 0.3) continue; list[t.c === 1 ? 1 : 0].push({ x: t.x, z: t.y, a: t.x * 9, k: t.r * (t.c === 1 ? 2.1 : 2.4), c: [0xffffff, 0xf0ffe8, 0xe8f0c0][t.c] }); }
    green.add(many(M.tree(0), solid, list[0]), many(M.tree(1), solid, list[1]));
  }

  /** As ruas mudaram? Conta barata, feita a cada quadro. */
  function netSign() {
    let h = game.graphVersion * 7 + game.edges.size * 31 + game.motorways.length * 131 + works().length * 977 + game.homes.length * 613;
    for (const e of game.edges.values()) h = (h * 33 + (e.isAvenue ? 1 : 0) + (e.oneWay + 1) * 2 + (e.flooded ? 7 : 0) + (e.a.x * 13 + e.b.y * 29) + (ui.heatmap ? Math.round(e.heat * 9) * 3 + Math.min(40, Math.round((e.flow || 0) / 2)) : 0)) | 0;
    for (const n of game.nodes.values()) h = (h * 33 + (n.type === 'roundabout' ? n.x * 3 + n.y : 0)) | 0;
    return h + (ui.heatmap ? 0.5 : 0);
  }
  function buildNet() {
    if (net) wipe(net); net = new THREE.Group(); scene.add(net);
    const kerb = sheet(roadY), road = sheet(roadY), line = sheet(roadY), body = sheet(roadY), flood = sheet(roadY), xRoad = sheet(), xLine = sheet(), xBody = sheet(), edges = [...game.edges.values()];
    let max = 3; if (ui.heatmap) for (const e of edges) max = Math.max(max, e.flow || 0);
    const ASPH = 0x4a525e, KERB = 0xc9c6bb, WHITE = 0xe9ecef, half = roadHalf;
    /** @type {Map<string, { x: number, y: number, w: number, n: number, e?: import('./state.js').Edge }>} */ const nodes = new Map();
    const lampList = [], pools = [], gated = new Set(game.homes.map((h) => cellKey(h.x, h.y)).filter((k) => (game.adj.get(k)?.size || 0) === 1 && !game.motorways.some((m) => cellKey(m.a.x, m.a.y) === k || cellKey(m.b.x, m.b.y) === k)));
    for (const e of edges) for (const p of [e.a, e.b]) { const k = cellKey(p.x, p.y), n = nodes.get(k) || { x: p.x + 0.5, y: p.y + 0.5, w: 0, n: 0 }; n.w = Math.max(n.w, half(e)); n.n++; if (!n.e || e.heat * 99 + (e.flow || 0) > n.e.heat * 99 + (n.e.flow || 0)) n.e = e; nodes.set(k, n); }
    /** Ruas que chegam em cada nó. @type {Map<string, import('./state.js').Edge[]>} */ const meet = new Map();
    for (const e of edges) for (const p of [e.a, e.b]) { const k = cellKey(p.x, p.y), l = meet.get(k); if (l) l.push(e); else meet.set(k, [e]); }
    const doors = works();
    /** O ponto cai no asfalto de outra rua (ou da entrada de um prédio)? Ali não vai mureta. @param {number} x @param {number} z @param {import('./state.js').Edge[]} list @param {import('./state.js').Edge} [own] */
    const paved = (x, z, list, own) => list.some((o) => {
      if (o === own) return false;
      const ax = o.a.x + 0.5, az = o.a.y + 0.5, dx = o.b.x - o.a.x, dz = o.b.y - o.a.y, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(x - ax - dx * t, z - az - dz * t) < half(o) + 0.04;
    }) || doors.some((d) => (Math.abs(x - d.x - 0.5 - GATES.in) < 0.33 || (Math.abs(x - d.x - 0.5 - GATES.out) < 0.33 && exitOpen(d))) && z > d.y + 1 && z < d.entrance.y + 0.5);
    /** @param {number[]} p @param {number[]} q @param {number} off @param {import('./state.js').Edge} e */
    const rail = (p, q, off, e) => {
      const l = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1, x = (p[0] + q[0]) / 2 - ((q[2] - p[2]) / l) * off, z = (p[2] + q[2]) / 2 + ((q[0] - p[0]) / l) * off;
      if (!paved(x, z, [...(meet.get(cellKey(e.a.x, e.a.y)) || []), ...(meet.get(cellKey(e.b.x, e.b.y)) || [])], e)) body.beam(p, q, 0.014, 0.1, 0, 0xf1eee4, off);
    };
    for (const e of edges) {
      const a = { x: e.a.x + 0.5, y: e.a.y + 0.5 }, b = { x: e.b.x + 0.5, y: e.b.y + 0.5 }, w = half(e), len = Math.hypot(b.x - a.x, b.y - a.y), near = [a, b].some((p) => [-0.4, 0, 0.4].some((o) => wetness(p.x + o, p.y) + wetness(p.x, p.y + o) > 0)), N = e.isBridge ? 6 : near ? 4 : 1;
      kerb.wet = road.wet = line.wet = near || e.isBridge;
      const at = (/** @type {number} */ t, /** @type {number} */ up) => { const x = a.x + (b.x - a.x) * t, z = a.y + (b.y - a.y) * t; return [x, up, z]; };
      const run = (/** @type {ReturnType<typeof sheet>} */ s, /** @type {number} */ t0, /** @type {number} */ t1, /** @type {number} */ up, /** @type {number} */ hw, /** @type {string | number} */ c, off = 0) => { const p = at(t0, up), q = at(t1, up); s.strip(p[0], p[1], p[2], q[0], q[1], q[2], hw, c, off); };
      // a rua para no portão da casa, sem entrar por baixo dela
      const gate = (/** @type {{ x: number, y: number }} */ c) => (gated.has(cellKey(c.x, c.y)) ? 0.4 / len : 0), g0 = gate(e.a), g1 = 1 - gate(e.b), cut = (/** @type {number} */ t) => Math.min(g1, Math.max(g0, t));
      for (let i = 0; i < N; i++) {
        run(kerb, cut(i / N), cut((i + 1) / N), 0.016, w + 0.05, e.isBridge ? 0xd8d4c8 : KERB); run(road, cut(i / N), cut((i + 1) / N), 0.022, w, ui.heatmap ? heatColor(e, max) : ASPH);
        if (e.isBridge) { const p = at(i / N, 0.012), q = at((i + 1) / N, 0.012); body.beam(p, q, w + 0.09, 0, 0.075, 0xb9b4a6); for (let j = 0; j < 4; j++) for (const s of [-1, 1]) rail(at((i + j / 4) / N, 0.012), at((i + (j + 1) / 4) / N, 0.012), s * (w + 0.05), e); }
        if (e.flooded) run(flood, i / N, (i + 1) / N, 0.05, w + 0.1, 0x4aa8dc);
      }
      if (e.isBridge) for (const t of [0.15, 0.5, 0.85]) { const p = at(t, 0); if (wetness(p[0], p[2]) > 0.55) body.beam([p[0], p[1], p[2] - 0.05], [p[0], p[1], p[2] + 0.05], w * 0.7, -0.05, 0.6, 0x9a958a); }
      // pintura no asfalto: tracejada, dupla amarela nas avenidas, faixa de pedestre no cruzamento
      const na = /** @type {{ n: number }} */ (nodes.get(cellKey(e.a.x, e.a.y))).n, nb = /** @type {{ n: number }} */ (nodes.get(cellKey(e.b.x, e.b.y))).n, big = (/** @type {{ x: number, y: number }} */ c) => game.nodes.get(cellKey(c.x, c.y))?.type === 'roundabout';
      const rim = (/** @type {{ x: number, y: number }} */ c) => ringOf(c.x, c.y).r + 0.03;
      const wa = /** @type {{ w: number }} */ (nodes.get(cellKey(e.a.x, e.a.y))).w, wb = /** @type {{ w: number }} */ (nodes.get(cellKey(e.b.x, e.b.y))).w;
      const t0 = Math.max(g0, (big(e.a) ? rim(e.a) : na > 2 ? wa + 0.17 : 0) / len), t1 = Math.min(g1, 1 - (big(e.b) ? rim(e.b) : nb > 2 ? wb + 0.17 : 0) / len), dash = (off = 0) => { for (let t = 0.0625; t < 1; t += 0.25) if (t >= t0 && t + 0.125 <= t1) run(line, t, t + 0.125, 0.026, 0.012, WHITE, off); };
      if (e.isAvenue && t1 > t0) {
        if (e.oneWay) dash(); else for (const s of [-0.018, 0.018]) run(line, t0, t1, 0.026, 0.008, 0xf2c230, s);
        for (const s of [-1, 1]) { run(line, t0, t1, 0.026, 0.008, WHITE, s * (w - 0.025)); if (w > 0.4) dash(s * 0.21); }
      } else if (!e.isAvenue) dash();
      const bars = w > 0.4 ? 4 : 2;
      if (!ui.heatmap) for (const [n, r, c] of /** @type {[number, number, { x: number, y: number }][]} */ ([[na, wa + 0.03, e.a], [nb, len - wb - 0.13, e.b]])) if (n > 2 && !(c === e.b && na > 2 && len < 1.5 && !big(e.a)) && !big(c) && !isWater(c.x, c.y) && r > 0 && r < len - 0.1) for (let k = -bars; k <= bars; k++) run(line, r / len, (r + 0.1) / len, 0.027, 0.024, WHITE, (k * (w - 0.05)) / bars);
      if (e.oneWay) for (const c of [0.38, 0.66]) { const d = e.oneWay, m = at(c, 0.028), ux = ((b.x - a.x) / len) * d, uz = ((b.y - a.y) / len) * d, tip = [m[0] + ux * 0.13, m[1], m[2] + uz * 0.13], l = [m[0] - ux * 0.06 + uz * 0.11, m[1], m[2] - uz * 0.06 - ux * 0.11], r = [m[0] - ux * 0.06 - uz * 0.11, m[1], m[2] - uz * 0.06 + ux * 0.11]; line.quad(tip, l, r, r, 0xfacc15); }
      // postes de luz
      const s = (e.a.x + e.a.y) % 3; if (!e.isBridge && s === 0 && !big(e.a) && !big(e.b)) { const nx = -(b.y - a.y) / len, nz = (b.x - a.x) / len, o = w + 0.1, x = (a.x + b.x) / 2 + nx * o, z = (a.y + b.y) / 2 + nz * o; if (!works().some((q) => onYard(q, x, z, 1.6, 0.62)) && !underExpress(x, z, 0.45)) { lampList.push({ x, z, a: Math.atan2(nx, nz) }); pools.push({ x: x - nx * 0.15, z: z - nz * 0.15 }); } }
    }
    for (const [k, n] of nodes) {
      if (gated.has(k)) continue;
      kerb.wet = road.wet = line.wet = wetness(n.x, n.y) + wetness(n.x + 0.5, n.y) + wetness(n.x - 0.5, n.y) + wetness(n.x, n.y + 0.5) + wetness(n.x, n.y - 0.5) > 0;
      const rb = game.nodes.get(k)?.type === 'roundabout', y = roadY(n.x, n.y), g = rb ? ringOf(Math.floor(n.x), Math.floor(n.y)) : null;
      kerb.disc(n.x, 0.016, n.y, g ? g.r + 0.05 : n.w + 0.05, y > 0.05 ? 0xd8d4c8 : KERB, rb ? 28 : 16); road.disc(n.x, 0.019, n.y, g ? g.r : n.w, ui.heatmap && n.e ? heatColor(n.e, max) : ASPH, rb ? 28 : 16);
      // tracejado de dar a preferência na borda e, na larga, entre as duas faixas
      if (g) for (const [r, m] of g.lanes.length > 1 ? [[g.r - 0.03, 24], [(g.lanes[0] + g.lanes[1]) / 2, 14]] : [[g.r - 0.03, 20]]) for (let i = 0; i < m; i++) { const a0 = (i / m) * 6.2832, a1 = a0 + 3.4 / m; line.strip(n.x + Math.cos(a0) * r, 0.026, n.y + Math.sin(a0) * r, n.x + Math.cos(a1) * r, 0.026, n.y + Math.sin(a1) * r, 0.01, WHITE); }
      if (y > 0.05) body.disc(n.x, -0.05, n.y, (g ? g.r : n.w) + 0.08, 0xb9b4a6);
      const here = meet.get(k) || [], R = n.w + 0.05;
      if (!rb && here.some((e) => e.isBridge)) for (let i = 0; i < 24; i++) { // a mureta acompanha a curva por fora
        const a0 = (i / 24) * 6.2832, a1 = ((i + 1) / 24) * 6.2832, am = (a0 + a1) / 2, at = (/** @type {number} */ v) => [n.x + Math.cos(v) * R, 0.012, n.y + Math.sin(v) * R];
        if (!paved(n.x + Math.cos(am) * R, n.y + Math.sin(am) * R, here)) body.beam(at(a0), at(a1), 0.014, 0.1, 0, 0xf1eee4);
      }
    }
    kerb.wet = road.wet = true;
    for (const b of works()) { // um acesso para cada portão, ligado à rua
      const z = b.y + 1.5, near = b.y + (b.deep ? 1.07 : 1.04), link = (/** @type {number} */ g, /** @type {number} */ c) => { const x = b.x + 0.5 + g; for (const [s, y, w, r] of /** @type {const} */ ([[kerb, 0.016, 0.33, KERB], [road, 0.022, 0.28, ASPH]])) { s.strip(x, y, near, x, y, z, w, r); s.disc(x, y, z, w, r); s.strip(x, y, z, c + 0.5, y, z, w, r); s.disc(c + 0.5, y, z, w, r); } };
      link(GATES.in, b.x); if (exitOpen(b)) link(GATES.out, b.x); // sem rua ali, é o acesso próprio até a entrada
    }
    // vias expressas: rampa, tabuleiro, muretas e pilares
    for (const m of game.motorways) {
      const v = curveOf(m), len = v.len, N = Math.ceil(len * 8), ends = expressEnds(m), ground = (/** @type {number} */ d) => along(v, d);
      // perto do chão a rampa vira rua: mesma cor, por baixo das faixas, e a mureta para na beira da pista
      const lift = (/** @type {number} */ d) => { const e = expressY(d, len, ends); const g = ground(d); return e + roadY(g.x, g.y) * (1 - e / EXPRESS); };
      const at = (/** @type {number} */ d) => { const g = ground(d); return [g.x, lift(d) + 0.03, g.y]; };
      const low = (/** @type {number} */ d) => expressY(d, len, ends) < 0.3, side = (/** @type {number} */ d, /** @type {number} */ s) => { const g = ground(d); return clearOfRoads(g.x - g.uy * s, g.y + g.ux * s); };
      // cantos comuns entre um pedaço e o seguinte: a pista não abre fresta na curva
      const edge = (/** @type {number} */ d, /** @type {number} */ s, /** @type {number} */ y) => { const p = ground(Math.max(0, d - 0.06)), q = ground(Math.min(len, d + 0.06)), g = ground(d), l = Math.hypot(q.x - p.x, q.y - p.y) || 1; return [g.x - ((q.y - p.y) / l) * s, y, g.y + ((q.x - p.x) / l) * s]; };
      for (const c of [m.a, m.b]) if (!game.adj.get(cellKey(c.x, c.y))?.size) { kerb.disc(c.x + 0.5, 0.016, c.y + 0.5, 0.35, KERB, 16); road.disc(c.x + 0.5, 0.019, c.y + 0.5, 0.3, ASPH, 16); }
      for (let i = 0; i < N; i++) { const p = at((i / N) * len), q = at(((i + 1) / N) * len), d = ((i + 0.5) / N) * len, e = expressY(d, len, ends), y = (/** @type {number[]} */ v, /** @type {number} */ t) => v[1] - 0.01 + Math.min(0.016, expressY(t * len, len, ends)); if (!low(d) || [-0.34, 0, 0.34].every((s) => side(d, s) > 0)) { if (e > 0.02) xBody.beam(p, q, 0.34, 0, 0.07, 0x8b7ad8); } for (const s of [-1, 1]) if (!low(d) || side(d, s * 0.33) > 0.03) xBody.beam(p, q, 0.018, 0.08, 0, 0xd9d2ff, s * 0.33); { const d0 = (i / N) * len, d1 = ((i + 1) / N) * len, y0 = y(p, i / N), y1 = y(q, (i + 1) / N); xRoad.quad(edge(d0, -0.3, y0), edge(d0, 0.3, y0), edge(d1, 0.3, y1), edge(d1, -0.3, y1), e < 0.12 ? ASPH : 0x565a72); } if (i % 4 < 2 && (!low(d) || side(d, 0) > 0.05)) xLine.strip(p[0], p[1] + 0.012, p[2], q[0], q[1] + 0.012, q[2], 0.011, WHITE); }
      for (let d = 1.4; d < len - 1; d += 1.5) { const p = at(d); if (clearOfRoads(p[0], p[2]) < 0.08) continue; xBody.beam([p[0], p[1] - 0.05, p[2] - 0.05], [p[0], p[1] - 0.05, p[2] + 0.05], 0.05, 0, p[1] + 0.3, 0x7466c0); }
    }
    const add = (/** @type {ReturnType<typeof sheet>} */ s, /** @type {THREE.Material} */ m, /** @type {number} */ order, cast = false) => { const o = new THREE.Mesh(s.geometry(), m); o.receiveShadow = true; o.castShadow = cast; o.frustumCulled = false; o.renderOrder = order; /** @type {THREE.Group} */ (net).add(o); };
    add(kerb, mats.kerb, 0); add(road, mats.road, 0); add(line, mats.line, 0); add(body, mats.body, 0, true); add(flood, mats.flood, 3); if (game.motorways.length) { add(xBody, mats.body, 0, true); add(xRoad, mats.road, 0); add(xLine, mats.line, 0); }
    net.add(many(lampGeo, solid, lampList)); posts = lampList;
    lights = new THREE.Group(); lights.add(many(flat, poolMat, pools.map((p) => ({ ...p, y: 0.03, k: 1.35 })), false)); lights.visible = ui.night > 0.12; net.add(lights);
  }
  const lampGeo = M.lamppost();
  const mats = { kerb: roadMat(1), road: roadMat(2), line: roadMat(3), body: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), flood: new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.72, roughness: 0.08, metalness: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }) };

  /** Altura do veículo: rua, ponte ou via expressa. @param {any} v */
  function lift(v) {
    if (v.lot) return 0.026;
    const t = v.path?.[v.i], p = v.i > 0 ? v.path[v.i - 1] : null;
    if (t && p && (Math.abs(t.x - p.x) > 1 || Math.abs(t.y - p.y) > 1)) {
      const m = game.motorways.find((q) => (q.a.x === p.x && q.a.y === p.y && q.b.x === t.x && q.b.y === t.y) || (q.b.x === p.x && q.b.y === p.y && q.a.x === t.x && q.a.y === t.y));
      if (m) { const c = curveOf(m), e = expressY(nearest(c, v.x, v.y).d, c.len, expressEnds(m)); return e + roadY(v.x, v.y) * (1 - e / EXPRESS) + 0.036; }
    }
    return roadY(v.x, v.y) + 0.022;
  }
  /** Altura das rodas do baú; na via expressa, a do cavalo. @param {{ x: number, y: number }} p @param {number} y */
  const roadLift = (p, y) => (y > 0.25 ? y : roadY(p.x, p.y) + 0.022);
  const PEOPLE = [0xe5484d, 0x3b82f6, 0xf5b82e, 0x8b5cf6, 0x14b8a6, 0xf472b6];

  /** Passa avenida por aqui? @param {{ x: number, y: number }} c */
  // o lugar do abrigo só muda quando mudam as ruas ou os prédios
  let spots = new Map(), spotsFor = '', posts = /** @type {{ x: number, z: number }[]} */ ([]);
  const shelter = (/** @type {{ x: number, y: number }} */ s) => {
    const now = `${netKey}/${game.homes.length}/${game.factories.length}/${game.shops.length}`;
    if (now !== spotsFor) { spots = new Map(); spotsFor = now; }
    const k = cellKey(s.x, s.y); if (!spots.has(k)) spots.set(k, stopSpot(s, posts)); return spots.get(k);
  };
  const wideAt = (c) => { for (const k of game.adj.get(cellKey(c.x, c.y)) || []) if (game.edges.get(k)?.isAvenue) return true; return false; };

  function fill() {
    for (const l of lists) l.begin();
    const night = ui.night > 0.3;
    /** Caixas à vista: em cima da plataforma (compacto) ou junto das docas (pátio fundo). @param {any} b @param {number} max @param {number} n por fileira @param {number} gap @param {number} k */
    const stock = (b, max, n, gap, k) => { for (let i = 0; i < Math.min(b.goods, max); i++) { const c = i % n, r = Math.floor(i / n); if (b.deep) T.crate.put(b.x + 0.5 - 1.36 + (i % 8) * 0.135, 0.026 + Math.floor(i / 8) * 0.09, b.y + 0.5 - 0.665, 0, 0.6 * b.anim); else T.crate.put(b.x + 0.5 - (n > 4 ? 0.7 : 0.72) - c * gap, 0.12 + r * (n > 4 ? 0.105 : 0.12), b.y + 0.5 - 0.48, 0, k * b.anim); } };
    for (const b of works()) if (b.anim > 0.9 && !exitOpen(b)) T.barrier.put(b.x + 0.5 + GATES.out, 0.02, b.y + 1.03, 0, 0.82);
    for (const h of game.homes) house(h.tier).put(h.x + 0.5, h.y + 0.5, h.anim * 1.12, [0xffffff, 0xfff0e0, 0xf0f6ff, 0xfff6d8][(h.x * 7 + h.y * 3) % 4]);
    for (const f of game.factories) { work('factory', f); stock(f, 15, 5, 0.17, 0.7); }
    for (const f of game.farms) { work('farm', f); stock(f, 10, 5, 0.17, 0.7); }
    for (const d of game.depots) work('depot', d);
    for (const s of game.shops) {
      const m = s.type === 'mall'; work(m ? 'mall' : 'market', s);
      for (let i = 0; i < Math.min(s.queue, m ? 10 : 8); i++) T.person.put(s.x + 0.5 + (s.deep ? 1.4 - i * (m ? 0.16 : 0.17) : 1.34 - i * (m ? 0.185 : 0.23)), 0.034 + Math.abs(Math.sin(S.time.value * 3 + i * 1.7)) * 0.018, s.y + 0.5 - (s.deep ? 0.6 : 0.085) + (i % 2) * 0.02, i, 1, PEOPLE[(i + s.x) % 6]);
      stock(s, 8, 4, 0.2, 0.75);
    }
    const beam = (/** @type {any} */ v, /** @type {number} */ y, /** @type {number} */ d) => { if (night) T.beam.put(v.x + Math.cos(v.angle) * d, y + 0.012, v.y + Math.sin(v.angle) * d, 0, 0.62); };
    for (const c of game.cars) if (c.state !== 'IDLE') { const y = lift(c); T.car.put(c.x, y, c.y, -c.angle, 1, looks.car[c.purpose === 'WORK' ? 0 : 1]); if (!c.lot || c.moves.length) beam(c, y, 0.36); }
    for (const t of game.trucks) {
      if (t.lot && t.lot.anim < 1) continue;
      const y = lift(t), ca = Math.cos(t.angle), sa = Math.sin(t.angle);
      if (t.rig) { T.tractor.put(t.x, y, t.y, -t.angle); T.trailer.put(t.x - ca * RIG.pin, t.lot ? y : (y + roadLift(t.wheel, y)) / 2, t.y - sa * RIG.pin, -t.tow); if (!t.lot || t.moves.length) beam(t, y, 0.4); continue; }
      (t.role === 'farm' ? T.farmTruck : t.role === 'depot' ? T.depotTruck : T.truck).put(t.x, y, t.y, -t.angle);
      for (let i = 0; i < t.cargo; i++) { const u = -0.27 + (i % 4) * 0.11, w = (Math.floor(i / 4) % 2 ? 1 : -1) * 0.055; T.crate.put(t.x + ca * u - sa * w, y + 0.103 + Math.floor(i / 8) * 0.09, t.y + sa * u + ca * w, -t.angle, 0.58); }
      if (!t.lot || t.moves.length) beam(t, y, 0.52);
    }
    for (const b of game.buses) { const y = lift(b); T.bus.put(b.x, y, b.y, -b.angle, 1, b.line.color); beam(b, y, 0.64); }
    for (const s of game.busStops) { const q = shelter(s); T.stop.put(q.x, Math.max(0.016, roadY(q.x, q.y)), q.y, q.a); }
    for (const n of game.nodes.values()) {
      const x = n.x + 0.5, z = n.y + 0.5, y = roadY(x, z);
      if (n.type === 'roundabout') T.island.put(x, y + 0.02, z, 0, ringOf(n.x, n.y).island);
      if (n.type === 'light') { const k = wideAt(n) ? 1.35 : 1; T.signal.put(x, y, z, 0, k); for (const [lx, lz, ph] of M.LAMPS) { const go = n.phase === ph; T.lamp.put(x + Number(lx) * k, y + (go ? 0.37 : 0.43) * k, z + (Number(lz) + 0.045) * k, 0, k, go ? 0x22e060 : 0xff3030); } }
    }
    const inc = incidentEdge();
    if (inc) {
      const dx = inc.b.x - inc.a.x, dy = inc.b.y - inc.a.y, a = Math.atan2(dx, dy); for (const t of [0.24, 0.76]) { const x = inc.a.x + 0.5 + dx * t, z = inc.a.y + 0.5 + dy * t; T.barrier.put(x, roadY(x, z) + 0.02, z, a); }
      if (inc.blocked !== 'ponte') { const x = inc.a.x + 0.5 + dx * 0.5, z = inc.a.y + 0.5 + dy * 0.5, y = roadY(x, z) + 0.03; T.car.put(x - 0.12, y, z - 0.05, 0.6, 1, 0xd8dce0); T.car.put(x + 0.13, y + 0.03, z + 0.05, 2.3, 1, 0xd84040, 0.12); }
    }
    for (const s of smoke) T.puff.put(s.deep ? s.x : s.x + 1.54, (s.deep ? 1.14 : 1) + (1 - s.life) * 0.85, s.y + 0.02 + (1 - s.life) * 0.3, s.x * 9, s.r * (0.5 + s.life * 0.5), night ? 0x59647c : 0xf2f2f0);
    for (const l of lists) l.end();
  }

  return {
    setQuality(/** @type {number} */ v) { S.setQuality(v); },
    resize() { S.resize(view.w, view.h); },
    info: () => ({ calls: S.renderer.info.render.calls, tris: S.renderer.info.render.triangles, quality: S.quality }),
    /** @param {number} dt */
    draw(dt) {
      S.renderer.info.reset();
      if (groundKey !== mapKey() || lastGame !== game) { plantTrees(); buildGround(); lastGame = game; netKey = -1; greenKey = ''; }
      const k = Math.round(ui.night * 100) / 100;
      if (k !== lit && sea) { // a luz muda devagar com a hora
        if (lit < 0 && !skied) { S.setLook(DAY); skied = true; }
        lit = k; S.blend(DAY, DARK, k, Math.max(0, 1 - Math.abs(k - 0.4) / 0.4));
        glass.emissiveIntensity = 1.5 * k; glass.color.set(0x3f6076).lerp(tmp.set(0x4a3a24), k); poolMat.opacity = 0.34 * k; if (lights) lights.visible = k > 0.12;
        for (const [u, key] of /** @type {['deep' | 'shallow' | 'skyC', 'deep' | 'shallow' | 'sky'][]} */ ([['deep', 'deep'], ['shallow', 'shallow'], ['skyC', 'sky']])) sea.uniforms[u].value.set(SEA[0][key]).lerp(tmp.set(SEA[1][key]), k);
        sea.uniforms.fogC.value.set(DAY.fog).lerp(tmp.set(NIGHT.fog), k);
      }
      beat -= dt; const sign = netSign();
      if (sign !== netKey && (beat <= 0 || !ui.heatmap)) { netKey = sign; beat = 0.6; buildNet(); }
      const key = `${game.graphVersion}|${game.edges.size}|${game.homes.length}|${works().map((b) => b.id).join()}|${game.motorways.length}|${game.busStops.length}`;
      if (key !== greenKey) { greenKey = key; { const used = occupiedCells(); for (const s of game.busStops) { const q = shelter(s); used.add(cellKey(Math.floor(q.x), Math.floor(q.y))); } buildGreen(used); } }
      if (grid) grid.visible = game.running && ui.tool !== 'pan';
      S.dim(eventOn('chuva') ? 0.35 : 1);
      fill();
      // a mesma câmera da conta do toque (camera.js)
      const f = focal(), p = pitch(), D = f / cam.z, c = freeCenter();
      camera.fov = (2 * Math.atan(view.h / 2 / f) * 180) / Math.PI; camera.near = Math.max(0.2, D * 0.35); camera.far = D * 3 + 160;
      camera.position.set(cam.cx, D * Math.cos(p), cam.cy + D * Math.sin(p)); camera.up.set(0, 1, 0); camera.lookAt(cam.cx, 0, cam.cy);
      camera.setViewOffset(view.w, view.h, view.w / 2 - c.x, view.h / 2 - c.y, view.w, view.h);
      const need = (Math.max(view.w, view.h / Math.cos(p)) / cam.z / 2) * 1.12, ext = 1.25 ** Math.ceil(Math.log(need) / Math.log(1.25));
      S.draw(dt, new THREE.Vector3(cam.cx, 0, cam.cy), ext);
    },
  };
}
