// scene.js — a cena 3D: dunas, cais, guindastes, farol, triciclo e tempestade.
import * as THREE from 'three';
import { surface, sky, skyLight, trails, spray, finish } from '../../freada/src/effects.js';
import { autoQuality, MAX_Q } from '../../freada/src/looks.js';
import * as W from './world.js';
import { speed, lead, target } from './sim.js';
import { LOOK, setLook, dustyAir, sea, puddles, stormWall, sandblow, marker } from './fx.js';
import { kit, paint, buildRide, buildGear, buildCrane, buildShed, buildBoat, buildLighthouse } from './models.js';

/** número sorteado, sempre igual para o mesmo n @param {number} n */
const rnd = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

/** brilho redondo, calculado ponto a ponto */
function glowTex() {
  const n = 64, px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) px.set([255, 255, 255, Math.round(Math.max(0, 1 - Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2)) ** 2.2 * 255)], (y * n + x) * 4);
  const t = new THREE.DataTexture(px, n, n);
  t.colorSpace = THREE.SRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
/** Altura da areia que se vê; igual à da física onde se anda. @param {number} s @param {number} off */
function land(s, off) {
  const o = Math.sign(off) * Math.min(Math.abs(off), 29), far = Math.max(0, Math.abs(off) - 29);
  let y = W.road(Math.max(0, s), o) - (W.isOpen(s) ? 0 : 0.12);
  y += (Math.sin(s / 23 + off / 17) * 2.4 + Math.sin(s / 61 - off / 11) * 2) * W.smooth(far / 25);
  if (off > 0) { const k = Math.max(0, 40 - off) * 1.6; y -= 12 * Math.min(W.coast(s - k).right, W.coast(s + k).right) * W.smooth((off - W.half(s)) / 12); }
  return y - 12 * W.coast(s).left;
}
/** Texturas são caras de calcular: ficam guardadas entre uma fase e outra. @type {Map<string, THREE.MeshStandardMaterial>} */
const stock = new Map();
/** @param {string} k @param {() => THREE.MeshStandardMaterial} make */
const kept = (k, make) => { let m = stock.get(k); if (!m) { m = make(); stock.set(k, m); } return m; };

/** @param {THREE.Object3D} root */
function trash(root) {
  root.traverse((o) => {
    const m = /** @type {THREE.Mesh} */ (o); m.geometry?.dispose(); /** @type {any} */ (o).isInstancedMesh && /** @type {any} */ (o).dispose();
    for (const k of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) k.dispose();
  });
}

/** @param {HTMLCanvasElement} canvas @param {{ quality: number, auto: boolean, onQuality?: (q: number) => void }} opt */
export function createScene(canvas, opt) {
  let q = Math.max(0, Math.min(MAX_Q, opt.quality));
  let auto = opt.auto ? autoQuality(q) : null;
  setLook(W.COURSE.look);
  const zones = W.ZONES.map((z, i) => ({ ...z, from: i ? W.ZONES[i - 1].to : 0, to: Math.min(z.to, W.LENGTH), ...W.PLACE[z.kind], prev: W.ZONES[i - 1], next: W.ZONES[i + 1] }));
  const walled = (/** @type {import('./world.js').Zone | undefined} */ z) => !!z && !W.PLACE[z.kind].open;
  /** partes que só aparecem perto @type {{ o: THREE.Object3D, a: number, b: number }[]} */
  const parts = [];
  // o motor cria uns marcadores e imagens de 1 ponto que nunca devolve: anota para soltar junto com a cena
  const GL = WebGL2RenderingContext.prototype, mkF = GL.createFramebuffer, mkT = GL.createTexture, litter = { f: /** @type {WebGLFramebuffer[]} */ ([]), t: /** @type {WebGLTexture[]} */ ([]) };
  GL.createFramebuffer = function () { const o = mkF.call(this); litter.f.push(o); return o; }; GL.createTexture = function () { const o = mkT.call(this); litter.t.push(o); return o; };
  let renderer = /** @type {THREE.WebGLRenderer} */ (/** @type {unknown} */ (null));
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } finally { GL.createFramebuffer = mkF; GL.createTexture = mkT; }
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = LOOK.expo;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.3, 900);
  const time = { value: 0 }, den = { value: LOOK.haze };
  // o sol fica na direção do farol, para a pista molhada brilhar
  const alt = LOOK.sunAlt * Math.PI / 180, az = W.pose(W.LENGTH * 0.8).a + LOOK.sunAz * Math.PI / 180;
  const sunDir = new THREE.Vector3(Math.cos(az) * Math.cos(alt), Math.sin(alt), Math.sin(az) * Math.cos(alt));
  dustyAir(sunDir);
  const fog = new THREE.Fog(LOOK.fog, den.value, 1);
  scene.fog = fog;
  const L = /** @type {any} */ (LOOK), dome = sky(L, sunDir), env = skyLight(renderer, dome);
  scene.add(dome); scene.environment = env.texture; scene.environmentIntensity = LOOK.env;
  scene.add(new THREE.HemisphereLight(LOOK.sky, LOOK.soil, LOOK.fill));
  const sun = new THREE.DirectionalLight(LOOK.sun, LOOK.power), SH = 42;
  Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 1, far: 260 });
  sun.shadow.normalBias = 0.05; sun.shadow.bias = -0.0006; sun.shadow.radius = 2.5; sun.shadow.mapSize.set(1536, 1536);
  scene.add(sun, sun.target);
  const glow = glowTex(), water = sea(sunDir, time, den);
  water.position.y = W.SEA; scene.add(water);

  /** @type {{ m: THREE.Mesh, rich: THREE.Material, plain: THREE.Material }[]} */
  const floors = [];
  /** @type {Map<THREE.Material, THREE.Material>} */
  const plains = new Map();
  const floor = (/** @type {THREE.Mesh} */ m) => {
    const rich = /** @type {THREE.MeshStandardMaterial} */ (m.material);
    let plain = plains.get(rich);
    if (!plain) { plain = new THREE.MeshLambertMaterial({ map: rich.map, color: rich.color, vertexColors: rich.vertexColors, side: rich.side }); plains.set(rich, plain); }
    floors.push({ m, rich, plain }); m.receiveShadow = true; scene.add(m);
    return m;
  };
  /** malha ao longo da estrada, em pedaços para só desenhar os que aparecem */
  const grid = (/** @type {number} */ s0, /** @type {number} */ s1, /** @type {number} */ ds, /** @type {number[]} */ offs, /** @type {(s: number, o: number) => number} */ h, /** @type {THREE.Material} */ mat, /** @type {((s: number, o: number) => number) | null} */ shade = null, wide = (/** @type {number} */ _s) => 1) => {
    for (let a = s0; a < s1; a += 120) {
      const b = Math.min(s1, a + 120), n = Math.max(1, Math.round((b - a) / ds)), pos = [], uv = [], col = [], idx = [], k = offs.length;
      for (let i = 0; i <= n; i++) for (const o0 of offs) {
        const s = a + ((b - a) * i) / n, o = o0 * wide(s), p = W.at(s, o), c = shade ? shade(s, o) : 1;
        pos.push(p.x, h(s, o), p.z); uv.push(p.x, p.z); col.push(c, c, c);
      }
      for (let i = 0; i < n; i++) for (let j = 0; j < k - 1; j++) { const v = i * k + j; idx.push(v, v + 1, v + k, v + 1, v + k + 1, v + k); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx); g.computeVertexNormals();
      parts.push({ o: floor(new THREE.Mesh(g, mat)), a, b });
    }
  };

  // ---- areia ----
  const sand = kept('areia', () => surface({ colors: [0xa06a3c, 0xcf9158], size: 11, cells: 5, bump: 2.6, rough: [0.75, 1], seed: 11, grain: 0.35 }));
  const salt = kept('sal', () => surface({ colors: [0xc9c2b6, 0xf4efe6], size: 9, cells: 7, bump: 1.6, rough: [0.45, 0.9], seed: 23, grain: 0.3 }));
  sand.vertexColors = salt.vertexColors = true;
  const L1 = [-75, -60, -48, -38, -30, -25, -20, -17, -14, -12, -9, -6, -3, 0, 3, 6, 9, 12, 14, 17, 20, 25, 30, 38, 48, 60, 75];
  const track = (/** @type {number} */ s, /** @type {number} */ o) => (Math.abs(o) < 7 ? 0.74 + 0.1 * Math.abs(Math.sin(o * 0.9)) : 1) * (0.92 + 0.08 * Math.sin(s / 9 + o));
  for (const z of zones) {
    if (z.open) grid(z.prev ? (walled(z.prev) ? z.from - 60 : z.from) : -90, walled(z.next) ? z.to + 60 : z.to, z.kind === 'dunas' ? 2.5 : 4, L1, land, z.kind === 'salina' ? salt : sand, track);
    else if (!z.sea) grid(z.prev ? (walled(z.prev) ? (W.PLACE[z.prev.kind].sea ? z.from - 60 : z.from) : z.from + 60) : -90, z.next ? (walled(z.next) ? (W.PLACE[z.next.kind].sea ? z.to + 70 : z.to) : z.to - 60) : z.to, 6, L1.filter((o) => o <= -9), land, sand);
  }

  // ---- cais, pátio e quebra-mar ----
  const deckMat = kept('piso', () => surface({ colors: [0x37302b, 0x6b5a4b], n: 512, size: 17, cells: 4, bump: 1.1, rough: [0.1, 0.8], seed: 37, grain: 0.35, ice: true }));
  const wallMat = kept('muro', () => surface({ colors: [0x5a4a3c, 0x8a7259], size: 9, cells: 5, bump: 2, rough: [0.7, 1], seed: 5 }));
  const wood = kept('madeira', () => surface({ colors: [0x5c4028, 0x8a6440], size: 5, cells: 3, bump: 2, rough: [0.6, 0.95], seed: 61 }));
  for (const m of [wallMat, wood]) m.side = THREE.DoubleSide;
  /** perfil atravessado, varrido ao longo da estrada @param {number} s0 @param {number} s1 @param {(s: number) => [number, number][]} prof @param {THREE.Material} mat */
  const sweep = (s0, s1, prof, mat, ds = 4, cast = false) => {
    for (let a = s0; a < s1; a += 160) {
      const b = Math.min(s1, a + 160), n = Math.max(1, Math.ceil((b - a) / ds)), pos = [], uv = [];
      const row = (/** @type {number} */ s) => prof(s).map(([o, y]) => { const p = W.at(s, o); return [p.x, y, p.z, s, o + y]; });
      for (let i = 0; i < n; i++) {
        const A = row(a + ((b - a) * i) / n), B = row(a + ((b - a) * (i + 1)) / n);
        for (let j = 0; j < A.length - 1; j++) for (const v of [A[j], A[j + 1], B[j], A[j + 1], B[j + 1], B[j]]) { pos.push(v[0], v[1], v[2]); uv.push(v[3], v[4]); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); m.castShadow = cast; floor(m); parts.push({ o: m, a, b });
    }
  };
  for (const z of zones) if (!z.open) {
    const cuts = [walled(z.prev) || !z.prev ? z.from : z.from - 4, ...W.GAPS.filter((g) => g.s0 > z.from && g.s1 < z.to).flatMap((g) => [g.s0, g.s1]), !z.next || !walled(z.next) ? z.to + 4 : z.to];
    for (let i = 0; i < cuts.length; i += 2) {
      const s0 = cuts[i], s1 = cuts[i + 1], y = (/** @type {number} */ s) => W.road(s, 0);
      if (z.kind !== 'ponte') {
        grid(s0, s1, 4, [-1, -0.5, 0, 0.5, 1], y, deckMat, null, W.half);
        sweep(s0, s1, (s) => { const h = W.half(s); return [[-h - 0.35, -7], [-h - 0.35, y(s) + 0.85], [-h + 0.15, y(s) + 0.85], [-h + 0.15, y(s)]]; }, wallMat, 4, true);
        sweep(s0, s1, (s) => { const h = W.half(s); return [[h - 0.15, y(s)], [h - 0.15, y(s) + 0.85], [h + 0.35, y(s) + 0.85], [h + 0.35, -7]]; }, wallMat, 4, true);
        continue;
      }
      // ponte de madeira: tábuas, corrimão e estacas no mar
      sweep(s0, s1, (s) => { const h = W.half(s) + 0.25; return [[-h, -0.35], [-h, 0], [0, 0], [h, 0], [h, -0.35], [-h, -0.35]]; }, wood, 4, true);
      for (const side of [-1, 1]) for (const h of [0.55, 0.95]) sweep(s0, s1, (s) => { const o = side * W.half(s); return [[o - 0.05, h - 0.06], [o - 0.05, h + 0.06], [o + 0.05, h + 0.06], [o + 0.05, h - 0.06]]; }, wood, 4, true);
      for (let a = s0; a < s1; a += 160) {
        const b = Math.min(s1, a + 160), K = kit();
        for (let s = a + 0.4; s < b; s += 1.3) { const p = W.at(s, 0); K.box(Math.round(s * 7) % 3 ? 0x5e4329 : 0x8a6842, p.x, 0.012, p.z, 0.07, 0.02, W.half(s) * 2, [0, -p.a, 0]); }
        for (let s = a + 1; s < b; s += 5) for (const side of [-1, 1]) { const p = W.at(s, side * W.half(s)); K.box(0x4e3823, p.x, 0.5, p.z, 0.14, 1.05, 0.14, [0, -p.a, 0]); }
        for (let s = a + 6; s < b; s += 14) for (const side of [-1, 1]) { const p = W.at(s, side * (W.half(s) - 0.4)), q = W.at(s, -side * (W.half(s) - 0.6)); K.bar(0x46321f, [p.x, -0.3, p.z], [p.x, -7, p.z], 0.22, 0.26).bar(0x4e3823, [p.x, -0.4, p.z], [q.x, W.SEA, q.z], 0.09); }
        const m = K.mesh(paint(0.85, 0)); scene.add(m); parts.push({ o: m, a, b });
      }
    }
  }
  // tampas dos buracos, rampas e tábuas
  for (const g of W.GAPS) {
    for (const s of [g.s0, g.s1]) { const p = W.at(s, 0), m = new THREE.Mesh(new THREE.PlaneGeometry(W.half(s) * 2, 7).translate(0, -3.5, 0), wallMat); m.position.set(p.x, 0, p.z); m.rotation.y = -p.a + Math.PI / 2; floor(m); }
    sweep(g.s0 - 1, g.s1 + 1, () => [[g.plank - W.PLANK, -0.2], [g.plank - W.PLANK, 0.04], [g.plank + W.PLANK, 0.04], [g.plank + W.PLANK, -0.2]], wood, 2, true);
  }
  for (const r of W.RAMPS) {
    const end = r.s + r.len + (r.deck || 0), top = (/** @type {number} */ s, /** @type {number} */ o) => W.road(s, o) + r.h * Math.min(1, (s - r.s) / r.len);
    sweep(r.s, end, (s) => [[r.off - r.w, W.road(s, r.off) - 0.3], [r.off - r.w, top(s, r.off - r.w) + 0.02], [r.off, top(s, r.off) + 0.02], [r.off + r.w, top(s, r.off + r.w) + 0.02], [r.off + r.w, W.road(s, r.off) - 0.3]], wood, 1, true);
    const K = kit();
    for (let s = r.s + 0.5; s < end; s += 1) { const p = W.at(s, r.off); K.box(Math.round(s) % 2 ? 0x4a3320 : 0x7a5836, p.x, top(s, r.off) + 0.035, p.z, 0.07, 0.03, r.w * 2, [0, -p.a, 0]); }
    for (const side of [-1, 1]) for (let s = r.s + 1; s <= end; s += 5) { const p = W.at(s, r.off + side * r.w), h = top(s, r.off); K.box(0xe08a2c, p.x, h + 0.35, p.z, 0.1, 0.7, 0.1); }
    scene.add(K.mesh(paint(0.8, 0)));
  }

  // ---- poças espelhadas ----
  const flat = []; // no plano XY do espelho: y = -z
  for (const z of zones) if (z.kind === 'salina' || z.kind === 'patio' || z.floor === 'molhado') for (let s = z.from + (walled(z.prev) ? 0 : z.open ? 44 : 10); s < z.to - (z.open ? 48 : 5); s += 6) {
    if (W.GAPS.some((g) => s + 6 > g.s0 && s < g.s1)) continue;
    const h0 = W.half(s) - 0.4, h1 = W.half(s + 6) - 0.4, a = W.at(s, -h0), b = W.at(s, h0), c = W.at(s + 6, -h1), d = W.at(s + 6, h1);
    for (const v of [a, b, c, b, d, c]) flat.push(v.x, -v.z, 0);
  }
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.Float32BufferAttribute(flat, 3)); fg.computeVertexNormals();
  const pool = puddles(fg, time, den);
  pool.position.y = 0.012;
  camera.layers.enable(1);
  /** @type {any} */ (pool).getReflectionCamera(camera).layers.set(0); // o miúdo (camada 1) não aparece no espelho
  sun.shadow.camera.layers.enableAll();
  scene.add(pool);

  // ---- repetidos: caixas, barris, contêineres, postes, pedras ----
  const dummy = new THREE.Object3D(), mats = paint(0.7, 0.15);
  /** @param {THREE.BufferGeometry} g @param {{ x: number, y: number, z: number, a?: number, s?: number, k?: number, c?: number, tilt?: number }[]} list @param {number} [layer] */
  const many = (g, list, layer = 0, cast = true, mat = mats) => {
    /** @type {Map<number, typeof list>} */ const by = new Map(); /** @type {{ m: THREE.InstancedMesh, i: number }[]} */ const where = [];
    for (const p of list) { const k = Math.floor((p.s || 0) / 260); (by.get(k) || by.set(k, []).get(k))?.push(p); }
    for (const [k, l] of by) {
      const m = new THREE.InstancedMesh(g, mat, l.length), c = new THREE.Color();
      l.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(p.tilt || 0, -(p.a || 0), 0); dummy.scale.setScalar(p.k || 1); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
        m.setColorAt(i, c.set(p.c ?? 0xffffff)); where[list.indexOf(p)] = { m, i };
      });
      m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; m.layers.set(layer); scene.add(m); if (list[0].s !== undefined) parts.push({ o: m, a: k * 260, b: k * 260 + 260 });
    }
    return where;
  };
  const crate = kit().box(0x9a7044, 0, 0.55, 0, 1.02, 1.02, 1.02);
  for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) crate.box(0x5c3e22, a, 0.55, b, 0.13, 1.1, 0.13).box(0x5c3e22, 0, 0.55 + a, b, 1.1, 0.13, 0.13).box(0x5c3e22, a, 0.55 + b, 0, 0.13, 0.13, 1.1);
  const barrel = kit().lathe(0x8f3f22, [[0, 0], [0.38, 0], [0.4, 0.04], [0.38, 0.08], [0.38, 0.35], [0.41, 0.38], [0.38, 0.41], [0.38, 0.7], [0.41, 0.73], [0.38, 0.76], [0.38, 1.05], [0.4, 1.1], [0, 1.08]], 16);
  const cone = kit().box(0x2a2420, 0, 0.04, 0, 0.5, 0.08, 0.5).lathe(0xe0682a, [[0.2, 0.08], [0.14, 0.3]], 12).lathe(0xf0e4d0, [[0.14, 0.3], [0.1, 0.45]], 12).lathe(0xe0682a, [[0.1, 0.45], [0.04, 0.7], [0, 0.7]], 12);
  const box = kit().box(0xffffff, 0, 1.3, 0, 6, 2.5, 2.34);
  for (let i = 0; i < 16; i++) for (const z of [-1.2, 1.2]) box.box(0xd8d0c8, -2.8 + i * 0.373, 1.3, z, 0.17, 2.3, 0.07);
  for (const x of [-3, 3]) for (const z of [-1.15, 1.15]) box.box(0x8a8078, x, 1.3, z, 0.16, 2.6, 0.16);
  for (const y of [0.06, 2.54]) for (const z of [-1.16, 1.16]) box.box(0x8a8078, 0, y, z, 6.1, 0.14, 0.14);
  for (const z of [-0.55, -0.2, 0.2, 0.55]) box.box(0x8a8078, 3.06, 1.3, z, 0.05, 2.3, 0.05);
  const rockGeo = new THREE.DodecahedronGeometry(1, 1), rp = rockGeo.attributes.position;
  for (let i = 0; i < rp.count; i++) { const k = 0.8 + 0.35 * rnd(Math.round(rp.getX(i) * 9) + Math.round(rp.getY(i) * 9) * 7 + Math.round(rp.getZ(i) * 9) * 13); rp.setXYZ(i, rp.getX(i) * k, rp.getY(i) * k * 0.8, rp.getZ(i) * k); }
  rockGeo.computeVertexNormals();
  const rock = kit().add(rockGeo, 0x8a6a4c).geometry();
  const post = kit().bar(0x4a3c30, [0, 0, 0], [0, 8.6, 0], 0.13, 0.08).box(0x4a3c30, 0, 0.3, 0, 0.45, 0.6, 0.45).bar(0x4a3c30, [0, 8.5, 0], [0, 8.9, 2.4], 0.06).box(0x3a2e24, 0, 8.86, 2.5, 0.3, 0.14, 0.8).geometry();
  const TINT = [0xb0522c, 0x4f6f78, 0xb8883a, 0x7d3a2a, 0x8a8f86, 0x5f6b48];
  // mato que rola: um novelo de galhos; e barril deitado, solto na pista
  const bush = kit(); for (let i = 0; i < 11; i++) bush.add(new THREE.TorusGeometry(0.5 + rnd(i) * 0.12, 0.022, 4, 14).rotateX(rnd(i * 3) * 3).rotateY(rnd(i * 5) * 3).translate(0, 0.6, 0), i % 2 ? 0x8a6a3c : 0x6b4f2c);
  const roll = kit().add(barrel.geometry().clone().translate(0, -0.55, 0).rotateX(Math.PI / 2).translate(0, 0.42, 0), 0xb0482a).geometry();
  /** onde está cada obstáculo nas malhas repetidas @type {Map<number, { m: THREE.InstancedMesh, i: number, k: number }>} */
  const spotOf = new Map();
  for (const [kind, g] of /** @type {[string, THREE.BufferGeometry][]} */ ([['caixa', crate.geometry()], ['barril', barrel.geometry()], ['cone', cone.geometry()], ['container', box.geometry()], ['pedra', rock], ['poste', post], ['mato', bush.geometry()], ['rolo', roll]])) {
    const list = W.THINGS.filter((t) => t.kind === kind);
    if (!list.length) continue;
    const where = many(g, list.map((t) => ({ x: t.x, y: t.y, z: t.z, s: t.s, a: t.a, c: kind === 'container' ? TINT[t.id % 6] : kind === 'barril' && t.id % 3 === 0 ? 0x8fb0b8 : undefined, k: kind === 'pedra' ? 1.25 : 1 })));
    list.forEach((t, i) => spotOf.set(t.id, { ...where[i], k: kind === 'pedra' ? 1.25 : 1 }));
  }
  const gears = many(buildGear(), W.PIECES.map((p) => ({ x: p.x, y: p.y + 0.85, z: p.z, s: p.s })), 0, false, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.55, emissive: 0xff9a20, emissiveIntensity: 0.42 }));
  // enfeites: pilhas de contêineres, pedras do quebra-mar, bandeirinhas nas dunas
  const stacks = [], stones = [], flags = [];
  for (const z of zones) if (z.kind === 'patio') for (let s = z.from + 18, i = Math.round(s); s < z.to - 2; s += 7.2, i++) for (const side of [-1, 1]) {
    const n = 1 + Math.floor(rnd(i * 2 + side) * 3.4), p = W.at(s, side * (W.half(s) + 2.6));
    if (rnd(i * 5 + side * 3) < 0.14) continue;
    for (let k = 0; k < n; k++) stacks.push({ s, x: p.x, y: k * 2.6, z: p.z, a: p.a + (rnd(i + k * 9) - 0.5) * 0.06, c: TINT[Math.floor(rnd(i * 3 + k + side) * 6)] });
  }
  if (stacks.length) many(box.geometry(), stacks);
  for (const z of zones) if (z.kind === 'quebramar' || z.kind === 'farol') for (let s = z.from + 16, i = Math.round(s); s < z.to + (z.next ? 0 : 40); s += 1.9, i++) for (const side of [-1, 1]) {
    const p = W.at(s, side * (W.half(Math.min(s, W.LENGTH)) + 1.6 + rnd(i * 3 + side) * 4.5));
    if (!W.GAPS.some((g) => s > g.s0 - 3 && s < g.s1 + 3)) stones.push({ s, x: p.x, y: W.SEA - 0.3 + rnd(i + side * 7) * 1.4, z: p.z, a: rnd(i * 7) * 6, k: 1.3 + rnd(i * 11 + side) * 1.5, tilt: rnd(i) * 3, c: 0xb09a86 });
  }
  many(rock, stones, 1, false);
  const flag = kit().bar(0x5a4632, [0, 0, 0], [0, 2.6, 0], 0.05, 0.035).box(0xe0682a, 0.42, 2.25, 0, 0.8, 0.5, 0.03, [0, 0.2, 0.06]).geometry();
  for (const z of zones) if (z.open) for (let s = z.from + 26; s < z.to - 10; s += 26) for (const side of [-1, 1]) { const p = W.at(s, side * (z.half - 2.5)); flags.push({ s, x: p.x, y: W.road(s, side * (z.half - 2.5)) - 0.05, z: p.z, a: p.a + Math.PI }); }
  if (flags.length) many(flag, flags, 1);
  // montes de sal dos lados da salina
  const heap = kit().lathe(0xffffff, [[3.6, 0], [2.6, 0.9], [1.4, 2], [0.5, 2.8], [0, 3]], 14).geometry(), heaps = [];
  for (const z of zones) if (z.kind === 'salina') for (let s = z.from + 30, i = 0; s < z.to - 30; s += 19, i++) for (const side of [-1, 1]) if (rnd(i * 3 + side) < 0.7) { const o = side * (34 + rnd(i * 7 + side) * 22), p = W.at(s, o); heaps.push({ s, x: p.x, y: land(s, o) - 0.2, z: p.z, a: i, k: 0.8 + rnd(i + side * 5) * 0.9, c: 0xf2ece2 }); }
  if (heaps.length) many(heap, heaps);
  // torres de energia sumindo na poeira
  const tower = kit();
  for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) tower.bar(0x4a3a2e, [a * 2.6, 0, b * 2.6], [a * 0.5, 27, b * 0.5], 0.16, 0.1, 5);
  for (let i = 0; i < 6; i++) { const y = i * 4.5, k = 2.6 - 2.1 * (y / 27), k2 = 2.6 - 2.1 * ((y + 4.5) / 27); for (const [x, z, X, Z] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) tower.bar(0x4a3a2e, [x * k, y, z * k], [X * k2, y + 4.5, Z * k2], 0.06, 0.06, 4); }
  for (const y of [19, 24]) tower.box(0x4a3a2e, 0, y, 0, 0.3, 0.3, 11);
  const towers = []; for (let s = 40; s < W.LENGTH - 120; s += 115) if (W.coast(s).left < 0.01) { const p = W.at(s, -47); towers.push({ s, x: p.x, y: land(s, -47) - 1, z: p.z, a: p.a, k: 1.15 }); }
  if (towers.length) many(tower.geometry(), towers, 0, false);
  const wires = [];
  for (let i = 0; i < towers.length - 1; i++) if (towers[i + 1].s - towers[i].s < 120) for (const [h, z] of [[21.6, -5.8], [21.6, 5.8], [27.4, -5.8], [27.4, 5.8]]) {
    const A = towers[i], B = towers[i + 1], pt = (/** @type {typeof A} */ T) => [T.x - Math.sin(T.a) * z, T.y + h, T.z + Math.cos(T.a) * z], a = pt(A), b = pt(B);
    for (let k = 0; k < 8; k++) for (const t of [k / 8, (k + 1) / 8]) wires.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 5 * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t);
  }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
  scene.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x3a2c22 })));

  const put = (/** @type {THREE.Object3D} */ o, /** @type {number} */ s, /** @type {number} */ off, /** @type {number} */ y, turn = 0) => { const p = W.at(s, off); o.position.set(p.x, y, p.z); o.rotation.y = -p.a + turn; scene.add(o); return o; };
  for (const s of W.COURSE.cranes) parts.push({ o: put(buildCrane(W.half(s) - 0.7, -W.half(s) - 6), s, 0, 0), a: s - 20, b: s + 20 });
  const sheds = []; for (const z of zones) if (z.kind === 'cais') for (let s = z.from + 40, i = 0; s < z.to - 10; s += 34, i++) if (!W.COURSE.cranes.some((c) => Math.abs(c - s) < 13)) { const p = W.at(s, -W.half(s) - 17 - rnd(i) * 5); sheds.push({ s, x: p.x, y: -0.1, z: p.z, a: p.a, c: [0xd8a884, 0xffffff, 0xb8c0b8, 0xe0c090][i % 4] }); }
  if (sheds.length) many(buildShed(0x8a5a40), sheds);
  const boats = [];
  for (const z of zones) if (!z.open && z.next) for (let s = z.from + 90, i = Math.round(s); s < z.to - 20; s += 150, i++) { const side = z.sea && i % 2 ? -1 : 1, o = side * (24 + rnd(i) * 14), p = W.at(s, o); boats.push({ s, x: p.x, y: W.SEA - 0.1, z: p.z, k: 1.1, a: p.a + rnd(i * 3) * 2 }); }
  const fleet = boats.length ? many(buildBoat(), boats) : [];
  // farol na sua ilha
  const isle = W.at(W.LENGTH + 20, 0), light = buildLighthouse();
  light.group.position.set(isle.x, 4.5, isle.z); light.group.rotation.y = -isle.a; scene.add(light.group);
  const ig = new THREE.CylinderGeometry(33, 52, 12, 40, 5), ip = ig.attributes.position;
  for (let i = 0; i < ip.count; i++) { const x = ip.getX(i), z = ip.getZ(i), r = Math.hypot(x, z); if (r > 30) { const k = 1 + 0.1 * Math.sin(Math.atan2(z, x) * 7) + 0.05 * Math.sin(Math.atan2(z, x) * 17 + ip.getY(i)); ip.setX(i, x * k); ip.setZ(i, z * k); } }
  const iuv = ig.attributes.uv; for (let i = 0; i < iuv.count; i++) iuv.setXY(i, ip.getX(i) + ip.getY(i), ip.getZ(i));
  ig.computeVertexNormals();
  const isl = new THREE.Mesh(ig, wallMat); isl.position.set(isle.x, -1.56, isle.z); floor(isl);
  const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffc878, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }));
  star.position.set(isle.x, 4.5 + light.top, isle.z); star.layers.set(1); star.renderOrder = 4; scene.add(star);
  // barraca e gente esperando em cada ponto
  for (const [i, j] of W.JOBS.entries()) for (const [k, p] of [j.from, j.to].entries()) {
    if (i === W.JOBS.length - 1 && k === 1) continue;
    const side = p.off <= 0 ? -1 : 1, off = side * (W.half(p.s) - 1.9), y = W.road(p.s, off), K = kit(), c = k ? 0x3f7f8a : 0xc08a3a;
    for (const x of [-1.6, 1.6]) for (const z of [-1, 1]) K.bar(0x4a3a2c, [x, 0, z], [x, 2.5, z], 0.05);
    K.box(c, 0, 2.7, -0.55, 3.8, 0.05, 1.4, [-0.32, 0, 0]).box(c, 0, 2.7, 0.55, 3.8, 0.05, 1.4, [0.32, 0, 0]).box(0x7a5733, 0.9, 0.35, side * 0.3, 0.7, 0.7, 0.7).box(0x7a5733, -0.9, 0.3, side * 0.4, 0.6, 0.6, 0.6);
    for (const z of [-0.09, 0.09]) K.bar(0x33383c, [0, 0, z], [0, 0.85, z], 0.08);
    K.bar(k ? 0x2f6f7a : 0x9a5a2a, [0, 0.8, 0], [0, 1.45, 0], 0.19, 0.16, 12).ball(0x9a6a44, 0, 1.68, 0, 0.13).box(0x6a4a2c, 0, 1.79, 0, 0.36, 0.05, 0.36).bar(0x9a6a44, [0, 1.4, 0.18], [-0.1, 2.0, 0.42], 0.05).bar(0x9a6a44, [0, 1.4, -0.18], [0.05, 0.95, -0.3], 0.05);
    parts.push({ o: put(K.mesh(paint(0.85, 0)), p.s, off, y), a: p.s, b: p.s });
  }

  // ---- luzes dos postes ----
  const lamps = W.THINGS.filter((t) => t.kind === 'poste').map((t) => { const p = W.at(t.s, t.off + 2.6); return new THREE.Vector3(p.x, 8.7 + t.y, p.z); });
  if (!lamps.length) lamps.push(new THREE.Vector3(0, -90, 0));
  const lg = new THREE.BufferGeometry().setFromPoints(lamps);
  const halo = new THREE.Points(lg, new THREE.PointsMaterial({ map: glow, color: new THREE.Color(0xffc070).multiplyScalar(2.2), size: 3.4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  halo.renderOrder = 4; halo.frustumCulled = false; scene.add(halo);
  const spot = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glow, color: 0xffa04a, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), lamps.length);
  lamps.forEach((p, i) => { dummy.position.set(p.x, 0.03, p.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(15, 1, 15); dummy.updateMatrix(); spot.setMatrixAt(i, dummy.matrix); });
  spot.frustumCulled = false; spot.renderOrder = 2; spot.layers.set(1); scene.add(spot);

  // ---- triciclo, marcas, poeira, tempestade ----
  let trike = buildRide('triciclo', { paint: 0xa63a1e, rim: 0xa08d74, scarf: 0xc8452a, extra: 'nada' }); scene.add(trike.group);
  trike.group.rotation.order = 'YZX';
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(13, 6).rotateX(-Math.PI / 2).translate(7.6, 0.06, 0), new THREE.MeshBasicMaterial({ map: glow, color: 0xffd9a0, transparent: true, opacity: LOOK.night ? 0.62 : 0.3, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
  beam.renderOrder = 2; beam.layers.set(1); trike.group.add(beam);
  // à noite o farol ilumina de verdade
  const lampLight = LOOK.night ? new THREE.SpotLight(0xffe2b0, 900, 75, 0.5, 0.7, 1.7) : null;
  if (lampLight) { lampLight.position.set(0.9, 1.5, 0); lampLight.target.position.set(16, 0, 0); trike.group.add(lampLight, lampLight.target); }
  const marks = trails(L), dust = spray(320), blow = sandblow(420), wall = stormWall(sunDir, time), pin = marker(time);
  marks.mesh.layers.set(1); dust.mesh.layers.set(1); blow.mesh.layers.set(1); pin.layers.set(1);
  scene.add(marks.mesh, dust.mesh, blow.mesh, wall, pin);
  const parcel = new THREE.Mesh(crate.geometry(), mats); parcel.castShadow = true; scene.add(parcel);
  const chips = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.09, 0.16), new THREE.MeshStandardMaterial({ roughness: 0.8 }), 72);
  chips.frustumCulled = false; chips.castShadow = true; scene.add(chips);
  const bits = Array.from({ length: 72 }, () => ({ p: new THREE.Vector3(0, -50, 0), v: new THREE.Vector3(), r: new THREE.Vector3(), w: new THREE.Vector3(), t: 0, k: 1 }));
  let bit = 0;
  const cSand = new THREE.Color(0xd19a62), cWet = new THREE.Color(0xc9b8a4), cHot = new THREE.Color(0xffb060), cSpark = new THREE.Color(0xffb060), cSalt = new THREE.Color(0xf2ece2), cSea = new THREE.Color(0xe8dccb);
  const keyL = {}, keyR = {}, keyF = {}, keyG = {};
  let flash = 0, nextBolt = 6;
  const post2 = finish(renderer, L);
  // fantasma: a sua melhor corrida, meio transparente
  const mist = new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.3, depthWrite: false }), spirit = buildRide('triciclo', { paint: 0xffffff, rim: 0xffffff, scarf: 0xffffff, extra: 'nada' });
  spirit.group.traverse((o) => { const m = /** @type {THREE.Mesh} */ (o); if (m.isMesh) { /** @type {THREE.Material} */ (m.material).dispose(); m.material = mist; m.castShadow = m.receiveShadow = false; } });
  spirit.group.visible = false; spirit.group.rotation.order = 'YZX'; scene.add(spirit.group);
  let w = 1, h = 1, orbit = 0, shakeAmt = 0, emit = 0, broken = -1, glare = 0;
  const cam = new THREE.Vector3(), look = new THREE.Vector3(), v3 = new THREE.Vector3(), camYaw = { a: 0, fresh: true };

  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function setQuality() {
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, [1, 1.35, 1.75][q]));
    renderer.setSize(w, h, false);
    post2.size(Math.round(w * renderer.getPixelRatio()), Math.round(h * renderer.getPixelRatio()));
    renderer.shadowMap.enabled = q > 0; sun.castShadow = q > 0; pool.visible = q === 2; blow.mesh.geometry.setDrawRange(0, [360, 600, 840][q]);
    for (const f of floors) f.m.material = q ? f.rich : f.plain;
    dust.mat.uniforms.px.value = h * renderer.getPixelRatio();
  }

  /** o que aconteceu na física vira faísca, tábua e poeira @param {import('./sim.js').Game} R @param {import('./sim.js').Ev} e */
  function react(R, e) {
    const t = R.t, y = t.y - 0.3, puff = (/** @type {number} */ n, /** @type {THREE.Color} */ c, /** @type {number} */ sp, /** @type {number} */ sz, /** @type {number} */ up, x = t.x, z = t.z, yy = y) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, k = sp * (0.4 + Math.random()); dust.emit(x, yy + 0.2, z, [Math.cos(a) * k + t.vx * 0.3, up * Math.random(), Math.sin(a) * k + t.vz * 0.3], c, sz * (0.6 + Math.random()), 0.5 + Math.random() * 0.7); } };
    const v = e.v || 0;
    if (e.e === 'quebra') {
      const o = W.THINGS[e.id || 0], set = spotOf.get(o.id);
      if (set) { dummy.position.set(0, -80, 0); dummy.scale.setScalar(0.001); dummy.updateMatrix(); set.m.setMatrixAt(set.i, dummy.matrix); set.m.instanceMatrix.needsUpdate = true; }
      const col = new THREE.Color(o.kind === 'barril' ? 0x8f3f22 : o.kind === 'cone' ? 0xe0682a : o.kind === 'rolo' ? 0xb0482a : o.kind === 'mato' ? 0x8a6a3c : 0x9a7044);
      for (let k = 0; k < (o.kind === 'cone' ? 3 : 12); k++) { const b = bits[bit]; chips.setColorAt(bit, col); bit = (bit + 1) % bits.length; b.p.set(o.x + Math.random() - 0.5, o.y + 0.3 + Math.random() * 0.8, o.z + Math.random() - 0.5); b.v.set(t.vx * (0.5 + Math.random() * 0.7) + (Math.random() - 0.5) * 7, 2 + Math.random() * 5, t.vz * (0.5 + Math.random() * 0.7) + (Math.random() - 0.5) * 7); b.w.set(Math.random() * 14 - 7, Math.random() * 14 - 7, Math.random() * 14 - 7); b.t = 2.4; b.k = 0.6 + Math.random() * 0.8; }
      if (chips.instanceColor) chips.instanceColor.needsUpdate = true;
      puff(8, cSand, 3, 1, 2, o.x, o.z, o.y + 0.4); shakeAmt = Math.max(shakeAmt, 0.25);
    } else if (e.e === 'peca') { const g = gears[e.id || 0], p = W.PIECES[e.id || 0]; if (g) { dummy.position.set(0, -80, 0); dummy.scale.setScalar(0.001); dummy.updateMatrix(); g.m.setMatrixAt(g.i, dummy.matrix); g.m.instanceMatrix.needsUpdate = true; } puff(5, cHot, 2.5, 0.16, 4, p.x, p.z, p.y + 0.7); } else if (e.e === 'bate' || e.e === 'raspa') { puff(Math.min(14, 3 + v), cHot, 5, 0.18, 4); shakeAmt = Math.max(shakeAmt, Math.min(0.9, v * 0.06)); } else if (e.e === 'pousa') { puff(Math.min(16, v * 2), t.floor === 'areia' ? cSand : cWet, 4, 1, 1.4); shakeAmt = Math.max(shakeAmt, Math.min(0.8, v * 0.07)); } else if (e.e === 'agua') puff(40, cSea, 5, 1.1, 9, e.x, e.z, W.SEA);
  }

  /**
   * @param {import('./sim.js').Game} R @param {number} dt @param {{ ahead?: number, intro?: number, menu?: boolean, shop?: boolean, ghost?: { s: number, off: number, y: number } | null }} [o] intro: 1 = câmera na frente, 0 = atrás
   * @returns {{ x: number, y: number, show: boolean }} onde o alvo aparece na tela (0 a 1)
   */
  function render(R, dt, o = {}) {
    if (auto && auto.frame(dt)) { q = auto.level; setQuality(); opt.onQuality?.(q); }
    time.value += dt;
    if (R.broken.size < broken) for (const [id, set] of spotOf) { const o = W.THINGS[id]; dummy.position.set(o.x, o.y, o.z); dummy.rotation.set(0, -o.a, 0); dummy.scale.setScalar(set.k); dummy.updateMatrix(); set.m.setMatrixAt(set.i, dummy.matrix); set.m.instanceMatrix.needsUpdate = true; }
    broken = R.broken.size;
    for (const e of R.events) react(R, e);
    spirit.group.visible = !!o.ghost;
    if (o.ghost) {
      const g = o.ghost, p = W.at(g.s, g.off), dist = Math.hypot(p.x - R.t.x, p.z - R.t.z), old = spirit.group.position, moved = Math.hypot(p.x - old.x, p.z - old.z);
      if (moved > 0.05) spirit.group.rotation.y = moved < 6 ? -Math.atan2(p.z - old.z, p.x - old.x) : -W.pose(g.s).a;
      old.set(p.x, g.y - 0.32, p.z); mist.opacity = 0.34 * Math.min(1, Math.max(0, (dist - 1.5) / 7)); // some quando está em cima de você
    }
    for (const p of parts) p.o.visible = p.b > R.t.s - 260 && p.a < R.t.s + 560;
    // peças girando e obstáculos que se mexem
    for (const p of W.around(W.PIECES, R.t.s, 20, 170)) { const g = gears[p.id]; if (R.got.has(p.id) || !g) continue; dummy.position.set(p.x, p.y + 0.85 + Math.sin(time.value * 3 + p.s) * 0.08, p.z); dummy.rotation.set(0, time.value * 2.6 + p.s * 0.2, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); g.m.setMatrixAt(g.i, dummy.matrix); g.m.instanceMatrix.needsUpdate = true; }
    for (const o2 of W.near(R.t.s, 30, 320)) {
      if (!o2.move || R.broken.has(o2.id)) continue;
      const set = spotOf.get(o2.id); if (!set) continue;
      W.drift(o2, R.time); dummy.position.set(o2.x, o2.y + (o2.kind === 'mato' ? Math.abs(Math.sin(time.value * 5 + o2.s)) * 0.35 : 0), o2.z);
      dummy.rotation.set(0, 0, 0); dummy.quaternion.setFromAxisAngle(v3.set(Math.cos(W.pose(o2.s).a), 0, Math.sin(W.pose(o2.s).a)), o2.off / 0.5); if (o2.kind === 'rolo') dummy.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(v3.set(0, 1, 0), -W.pose(o2.s).a + Math.PI / 2)); dummy.scale.setScalar(1); dummy.updateMatrix();
      // gira em torno do próprio meio, não do chão
      const mid = o2.kind === 'mato' ? 0.6 : 0.42; v3.set(0, mid, 0).applyQuaternion(dummy.quaternion); dummy.position.x -= v3.x; dummy.position.y += mid - v3.y; dummy.position.z -= v3.z; dummy.updateMatrix();
      set.m.setMatrixAt(set.i, dummy.matrix); set.m.instanceMatrix.needsUpdate = true;
    }
    const t = R.t, f = speed(R), k = o.ahead || 0, x = t.x + t.vx * k, z = t.z + t.vz * k, y = t.y + t.vy * k * (t.air ? 1 : 0) - 0.32, sunk = R.phase === 'resgate';
    const close = 1 - Math.min(1, Math.max(0, (lead(R) - 5) / 110)); // 1 = a tempestade está em cima
    trike.group.position.set(x, y, z); trike.group.rotation.set(t.roll, -t.yaw, t.pitch); trike.group.visible = !sunk;
    trike.body.position.y = -t.squash * 0.35; trike.body.rotation.z = Math.sin(time.value * 43) * 0.003;
    trike.pose({ dist: t.dist, steer: t.steer, lean: Math.max(-1, Math.min(1, t.spin * 0.55)), speed: Math.abs(f), time: time.value, air: t.air, squash: t.squash });
    const now = W.JOBS[R.job]?.id, load = now === 'caco' ? 4 : ['ze', 'nina', 'lia', 'tonho'].includes(now) ? 3 : now === 'lampada' || now === 'lampadas' ? 2 : R.job % 2;
    trike.crates.forEach((c, i) => { c.visible = R.carrying && i === load; });
    /** @type {THREE.MeshStandardMaterial} */ (trike.tail.material).emissiveIntensity = t.gas < 0.1 ? 5 : 1.2;

    // marcas e poeira das rodas
    const c = Math.cos(t.yaw), n = Math.sin(t.yaw), slip = Math.min(1, Math.abs(t.slip) / 5), wheel = (/** @type {number} */ a, /** @type {number} */ b) => [x + c * a - n * b, z + n * a + c * b];
    const onDeck = !t.air && !sunk && t.floor !== 'madeira' && t.floor !== 'areia' && W.road(t.s, 0) < 0.05, [ar, br, af, bf] = trike.axle;
    for (const [key, a, b] of /** @type {[object, number, number][]} */ ([[keyL, ar, -br], [keyR, ar, br], [keyF, af, bf], [keyG, af, -bf]])) { const p = wheel(a, b); marks.roll(key, p[0], p[1], onDeck ? 0.05 + slip * 0.7 : 0); }
    marks.flush();
    emit += dt * (t.air || sunk ? 0 : t.floor === 'areia' ? Math.min(60, Math.abs(f) * 2.4) : Math.min(50, Math.abs(f) * 0.9 + slip * 40));
    while (emit > 1) { emit--; const p = wheel(-0.9, Math.random() < 0.5 ? 0.62 : -0.62), wet = t.floor === 'molhado'; dust.emit(p[0], y + 0.12, p[1], [t.vx * 0.25 + (Math.random() - 0.5) * 2, 1 + Math.random() * (wet ? 2.4 : 1.6), t.vz * 0.25 + (Math.random() - 0.5) * 2], t.boost > 0 && Math.random() < 0.5 ? cSpark : wet ? cWet : t.floor === 'sal' ? cSalt : cSand, wet && slip < 0.4 ? 0.3 : 0.8, wet ? 0.5 : 1.1); }
    dust.update(dt);
    bits.forEach((b, i) => {
      if (b.t > 0) { b.t -= dt; b.v.y -= 13 * dt; b.p.addScaledVector(b.v, dt); b.r.addScaledVector(b.w, dt); const g = b.p.y < 0.06 && !W.isOpen(t.s); if (g) { b.p.y = 0.06; b.v.set(b.v.x * 0.6, Math.abs(b.v.y) * 0.3, b.v.z * 0.6); b.w.multiplyScalar(0.6); } }
      dummy.position.copy(b.p); dummy.rotation.set(b.r.x, b.r.y, b.r.z); dummy.scale.setScalar(b.t > 0 ? b.k * Math.min(1, b.t * 2) : 0.0001); dummy.updateMatrix(); chips.setMatrixAt(i, dummy.matrix);
    });
    chips.instanceMatrix.needsUpdate = true;

    // alvo
    const goal = target(R), gp = W.at(goal.s, goal.off), gy = W.road(goal.s, goal.off), live = R.job < W.JOBS.length;
    const last = R.job === W.JOBS.length - 1 && R.carrying;
    pin.visible = live && !o.menu; pin.position.set(gp.x, gy, gp.z); pin.scale.set(last ? 5 : 3.4, last ? 16 : 26, last ? 5 : 3.4);
    /** @type {THREE.ShaderMaterial} */ (pin.material).uniforms.c.value.set(R.carrying ? 0xffc65a : 0x59e0ff);
    parcel.visible = live && !R.carrying; parcel.position.set(gp.x, gy + 0.25 + Math.sin(time.value * 3) * 0.12, gp.z); parcel.rotation.y = time.value * 1.4;

    // farol acende quando a lâmpada chega
    glare += ((R.phase === 'chegou' ? 1 : 0) - glare) * Math.min(1, dt * 0.9);
    light.light(glare); star.scale.setScalar(Math.min(26, 7 + camera.position.distanceTo(star.position) * 0.022) * (1 + glare * 2.2)); star.material.opacity = 0.4 + 0.12 * Math.sin(time.value * 2) + glare * 0.45; light.beams.rotation.y = time.value * 0.8;
    boats.forEach((b, i) => { if (Math.abs(b.s - t.s) > 420) return; dummy.position.set(b.x, b.y + Math.sin(time.value * 0.9 + i) * 0.2, b.z); dummy.rotation.set(Math.sin(time.value * 0.7 + i * 2) * 0.05, -b.a, Math.sin(time.value * 0.8 + i) * 0.03); dummy.scale.setScalar(b.k); dummy.updateMatrix(); fleet[i].m.setMatrixAt(fleet[i].i, dummy.matrix); fleet[i].m.instanceMatrix.needsUpdate = true; });

    // tempestade: a muralha fica a `lead` metros e cresce quando chega perto
    const road = W.pose(t.s), dist = Math.max(16, lead(R) + 8), tall = 95 + close * 60;
    wall.position.set(x, W.SEA - 1, z); wall.rotation.y = -road.a; wall.scale.set(dist, tall, dist);
    den.value = LOOK.haze + close * close * 0.02 + R.choke * 0.02; fog.near = den.value;
    blow.u.t.value += dt * (0.6 + close); blow.u.power.value = 0.15 + close * 0.85;
    /** @type {THREE.Vector3} */ (blow.u.wind.value).set(Math.cos(road.a + 0.25) - Math.sin(road.a) * R.gust * 2, 0, Math.sin(road.a + 0.25) + Math.cos(road.a) * R.gust * 2);
    blow.u.power.value = Math.max(blow.u.power.value, Math.abs(R.gust) * 0.9);
    // relâmpago: clarão curto, em dois tempos
    if (LOOK.bolt && !o.menu && (nextBolt -= dt) < 0) { nextBolt = (7 + Math.random() * 9) / LOOK.bolt; flash = 1; }
    flash = Math.max(0, flash - dt * 2.6);
    sun.intensity = LOOK.power * (1 - close * 0.45) + (calm ? 0 : (flash > 0.62 || (flash > 0.2 && flash < 0.45) ? flash * 5 : 0));

    // câmera baixa, atrás; olha um pouco para dentro da curva
    if (camYaw.fresh) { camYaw.a = t.yaw; camYaw.fresh = false; }
    const vel = Math.hypot(t.vx, t.vz), dir = vel > 5 && f > 0 ? Math.atan2(t.vz, t.vx) : t.yaw, d0 = Math.atan2(Math.sin(dir - camYaw.a), Math.cos(dir - camYaw.a));
    camYaw.a += d0 * Math.min(1, dt * 5.5);
    const tall2 = h > w, fast = Math.min(1, vel / 38), intro = o.intro || 0;
    orbit = o.menu ? orbit + dt * 0.12 : 0;
    const swing = o.menu ? 2.5 + Math.sin(orbit) * 0.5 : intro * 2.75, a = camYaw.a + swing, back = (tall2 ? 6.4 : 5) + fast * 1.3 - intro * 0.4 + (sunk ? 5 : 0) + glare * 30, hi = (tall2 ? 2.25 : 1.75) + fast * 0.25 - intro * 0.7 + glare * 2;
    cam.set(x - Math.cos(a) * back, y + hi, z - Math.sin(a) * back);
    const cp = W.locate(cam.x, cam.z, t.s);
    if (!o.menu && !W.isOpen(cp.s)) { // a câmera também não entra na mureta nem na plataforma
      const lim = W.half(cp.s) - 0.7; let off = Math.max(-lim, Math.min(lim, cp.off));
      for (const r of W.RAMPS) { const d = t.off - r.off, side = Math.sign(d) || 1; if (cp.s > r.s && cp.s < r.s + r.len + (r.deck || 0) + 0.5 && Math.abs(d) > r.w && t.y < W.road(t.s, t.off) + 1 && (off - r.off) * side < r.w + 0.6) off = r.off + side * (r.w + 0.6); }
      if (off !== cp.off) { const c = W.at(cp.s, off); cam.x = c.x; cam.z = c.z; cp.off = off; }
    }
    const cg = W.ground(cp.s, cp.off).y; cam.y = Math.max(cam.y, Math.max(cg, W.SEA) + 0.7);
    if (camera.userData.y === undefined || o.menu) camera.userData.y = cam.y;
    camera.userData.y += (cam.y - camera.userData.y) * Math.min(1, dt * 9); cam.y = Math.max(camera.userData.y, Math.max(cg, W.SEA) + 0.45);
    shakeAmt = Math.max(0, shakeAmt - dt * 1.8);
    const sh = shakeAmt * 0.3 + fast * 0.012 + close * 0.03, T = time.value;
    cam.x += Math.sin(T * 47) * sh; cam.y += Math.sin(T * 59 + 1) * sh; cam.z += Math.sin(T * 53 + 2) * sh;
    camera.position.copy(cam);
    look.set(x + Math.cos(camYaw.a) * 5 * (1 - Math.min(1, swing)), y + (tall2 ? 1.5 : 1.35) + (o.menu ? (tall2 ? -2.6 : 0.5) : 0) + glare * 13, z + Math.sin(camYaw.a) * 5 * (1 - Math.min(1, swing)));
    if (o.shop) look.y -= tall2 ? 0.75 : 0.1;
    camera.up.set(0, 1, 0); camera.lookAt(look); if (o.shop && !tall2) camera.rotateY(-0.3); camera.rotateZ(-t.spin * 0.02 * fast - t.roll * 0.12);
    camera.fov = (tall2 ? 66 : 56) + fast * 15 + (t.boost > 0 ? 5 : 0); camera.updateProjectionMatrix();
    dome.position.copy(cam); water.position.x = Math.round(cam.x / 40) * 40; water.position.z = Math.round(cam.z / 40) * 40;
    const sx = Math.round(x / 4) * 4, sz = Math.round(z / 4) * 4;
    sun.target.position.set(sx + c * 14, y, sz + n * 14); sun.position.copy(sun.target.position).addScaledVector(sunDir, 120);

    if (q === 2) {
      post2.u.speed.value = Math.max(0, fast - 0.45) * 0.09 + (t.boost > 0 ? 0.05 : 0);
      v3.set(x, y + 0.9, z).project(camera); post2.u.car.value.set(v3.x / 2 + 0.5, v3.y / 2 + 0.5); post2.u.mid.value.set(0.5, 0.55);
      post2.render(scene, camera);
    } else renderer.render(scene, camera);
    v3.set(gp.x, gy + (last ? 12 : 4.2), gp.z).project(camera);
    return { x: Math.max(0.12, Math.min(0.88, v3.x / 2 + 0.5)), y: Math.max(0.2, Math.min(0.7, 0.5 - v3.y / 2)), show: live && v3.z < 1 };
  }
  return {
    render,
    /** Veste o veículo escolhido na garagem. @param {string} id @param {import('./models.js').Dress} d @param {number} spark */
    dress(id, d, spark) {
      scene.remove(trike.group); trike.group.remove(beam); if (lampLight) trike.group.remove(lampLight, lampLight.target); trash(trike.group);
      trike = buildRide(id, d); trike.group.rotation.order = 'YZX'; trike.group.add(beam); if (lampLight) trike.group.add(lampLight, lampLight.target); scene.add(trike.group); cSpark.set(spark);
    },
    /** Solta tudo da placa de vídeo, para montar outra fase no mesmo lugar. */
    dispose() {
      trash(scene); for (const m of plains.values()) m.dispose(); for (const m of stock.values()) { m.dispose(); for (const t of [m.map, m.normalMap, m.roughnessMap]) t?.dispose(); }
      glow.dispose(); env.dispose(); post2.dispose(); /** @type {any} */ (pool).dispose?.(); sun.shadow.map?.dispose(); for (const p of [...(renderer.info.programs || [])]) /** @type {any} */ (p).destroy();
      renderer.dispose(); const gl = renderer.getContext(); for (const f of litter.f) gl.deleteFramebuffer(f); for (const t of litter.t) gl.deleteTexture(t);
    },
    /** @param {number} W2 @param {number} H2 */
    resize(W2, H2) { w = Math.max(1, W2); h = Math.max(1, H2); camera.aspect = w / h; setQuality(); },
    cut() { camYaw.fresh = true; glare = 0; delete camera.userData.y; },
    /** Qualidade da imagem; livre: a cena ajusta sozinha. @param {number} v @param {boolean} [free] */
    quality(v, free = false) { q = v; auto = free ? autoQuality(q) : null; setQuality(); },
    info: () => renderer.info.render,
  };
}
