// scene.js — desenha o areal, a lagoa, as máquinas e os caminhões (three.js).
import * as THREE from 'three';
import { N, pos, GROUND, RADIUS, rng } from './terrain.js';
import { MACHINES } from './items.js';
import { capacity, wash, count } from './sim.js';

const RAW = { x: -17, z: 53 }, SIEVE = { x: 0, z: 53 }, CLEAN = { x: 17, z: 53 }, ROAD = 67, RAIL = 75;
/** Cores de cada lugar: capim, areia seca, água, céu e copa das árvores. */
/** @type {Record<string, { grass: number, sand: [number, number, number], water: number, sky: number, trees: number[] }>} */
const LOOK = {
  areal: { grass: 0x7fb04f, sand: [0.83, 0.6, 0.27], water: 0x2ba3c4, sky: 0x9bd4f0, trees: [0x3f8f3a, 0x4f9f45, 0x357a35] },
  rio: { grass: 0x5f9f48, sand: [0.72, 0.52, 0.28], water: 0x4f8f86, sky: 0xa9d6e8, trees: [0x2f7a35, 0x3c8a3a, 0x27692f] },
  praia: { grass: 0xe9d6a0, sand: [0.93, 0.76, 0.46], water: 0x18b5c9, sky: 0x8fdcf5, trees: [0x3f9f4a, 0x55b050, 0x2f8f45] },
  deserto: { grass: 0xdfa866, sand: [0.86, 0.47, 0.17], water: 0x2fb7a8, sky: 0xf6d7a4, trees: [0x4f8f4a, 0x3f7f45, 0x5f9a50] },
};
const mats = new Map();
/** @param {number} color */
function mat(color) {
  if (!mats.has(color)) mats.set(color, new THREE.MeshLambertMaterial({ color, flatShading: true }));
  return mats.get(color);
}
/** @param {number} w @param {number} h @param {number} d @param {number} color @param {number} x @param {number} y @param {number} z */
function box(w, h, d, color, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z);
  return m;
}
/** @param {number} r1 @param {number} r2 @param {number} h @param {number} color @param {number} x @param {number} y @param {number} z @param {number} [seg] */
function cyl(r1, r2, h, color, x, y, z, seg = 10) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat(color));
  m.position.set(x, y, z);
  return m;
}
/** @param {THREE.Object3D[]} parts */
function group(...parts) { const g = new THREE.Group(); g.add(...parts); return g; }

/** Modelo de cada máquina; `arm` é o que se mexe quando ela trabalha. @param {string} k */
function machineModel(k) {
  if (k === 'ajudante') {
    const arm = group(box(0.25, 2.2, 0.25, 0x8b5a2b, 0, -0.6, 0.7), box(0.9, 0.9, 0.2, 0x9ca3af, 0, -1.7, 0.9));
    arm.position.set(0.8, 2.2, 0);
    return { g: group(box(1.1, 1.5, 0.8, 0xf97316, 0, 1.9, 0), box(1, 1.2, 0.7, 0x1e3a8a, 0, 0.6, 0), new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), mat(0xc68642)).translateY(3.1), cyl(0.65, 0.7, 0.35, 0xfacc15, 0, 3.5, 0), arm), arm };
  }
  if (k === 'retro' || k === 'escavadeira') {
    const big = k === 'escavadeira' ? 1.35 : 1, color = k === 'escavadeira' ? 0xf59e0b : 0xfacc15;
    const arm = group(box(0.6, 0.6, 5, color, 0, 1, 2.2), box(0.5, 3.2, 0.5, color, 0, -0.4, 4.6), box(1.5, 1.1, 1.2, 0x4b5563, 0, -2, 4.4));
    arm.position.set(0.6, 2.4, 1);
    const g = group(box(1, 1.1, 5, 0x1f2937, -1.6, 0.6, 0), box(1, 1.1, 5, 0x1f2937, 1.6, 0.6, 0), box(3.6, 1.4, 4, color, 0, 1.9, -0.4), box(1.6, 1.8, 1.8, 0x93c5fd, -0.9, 3.3, 0.3), arm);
    g.scale.setScalar(big);
    return { g, arm };
  }
  if (k === 'carregadeira') {
    const arm = group(box(0.4, 0.5, 3.4, 0xf59e0b, -1, 0, 1.6), box(0.4, 0.5, 3.4, 0xf59e0b, 1, 0, 1.6), box(3.8, 1.5, 1.6, 0x4b5563, 0, -0.7, 3.6));
    arm.position.set(0, 2, 1);
    const wheel = (/** @type {number} */ x, /** @type {number} */ z) => cyl(1.1, 1.1, 0.9, 0x111827, x, 1.1, z).rotateZ(Math.PI / 2);
    return { g: group(box(2.8, 1.6, 5.4, 0xf59e0b, 0, 2, -0.8), box(2, 1.9, 1.9, 0x93c5fd, 0, 3.7, -0.4), wheel(-1.7, 1.2), wheel(1.7, 1.2), wheel(-1.7, -2.4), wheel(1.7, -2.4), arm), arm };
  }
  if (k === 'dragline') {
    const boom = box(0.7, 0.7, 15, 0xfacc15, 0, 7, 6); boom.rotation.x = -0.62;
    const arm = group(box(0.12, 8, 0.12, 0x1f2937, 0, 4, 0), box(2.4, 1.8, 2.4, 0x374151, 0, 0, 0));
    arm.position.set(0, 2.4, 12);
    return { g: group(cyl(3.2, 3.4, 1.4, 0x1f2937, 0, 0.7, 0, 14), box(5, 4, 7, 0xb91c1c, 0, 3.6, -1.4), box(1.6, 1.8, 1.6, 0x93c5fd, 1.6, 4, 2.6), boom, arm), arm };
  }
  if (k === 'roda') {
    const arm = new THREE.Group(); arm.add(cyl(3.4, 3.4, 1, 0x475569, 0, 0, 0, 16).rotateZ(Math.PI / 2));
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; arm.add(box(1.8, 1.5, 1.5, 0xfacc15, 0, Math.sin(a) * 3.7, Math.cos(a) * 3.7)); }
    arm.position.set(0, 3.4, 14);
    const beam = box(1.2, 1.2, 15, 0xea580c, 0, 5, 7); beam.rotation.x = 0.2;
    const tail = box(1.2, 1, 11, 0xea580c, 0, 7.4, -7); tail.rotation.x = 0.15;
    return { g: group(box(2, 2, 9, 0x1f2937, -3.4, 1, 0), box(2, 2, 9, 0x1f2937, 3.4, 1, 0), box(6, 3.6, 6, 0xea580c, 0, 4, 0), box(2, 2, 2, 0x93c5fd, 0, 7, 1.6), box(0.6, 8, 0.6, 0x7c2d12, 0, 9, -1), beam, tail, arm), arm };
  }
  const s = k === 'chupao6' ? 1 : k === 'chupao12' ? 1.45 : 2.1, color = k === 'chupao6' ? 0x2563eb : k === 'chupao12' ? 0xdc2626 : 0xa21caf;
  const arm = group(cyl(0.35, 0.35, 7, 0x374151, 0, -2.4, 0), cyl(0.7, 1, 0.9, 0x111827, 0, -5.9, 0));
  arm.position.set(0, 2.6, 3.8);
  const g = group(cyl(0.8, 0.8, 8, 0x64748b, -1.9, 0.1, 0).rotateX(Math.PI / 2), cyl(0.8, 0.8, 8, 0x64748b, 1.9, 0.1, 0).rotateX(Math.PI / 2),
    box(4.4, 0.3, 7.4, 0x92683a, 0, 0.9, 0), box(2.4, 1.5, 2.2, color, 0, 1.8, -0.6), box(2.2, 2, 1.8, 0xf1f5f9, 0, 2.1, -2.8), box(2.6, 0.25, 2.3, color, 0, 3.2, -2.8),
    box(0.25, 4, 0.25, 0xfacc15, -1.2, 2.8, 3), box(0.25, 4, 0.25, 0xfacc15, 1.2, 2.8, 3), box(2.7, 0.25, 0.25, 0xfacc15, 0, 4.7, 3), cyl(0.18, 0.18, 1.4, 0x1f2937, 0.8, 3.2, -0.4), arm);
  if (k === 'chupaorei') g.add(cyl(0.9, 0.7, 0.7, 0xfde047, 0, 3.8, -2.8, 5));
  g.scale.setScalar(s);
  return { g, arm };
}

/** Caminhões olham para +x; `sand` é a carga. @param {string} k */
function truckModel(k) {
  const wheels = (/** @type {number[]} */ xs) => xs.flatMap((x) => [-1.1, 1.1].map((z) => { const w = cyl(0.65, 0.65, 0.5, 0x111827, x, 0.65, z); w.rotation.x = Math.PI / 2; return w; }));
  if (k === 'kombi') {
    const sand = box(1.8, 0.5, 1.7, 0xe0b76a, -1, 2.6, 0);
    return { g: group(box(4.6, 1.1, 2.2, 0x0ea5e9, 0, 1.2, 0), box(2, 1, 2.1, 0xf8fafc, 1.1, 2.2, 0), box(0.1, 0.7, 1.7, 0x1e293b, 2.15, 2.2, 0), sand, ...wheels([-1.4, 1.4])), sand };
  }
  if (k === 'trem') {
    const g = group(box(8, 3.4, 3, 0x7f1d1d, 14, 2.6, 0), box(2.6, 1.8, 2.8, 0xfacc15, 12, 5, 0), box(8.4, 0.5, 3.2, 0x111827, 14, 0.8, 0)), sand = new THREE.Group();
    for (let i = 0; i < 4; i++) { const x = 5 - i * 9; g.add(box(8, 2, 3, 0x475569, x, 2, 0), box(7.6, 0.5, 2.4, 0x111827, x, 0.7, 0)); sand.add(box(7.4, 0.9, 2.5, 0xe0b76a, x, 3.2, 0)); }
    g.add(sand);
    return { g, sand };
  }
  const len = k === 'toco' ? 5 : k === 'truck' ? 7 : 12, color = k === 'toco' ? 0x16a34a : k === 'truck' ? 0xea580c : 0x4338ca;
  const sand = box(len - 0.6, 0.9, 1.9, 0xe0b76a, -1.2 - len / 2 + 1.4, 3.3, 0);
  const xs = [2.2, -1.2 - len + 3];
  if (k !== 'toco') xs.push(-1.2 - len + 4.6);
  if (k === 'carreta') xs.push(-1.2 - len + 6.2, 0);
  return { g: group(box(2.2, 2.8, 2.4, color, 1.9, 2.1, 0), box(0.1, 1, 2, 0x1e293b, 3.02, 2.8, 0), box(len, 1.7, 2.4, 0x64748b, -1.2 - len / 2 + 1.4, 2.3, 0), sand, ...wheels(xs)), sand };
}

function tree(/** @type {number} */ s, /** @type {number} */ tone) {
  const g = group(cyl(0.3, 0.45, 2.4, 0x7c4a21, 0, 1.2, 0, 6), new THREE.Mesh(new THREE.IcosahedronGeometry(2, 0), mat(tone)).translateY(3.6));
  g.scale.setScalar(s);
  return g;
}

/** @param {HTMLCanvasElement} canvas */
export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9bd4f0);
  scene.fog = new THREE.Fog(0x9bd4f0, 260, 520);
  const cam = new THREE.PerspectiveCamera(45, 1, 1, 900);
  const sun = new THREE.DirectionalLight(0xfff1d0, 2.6);
  sun.position.set(-70, 90, 40);
  const sky = new THREE.HemisphereLight(0xdbeafe, 0x8a7a50, 1.5);
  scene.add(sun, sky);

  // chão em volta, com um buraco onde fica o areal
  const shape = new THREE.Shape([[-420, -420], [420, -420], [420, 420], [-420, 420]].map(([x, y]) => new THREE.Vector2(x, y)));
  shape.holes.push(new THREE.Path().absarc(0, 0, RADIUS + 0.7, 0, Math.PI * 2, true));
  const ground = new THREE.Mesh(new THREE.ShapeGeometry(shape, 96), new THREE.MeshLambertMaterial({ color: 0x7fb04f, side: THREE.DoubleSide }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = GROUND + 0.06; // borda redonda, sem mostrar a grade do areal
  scene.add(ground);
  const flat = (/** @type {number} */ w, /** @type {number} */ d, /** @type {number} */ color, /** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ up) => { const m = box(w, 0.1, d, color, x, GROUND + up + 0.12, z); scene.add(m); return m; };
  flat(62, 17, 0xb08d57, 0, 54, 0.06);
  flat(840, 9, 0x4b4f58, 0, ROAD, 0.08);
  for (let x = -160; x <= 160; x += 10) flat(4, 0.4, 0xf8fafc, x, ROAD, 0.12);
  flat(840, 5, 0x8d8378, 0, RAIL, 0.08); flat(840, 0.3, 0x4b5563, 0, RAIL - 1.1, 0.2); flat(840, 0.3, 0x4b5563, 0, RAIL + 1.1, 0.2);

  // areal
  const geo = new THREE.BufferGeometry(), P = new Float32Array(N * N * 3), C = new Float32Array(N * N * 3), noise = new Float32Array(N * N);
  const rr = rng(4), index = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i;
    P[k * 3] = pos(i); P[k * 3 + 2] = pos(j); noise[k] = 0.94 + rr() * 0.1;
    if (i < N - 1 && j < N - 1) index.push(k, k + N, k + 1, k + 1, k + N, k + N + 1);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); geo.setIndex(index);
  const land = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  land.frustumCulled = false;
  scene.add(land);
  const water = new THREE.Mesh(new THREE.CircleGeometry(RADIUS + 0.6, 64), new THREE.MeshPhongMaterial({ color: 0x2ba3c4, transparent: true, opacity: 0.72, shininess: 90, specular: 0xbfefff }));
  water.rotation.x = -Math.PI / 2;
  scene.add(water);

  // pátio: monte bruto, peneira e monte lavado
  const cone = (/** @type {number} */ color, /** @type {{ x: number, z: number }} */ p) => { const m = new THREE.Mesh(new THREE.ConeGeometry(8, 5.4, 18), mat(color)); m.position.set(p.x, GROUND, p.z); m.geometry.translate(0, 2.7, 0); scene.add(m); return m; };
  const rawPile = cone(0xb98d4c, RAW), cleanPile = cone(0xf0d59a, CLEAN);
  const drum = cyl(1.6, 1.6, 7, 0x3b82f6, 0, 5.4, 0, 12); drum.rotation.z = Math.PI / 2;
  const sieve = group(box(0.4, 4, 0.4, 0xfacc15, -3, 2, -1.4), box(0.4, 4, 0.4, 0xfacc15, 3, 2, -1.4), box(0.4, 4, 0.4, 0xfacc15, -3, 2, 1.4), box(0.4, 4, 0.4, 0xfacc15, 3, 2, 1.4), drum,
    box(8, 0.3, 1.4, 0x374151, -6.5, 3.6, 0).rotateZ(0.45), box(8, 0.3, 1.4, 0x374151, 6.5, 3.6, 0).rotateZ(-0.35));
  sieve.position.set(SIEVE.x, GROUND, SIEVE.z);
  scene.add(sieve);

  // o que tem em volta muda com o lugar
  const tr = rng(12);
  let look = LOOK.areal, decor = new THREE.Group();
  /** @type {THREE.Object3D[]} */ let boats = [];
  const palm = (/** @type {number} */ s) => {
    const g = group(cyl(0.3, 0.5, 6, 0x9a6b3f, 0, 3, 0, 6));
    for (let i = 0; i < 6; i++) { const l = box(0.9, 0.15, 3.6, 0x3f9f4a, 0, 0, 1.7), h = group(l); h.position.y = 6; h.rotation.set(0.35, i * 1.05, 0, 'YXZ'); g.add(h); }
    g.scale.setScalar(s); return g;
  };
  const boat = (/** @type {number} */ color) => group(box(3, 1.2, 8, color, 0, 0.7, 0), box(2.4, 1, 2, color, 0, 0.8, 4.6), box(2, 1.6, 2.4, 0xf8fafc, 0, 2, -1.4), cyl(0.12, 0.12, 6, 0x7c4a21, 0, 4, 1));
  /** @param {string} id */
  function decorate(id) {
    look = LOOK[id] || LOOK.areal; boats = [];
    scene.remove(decor); decor.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); decor = new THREE.Group(); scene.add(decor);
    ground.material.color.setHex(look.grass); water.material.color.setHex(look.water);
    scene.background = new THREE.Color(look.sky); scene.fog = new THREE.Fog(look.sky, 260, 520);
    const r = rng(12), put = (/** @type {THREE.Object3D} */ o, /** @type {number} */ x, /** @type {number} */ z) => { o.position.set(x, GROUND, z); o.rotation.y = r() * 6.28; decor.add(o); };
    const strip = (/** @type {number} */ d, /** @type {number} */ color, /** @type {number} */ z, /** @type {number} */ up) => { const m = box(840, 0.1, d, color, 0, GROUND + up, z); decor.add(m); };
    if (id === 'rio') { strip(34, 0xc9ab6d, -72, 0.12); strip(30, look.water, -73, 0.2); }
    if (id === 'praia') { strip(400, 0xf5ecd0, -262, 0.12); strip(400, 0x35c4d6, -266, 0.2); strip(400, 0x149bb8, -282, 0.28); }
    if (id === 'rio' || id === 'praia') for (let i = 0; i < 3; i++) { const b = boat([0xdc2626, 0x2563eb, 0xf59e0b][i]); b.position.set(-60 + i * 55, GROUND + 0.3, id === 'rio' ? -68 - i * 4 : -78 - i * 9); b.rotation.y = Math.PI / 2; boats.push(b); decor.add(b); }
    for (let i = 0; i < 70; i++) {
      const a = r() * 6.28, near = id === 'praia' || id === 'deserto' ? 50 : 62, d = near + r() * 110, x = Math.cos(a) * d, z = Math.sin(a) * d, s = 0.9 + r() * 0.9;
      if ((z > 40 && z < 95) || (id === 'rio' && z < -52 && z > -92) || (id === 'praia' && z < -56)) continue;
      if (id === 'praia') { if (i % 3) put(palm(s), x, z); else { const u = group(cyl(0.15, 0.15, 4, 0xf8fafc, 0, 2, 0, 6), cyl(0.2, 2.6, 1, [0xef4444, 0x3b82f6, 0xfacc15][i % 9 / 3 | 0], 0, 4.2, 0, 8)); put(u, x, z); } }
      else if (id === 'deserto') {
        if (i % 3 === 0) put(group(cyl(0.7, 0.8, 6, 0x4f8f4a, 0, 3, 0, 8), box(2.6, 0.8, 0.8, 0x4f8f4a, 1.2, 3, 0), box(0.8, 2.4, 0.8, 0x4f8f4a, 2.4, 4, 0)), x, z);
        else { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1 + r() * 3, 0), mat(i % 2 ? 0xb8763c : 0x9c6230)); put(m, x, z); }
      } else put(tree(s, look.trees[i % 3]), x, z);
    }
  }
  decorate('areal');
  const planted = Array.from({ length: 56 }, (_, i) => { const a = Math.PI * (0.92 + 1.16 * ((i * 0.618) % 1)), d = RADIUS + 3 + tr() * 12, t = tree(0.55 + tr() * 0.6, [0x65b741, 0x86c232, 0x4caf50][i % 3]); t.position.set(Math.cos(a) * d, GROUND, Math.sin(a) * d); t.visible = false; scene.add(t); return t; });
  const capy = Array.from({ length: 4 }, (_, i) => { const g = group(box(1.6, 1.5, 2.8, 0x9a6b3f, 0, 1.3, 0), box(1.1, 1.1, 1.3, 0x8a5c33, 0, 2.1, 1.7), box(0.35, 0.8, 0.35, 0x6b4423, -0.5, 0.3, 0.8), box(0.35, 0.8, 0.35, 0x6b4423, 0.5, 0.3, -0.8)); g.position.set(-34 + i * 5, GROUND, 40 + i * 2.5); g.rotation.y = 1 + i; g.visible = false; scene.add(g); return g; });

  // achados: figurinha que salta da areia
  /** @type {Map<number, { s: THREE.Sprite, t: number }>} */
  const pops = new Map();

  // gotas e grãos
  const MAX = 260, PP = new Float32Array(MAX * 3).fill(-99), PC = new Float32Array(MAX * 3), vel = new Float32Array(MAX * 3), life = new Float32Array(MAX), floorY = new Float32Array(MAX);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(PP, 3)); pg.setAttribute('color', new THREE.BufferAttribute(PC, 3));
  const dots = new THREE.Points(pg, new THREE.PointsMaterial({ size: 1.1, vertexColors: true }));
  dots.frustumCulled = false;
  scene.add(dots);
  let next = 0;
  // seu dedo (branco) e o da outra pessoa (rosa)
  const rings = [0xffffff, 0xff5fb0].map((color) => { const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthTest: false })); m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); return m; });
  // seta em cima da máquina que cada um dirige
  const arrows = [0xffffff, 0xff5fb0].map((color) => { const m = new THREE.Mesh(new THREE.ConeGeometry(1.8, 3.6, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true })); m.visible = false; m.renderOrder = 5; scene.add(m); return m; });

  /** @type {Map<any, { g: THREE.Group, arm: THREE.Object3D, pipe: THREE.Mesh | null, a: number, yaw: number, lean: THREE.Quaternion }>} */
  const machines = new Map();
  /** @type {Map<any, { g: THREE.Group, sand: THREE.Object3D, x: number, from: number }>} */
  const trucks = new Map();
  const LANE = { kombi: 8, toco: 12, truck: 14, carreta: 20 };
  const tilt = new THREE.Euler(), lean = new THREE.Quaternion(), spin = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
  const view = { x: 0, z: 19, dist: 168 };
  let me = 1;
  let W = 1, H = 1, below = 0, above = 0, clock = 0;

  const api = {
    view,
    /** @param {number} top @param {number} bottom pixels cobertos pelo painel */
    resize(top, bottom) {
      W = window.innerWidth; H = window.innerHeight; above = top; below = bottom;
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setSize(W, H, false);
      cam.aspect = W / H;
      cam.setViewOffset(W, H, 0, (below - above) / 2, W, H);
      cam.updateProjectionMatrix();
    },
    /** @param {string} id */
    place(id) { decorate(id); },
    /** Qual seta e qual anel são os meus na dupla. @param {number} who */
    iam(who) { me = who; },
    /** A câmera acompanha a máquina que você dirige. @param {{ x: number, z: number }} u @param {number} dt */
    follow(u, dt) { const k = Math.min(1, dt * 1.5); view.x += (u.x - view.x) * k; view.z += (u.z + 6 - view.z) * k; },
    home() { view.x = 0; view.z = 19; view.dist = 168; },
    /** @param {number} f */
    zoom(f) { view.dist = Math.max(45, Math.min(330, view.dist * f)); },
    /** @param {number} dx @param {number} dy em pixels */
    pan(dx, dy) {
      const k = (view.dist * 0.83) / H;
      view.x = Math.max(-70, Math.min(70, view.x - dx * k)); view.z = Math.max(-60, Math.min(90, view.z - dy * k * 1.35));
    },
    /** Ponto do areal sob o dedo. @param {number} px @param {number} py @param {import('./terrain.js').Terrain} T */
    pick(px, py, T) {
      const v = new THREE.Vector3((px / W) * 2 - 1, 1 - (py / H) * 2, 0.5).unproject(cam), d = v.sub(cam.position).normalize(), p = cam.position.clone();
      for (let s = 0; s < 700; s++) {
        p.addScaledVector(d, 1);
        if (p.y > 30) continue;
        const i = Math.round(p.x / 2 + (N - 1) / 2), j = Math.round(p.z / 2 + (N - 1) / 2);
        const h = i < 0 || j < 0 || i >= N || j >= N ? GROUND : Math.max(T.h[j * N + i], T.level);
        if (p.y <= h) return Math.hypot(p.x, p.z) < RADIUS ? { x: p.x, z: p.z } : null;
      }
      return null;
    },
    /** @param {number} x @param {number} y @param {number} z @param {number} n @param {number} color */
    burst(x, y, z, n, color) {
      const c = new THREE.Color(color);
      for (let i = 0; i < n; i++) {
        const k = next = (next + 1) % MAX;
        PP.set([x + (Math.random() - 0.5) * 3, y + 0.5, z + (Math.random() - 0.5) * 3], k * 3);
        PC.set([c.r, c.g, c.b], k * 3);
        vel.set([(Math.random() - 0.5) * 6, 3 + Math.random() * 5, (Math.random() - 0.5) * 6], k * 3);
        life[k] = 1.6; floorY[k] = y - 0.5;
      }
    },
    /** @param {number} id @param {import('./sim.js').Game} S */
    find(id, S) {
      const f = S.finds[id], cv = document.createElement('canvas');
      cv.width = cv.height = 96;
      const g = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d'));
      g.font = '72px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(S.place.finds[id].emoji, 48, 54);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false }));
      s.scale.setScalar(9); s.position.set(f.x, 6, f.z);
      scene.add(s); pops.set(id, { s, t: 0 });
    },
    /** @param {{ x: number, z: number, r: number } | null} p @param {import('./terrain.js').Terrain} T @param {number} [who] 0 eu, 1 a outra pessoa */
    brush(p, T, who = 0) {
      const ring = rings[who];
      ring.visible = !!p;
      if (!p) return;
      const i = Math.round(p.x / 2 + (N - 1) / 2), j = Math.round(p.z / 2 + (N - 1) / 2);
      ring.position.set(p.x, Math.max(0, T.h[j * N + i]) + 0.4, p.z); ring.scale.setScalar(p.r);
    },
    /** @param {import('./terrain.js').Terrain} T */
    land(T) {
      for (let k = 0; k < N * N; k++) {
        const y = T.h[k], thick = y - T.floor[k], n = noise[k];
        P[k * 3 + 1] = y;
        let r, g, b;
        if (T.floor[k] >= GROUND) { r = look.sand[0]; g = look.sand[1]; b = look.sand[2]; } // fica embaixo do chão em volta
        else if (thick < 0.12) { r = 0.2; g = 0.2; b = 0.1; } // fundo de argila
        else { const wet = Math.max(0, Math.min(1, (T.level + 1.4 - y) / 1.6)); const s = look.sand; r = s[0] * (1 - 0.46 * wet); g = s[1] * (1 - 0.45 * wet); b = s[2] * (1 - 0.37 * wet); }
        C[k * 3] = r * n; C[k * 3 + 1] = g * n; C[k * 3 + 2] = b * n;
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
      geo.computeVertexNormals();
    },
    /** @param {import('./sim.js').Game} S @param {number} dt */
    draw(S, dt) {
      clock += dt;
      water.position.y = S.T.level + 0.03 + Math.sin(clock * 1.3) * 0.04;
      sun.intensity = S.rain > 0 ? (S.place.weather === 'vento' ? 1.9 : 1.1) : 2.6;
      if (S.rain > 0 && S.place.weather === 'vento') api.burst(-60 + Math.random() * 110, 6 + Math.random() * 14, -40 + Math.random() * 80, 2, 0xe9b06a);
      boats.forEach((b, i) => { b.position.x += dt * (1.5 + i * 0.6); if (b.position.x > 110) b.position.x = -110; b.position.y = GROUND + 0.3 + Math.sin(clock * 1.6 + i) * 0.15; });
      for (const a of arrows) a.visible = false;
      const cap = capacity(S), size = (/** @type {number} */ v) => Math.cbrt(Math.min(1, v / cap)) * (0.55 + S.yard * 0.1);
      rawPile.scale.setScalar(Math.max(0.001, size(S.raw))); cleanPile.scale.setScalar(Math.max(0.001, size(S.clean)));
      sieve.visible = S.sieve > 0;
      sieve.scale.setScalar(0.55 + S.sieve * 0.12);
      if (S.raw > 0 && wash(S)) drum.rotation.x += dt * 4;
      planted.forEach((t, i) => { t.visible = S.over || i < count(S, 'mudas') * 7; });
      capy.forEach((g, i) => { g.visible = S.over || S.boost > 0; g.position.y = GROUND + Math.abs(Math.sin(clock * 3 + i)) * 0.3; });

      // máquinas
      for (const [u, m] of machines) if (!S.units.includes(u)) { scene.remove(m.g); if (m.pipe) scene.remove(m.pipe); machines.delete(u); }
      for (const u of S.units) {
        let m = machines.get(u);
        const wet = MACHINES.find((x) => x.id === u.k)?.kind === 'wet';
        if (!m) {
          const made = machineModel(u.k);
          m = { ...made, pipe: null, a: 0, yaw: 0, lean: new THREE.Quaternion() };
          if (wet) { m.pipe = cyl(0.45, 0.45, 1, 0x1f2937, 0, 0, 0, 6); scene.add(m.pipe); }
          machines.set(u, m); m.g.position.set(u.x, GROUND, u.z); scene.add(m.g);
        }
        const g = m.g, k = Math.min(1, dt * 8);
        const i = Math.max(0, Math.min(N - 1, Math.round(u.x / 2 + (N - 1) / 2))), j = Math.max(0, Math.min(N - 1, Math.round(u.z / 2 + (N - 1) / 2)));
        const at = (/** @type {number} */ a, /** @type {number} */ b) => S.T.h[Math.max(0, Math.min(N - 1, j + b)) * N + Math.max(0, Math.min(N - 1, i + a))];
        const floats = wet && S.T.h[j * N + i] < S.T.level - 0.4;
        const y = Math.max(wet ? S.T.level : S.T.level - 0.7, S.T.h[j * N + i]);
        g.position.x += (u.x - g.position.x) * k; g.position.z += (u.z - g.position.z) * k; g.position.y += (y + (wet ? Math.sin(clock * 2 + u.x) * 0.12 : 0) - g.position.y) * k;
        const turn = Math.atan2(u.tx - u.x, u.tz - u.z);
        if (Math.hypot(u.tx - u.x, u.tz - u.z) > 1) m.yaw += Math.atan2(Math.sin(turn - m.yaw), Math.cos(turn - m.yaw)) * Math.min(1, dt * (wet ? 1.2 : 3));
        // acompanha a inclinação do terreno; a balsa só balança com a onda
        const sx = floats ? Math.sin(clock * 1.7 + u.z) * 0.025 : Math.atan((at(0, 1) - at(0, -1)) / 4), sz = floats ? Math.sin(clock * 1.4 + u.x) * 0.03 : Math.atan((at(1, 0) - at(-1, 0)) / 4);
        tilt.set(sx, 0, -sz); lean.setFromEuler(tilt); m.lean.slerp(lean, Math.min(1, dt * 4));
        spin.setFromAxisAngle(UP, m.yaw); g.quaternion.copy(m.lean).multiply(spin);
        if (u.busy) m.a += dt * 4;
        if (wet) m.arm.position.y = 2.6 + Math.sin(m.a) * 0.4 - Math.min(3, Math.max(0, S.T.level - S.T.h[j * N + i] - 5) * 0.4);
        else if (u.k === 'roda') m.arm.rotation.x = m.a * 0.7;
        else if (u.k === 'dragline') m.arm.position.y = 4 + Math.sin(u.cycle * 6.283 + 1.57) * 3.4;
        else m.arm.rotation.x = Math.sin(u.cycle * 6.283 - 1.57) * 0.5; // desce, enche e sobe com o balde
        g.visible = !S.over; if (m.pipe) m.pipe.visible = !S.over; // no fim, a frota vai embora e fica o lago
        if (S.over) continue;
        if (u.drive) { const a = arrows[u.drive === me ? 0 : 1]; a.visible = true; a.position.set(g.position.x, g.position.y + 11 + Math.sin(clock * 5) * 0.8, g.position.z); a.rotation.y = clock * 2; }
        if (u.busy && Math.random() < dt * 3) api.burst(wet ? u.x : u.tx, Math.max(y, 0), wet ? u.z : u.tz, 1, wet ? 0xbfe9f5 : 0xe0b76a);
        if (m.pipe) {
          const a = g.position, b = new THREE.Vector3(RAW.x, GROUND + 3 + S.yard * 0.4, RAW.z - 3), d = b.clone().sub(a);
          m.pipe.position.copy(a).addScaledVector(d, 0.5); m.pipe.position.y = (a.y + b.y) / 2 + 0.6;
          m.pipe.scale.set(g.scale.x, d.length(), g.scale.x);
          m.pipe.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
          if (u.busy && Math.random() < dt * 8) api.burst(b.x, b.y, b.z, 1, 0x9fdcf0);
        }
      }

      // caminhões: fila antes do monte, saem pela direita e voltam pela esquerda
      for (const [u, m] of trucks) if (!S.hauls.includes(u)) { scene.remove(m.g); trucks.delete(u); }
      let line = 0, rail = 0;
      for (const h of [...S.hauls].sort((a, b) => Number(b.st === 'load') - Number(a.st === 'load'))) {
        const train = h.k === 'trem';
        let m = trucks.get(h);
        if (!m) { const made = truckModel(h.k); m = { ...made, x: -150, from: 0 }; trucks.set(h, m); m.g.scale.setScalar(1.25); scene.add(m.g); }
        const stop = CLEAN.x + 2;
        if (h.st === 'go') {
          // arranca de onde carregou, acelerando; volta freando até o fim da fila
          const q = h.t * 2;
          m.x = h.t < 0.5 ? m.from + q * q * 190 : -90 - 100 * (2 - q);
        } else {
          // cada um tem sua vaga na fila: ninguém para em cima do outro
          const want = train ? stop - rail++ * 56 : stop - line;
          if (!train) line += LANE[/** @type {keyof typeof LANE} */ (h.k)] * 1.25;
          m.x += Math.max(-70 * dt, Math.min(70 * dt, want - m.x));
          m.from = m.x;
        }
        m.g.position.set(m.x, GROUND + (h.stuck > 0 ? -0.2 : 0.3), train ? RAIL : ROAD + (h.st === 'go' && h.t < 0.5 ? 1.6 : -1.6));
        // a carga abaixa a suspensão; na arrancada a frente levanta, na freada mergulha
        const full = h.load > 0 ? (h.st === 'load' ? h.t : 1) : 0;
        m.g.position.y -= full * 0.18;
        m.g.rotation.z = h.stuck > 0 ? 0.12 : train || h.st !== 'go' ? 0 : h.t < 0.5 ? 0.025 : -0.02;
        m.sand.visible = full > 0; m.sand.scale.y = Math.max(0.05, full);
        if (h.st === 'load' && Math.random() < dt * 12) api.burst(m.x - 4, GROUND + 5, m.g.position.z, 1, 0xf0d59a);
      }

      for (const [id, p] of pops) { p.t += dt; p.s.position.y = 6 + p.t * 5; p.s.material.opacity = Math.min(1, 3 - p.t); if (p.t > 3) { scene.remove(p.s); p.s.material.map?.dispose(); p.s.material.dispose(); pops.delete(id); } }
      for (let k = 0; k < MAX; k++) {
        if (life[k] <= 0) continue;
        life[k] -= dt; vel[k * 3 + 1] -= 9.8 * dt;
        for (let c = 0; c < 3; c++) PP[k * 3 + c] += vel[k * 3 + c] * dt;
        if (life[k] <= 0 || (vel[k * 3 + 1] < 0 && PP[k * 3 + 1] < floorY[k])) { life[k] = 0; PP[k * 3 + 1] = -99; }
      }
      pg.attributes.position.needsUpdate = true; pg.attributes.color.needsUpdate = true;

      if (S.over) view.x = Math.sin(clock * 0.15) * 14;
      cam.position.set(view.x, view.dist * 0.74, view.z + view.dist * 0.67);
      cam.lookAt(view.x, 0, view.z);
      renderer.render(scene, cam);
    },
  };
  return api;
}
