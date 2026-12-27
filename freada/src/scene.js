// scene.js — a pista em 3D (three.js): asfalto, zebras, placas de freada,
// floresta, lago e os carros, de tarde, na neve ou à noite.
import * as THREE from 'three';
import { STEP } from './track.js';
import { LOOKS, cleanLook, lakes, forest, autoQuality, MAX_Q } from './looks.js';
import { buildCar } from './bodies.js';
import { kit } from '../../tempestade/src/models.js';
import { trackside } from './trackside.js';
import { surface, glowThrough, sky, skyLight, pine, mirror, trails, spray, snowfall, beam as airBeam, finish } from './effects.js';

const HALF = 7; // meia largura da pista (m)
export const LANES = [2.3, -2.3, 5.2, -5.2];

/** textura desenhada num canvas @param {number} w @param {number} h @param {(c: CanvasRenderingContext2D) => void} draw */
function tex(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(/** @type {CanvasRenderingContext2D} */ (cv.getContext('2d')));
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Brilho redondo, calculado ponto a ponto: o Safari do iPhone mistura ruído no
 * que é lido de um canvas, e isso virava pontinhos no meio das luzes.
 */
function glowTex() {
  const n = 64, px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2);
    const a = Math.max(0, 1 - r) ** 2.2;
    px.set([255, 255, 255, Math.round(a * 255)], (y * n + x) * 4);
  }
  const t = new THREE.DataTexture(px, n, n);
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const LAKE = 26; // raio do lago (m)

/**
 * @param {HTMLCanvasElement} canvas @param {import('./sim.js').Course & { startLine?: number }} course
 * @param {{ look?: string, quality?: number, auto?: boolean, onQuality?: (q: number) => void }} [opt]
 */
export function createScene(canvas, course, opt = {}) {
  const L = LOOKS[cleanLook(opt.look || '')];
  let q = Math.max(0, Math.min(MAX_Q, opt.quality ?? MAX_Q));
  const auto = opt.auto ? autoQuality(q) : null;
  const T = course.T;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = L.expo;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // bordas suaves
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(L.fog, L.near, L.far);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 700);
  const alt = L.sunAlt * Math.PI / 180, az = T.pose(0).a + L.sunAz * Math.PI / 180; // o sol fica à frente da largada, de lado
  const sunDir = new THREE.Vector3(Math.cos(az) * Math.cos(alt), Math.sin(alt), Math.sin(az) * Math.cos(alt));
  const dome = sky(L, sunDir), env = skyLight(renderer, dome);
  scene.add(dome);
  scene.environment = env.texture;
  scene.environmentIntensity = L.env;
  scene.add(new THREE.HemisphereLight(L.sky, L.soil, L.hemi));
  const sun = new THREE.DirectionalLight(L.sun, L.sunPower);
  const SH = 62; // metros de sombra para cada lado
  Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 1, far: 260 });
  sun.shadow.normalBias = 0.06; sun.shadow.bias = -0.0006; sun.shadow.radius = 2.5;
  scene.add(sun, sun.target);
  const glow = glowTex();

  /** ponto ao lado da pista: s em metros, off > 0 para a direita */
  const side = (/** @type {number} */ s, /** @type {number} */ off) => {
    const p = T.pose(s);
    return { x: p.x - Math.sin(p.a) * off, z: p.y + Math.cos(p.a) * off, a: p.a };
  };

  // o que está por cima é desenhado antes: o que ficaria escondido nem é calculado
  const paint = (/** @type {THREE.Mesh} */ m, /** @type {number} */ level) => {
    const mat = /** @type {THREE.Material} */ (m.material);
    m.renderOrder = -100 - level;
    mat.polygonOffset = true; mat.polygonOffsetFactor = mat.polygonOffsetUnits = -level * 3;
  };
  /** @type {{ m: THREE.Mesh, rich: THREE.Material, plain: THREE.Material }[]} */
  const floors = [];
  /** chão com duas versões: completa e simples (qualidade leve) */
  const floor = (/** @type {THREE.Mesh} */ m, /** @type {number} */ level) => {
    const rich = /** @type {THREE.MeshStandardMaterial} */ (m.material);
    paint(m, level);
    const plain = new THREE.MeshLambertMaterial({ map: rich.map, color: rich.color, transparent: rich.transparent, opacity: rich.opacity, depthWrite: rich.depthWrite, polygonOffset: true, polygonOffsetFactor: -level * 3, polygonOffsetUnits: -level * 3 });
    floors.push({ m, rich, plain });
  };
  /** faixa ao longo da pista, entre os afastamentos a e b */
  const ribbon = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ y, /** @type {THREE.Material} */ mat,
    from = 0, to = T.length, /** @type {((k: number) => number) | null} */ color = null, /** @type {(k: number) => boolean} */ gap = () => false) => {
    const pos = [], col = [], uv = [], nor = [], c = new THREE.Color();
    for (let s = from, k = 0; s < to; s += STEP, k++) {
      if (gap(k)) continue;
      const e = Math.min(to, s + STEP);
      const q = [side(s, a), side(s, b), side(e, a), side(e, b)];
      for (const i of [0, 1, 2, 1, 3, 2]) {
        pos.push(q[i].x, y, q[i].z); uv.push(q[i].x, q[i].z); nor.push(0, 1, 0);
        if (color) { c.set(color(k)); col.push(c.r, c.g, c.b); }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (color) geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    if (!mat.transparent) paint(m, 1);
    scene.add(m);
    return m;
  };
  const lambert = (/** @type {number} */ color) => new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
  const basic = (/** @type {number} */ color) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });

  // chão, acostamento e asfalto: cor, relevo e brilho calculados por ruído
  const soft = (/** @type {THREE.MeshStandardMaterial} */ m) => (L.snow ? glowThrough(m) : m);
  const groundMat = soft(surface({ colors: L.ground, size: 34, cells: 4, bump: L.snow ? 3.5 : 3, rough: [0.75, 1], seed: 11, grain: L.snow ? 0.12 : 0.4 }));
  // um tapete que anda com a câmera, em passos do tamanho da textura
  const TILE = 34, groundGeo = new THREE.PlaneGeometry(TILE * 36, TILE * 36, 12, 12).rotateX(-Math.PI / 2);
  const guv = groundGeo.attributes.uv, gp = groundGeo.attributes.position;
  for (let i = 0; i < guv.count; i++) guv.setXY(i, gp.getX(i), gp.getZ(i));
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.y = -0.05; ground.receiveShadow = true; ground.frustumCulled = false;
  floor(ground, -3);
  scene.add(ground);

  floor(ribbon(-HALF - 3, HALF + 3, 0, soft(surface({ colors: L.shoulder, size: 13, cells: 5, bump: 2, rough: [0.7, 1], seed: 23, grain: L.snow ? 0.15 : 0.4 }))), -1);
  floor(ribbon(-HALF, HALF, 0.01, surface({ colors: L.road, n: 512, size: 18, cells: 4, bump: L.snow ? 1.4 : 0.9, rough: L.snow ? [0.2, 0.8] : [0.6, 0.9], seed: 37, grain: 0.4, ice: L.snow })), 0);
  // caixa de brita do lado de fora das curvas
  const gravel = soft(surface({ colors: L.gravel, size: 5, cells: 14, bump: 4, rough: [0.85, 1], seed: 51, grain: 0.7 }));
  for (const c of T.corners) { const a = -c.side * 8.1, b = -c.side * 11.8; floor(ribbon(Math.min(a, b), Math.max(a, b), 0.018, gravel, c.start - 6, Math.min(T.length, c.end + 18)), 1); }
  // borracha no trilho por onde todos passam
  const rubber = new THREE.MeshStandardMaterial({ color: L.snow ? 0x2c313a : 0x101114, roughness: 0.6, transparent: true, opacity: L.snow ? 0.35 : 0.28, depthWrite: false });
  for (const o of [-2.9, -1.35, 1.7, 3.25]) ribbon(o - 0.28, o + 0.28, 0.015, rubber);
  ribbon(-HALF + 0.3, -HALF + 0.55, 0.02, basic(0xd9dde6));
  ribbon(HALF - 0.55, HALF - 0.3, 0.02, basic(0xd9dde6));
  ribbon(-0.1, 0.1, 0.02, basic(L.night ? 0x8b90a0 : 0xc3c7d0), 0, T.length, null, (k) => k % 4 > 1);
  const kerb = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  for (const c of T.corners) {
    for (const [a, b] of [[-HALF - 1.1, -HALF], [HALF, HALF + 1.1]]) {
      ribbon(a, b, 0.025, kerb, c.start - 9, c.end + 9, (k) => (k % 2 ? 0xe8e8e8 : 0xd92d20));
    }
  }

  // muretas
  const rail = new THREE.InstancedMesh(new THREE.BoxGeometry(5.8, 0.55, 0.25), lambert(0x9aa3b5), Math.ceil(T.length / 6) * 2);
  const o = new THREE.Object3D();
  let n = 0;
  for (let s = 0; s < T.length; s += 6) for (const off of [-12, 12]) {
    const p = side(s, off);
    o.position.set(p.x, 0.5, p.z); o.rotation.set(0, -p.a, 0); o.updateMatrix();
    rail.setMatrixAt(n++, o.matrix);
  }
  rail.count = n;
  rail.castShadow = rail.receiveShadow = true; rail.frustumCulled = false;
  scene.add(rail);

  // postes de luz e árvores
  const poles = Math.ceil(T.length / 45);
  const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15, 0.2, 9, 6), lambert(0x6b7280), poles);
  const lamp = new THREE.SpriteMaterial({ map: glow, color: 0xffe9b0, opacity: Math.min(1, L.lamp * 1.6), blending: THREE.AdditiveBlending, depthWrite: false });
  const pool = new THREE.MeshBasicMaterial({ map: glow, color: 0xffd98a, transparent: true, opacity: 0.3 * L.lamp, blending: THREE.AdditiveBlending, depthWrite: false });
  const poolGeo = new THREE.PlaneGeometry(20, 20).rotateX(-Math.PI / 2);
  for (let i = 0; i < poles; i++) {
    const off = i % 2 ? 13.5 : -13.5, p = side(i * 45, off), q = side(i * 45, off * 0.55);
    o.position.set(p.x, 4.5, p.z); o.rotation.set(0, 0, 0); o.updateMatrix();
    pole.setMatrixAt(i, o.matrix);
    const sp = new THREE.Sprite(lamp);
    sp.position.set(p.x, 9.2, p.z); sp.scale.set(5, 5, 1);
    const l = new THREE.Mesh(poolGeo, pool);
    l.position.set(q.x, 0.04, q.z);
    scene.add(sp);
    if (L.night) scene.add(l); else l.geometry = poolGeo;
  }
  pole.castShadow = true; pole.frustumCulled = false;
  scene.add(pole);
  const water = lakes(T, LAKE, 3), wood = forest(T, water, LAKE);
  const edge = trackside(scene, T, water, side, L, !!course.startLine);
  for (let i = wood.length - 1; i >= 0; i--) if (edge.places.some((q) => { const p = side(q.s, q.off * 1.3); return Math.hypot(p.x - wood[i].x, p.z - wood[i].y) < 23; })) wood.splice(i, 1);
  const tree = new THREE.InstancedMesh(pine(L), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), wood.length);
  // sombra de contato (oclusão): escuro no pé de cada árvore
  const contact = new THREE.MeshBasicMaterial({ map: glow, color: 0x000000, transparent: true, opacity: L.snow ? 0.7 : 0.9, depthWrite: false });
  const feet = new THREE.InstancedMesh(new THREE.PlaneGeometry(7, 7).rotateX(-Math.PI / 2), contact, wood.length);
  wood.forEach((t, i) => {
    o.position.set(t.x, -0.05, t.y); o.scale.setScalar(t.k); o.rotation.set(0, t.turn, 0); o.updateMatrix();
    tree.setMatrixAt(i, o.matrix);
    o.position.y = -0.02; o.updateMatrix();
    feet.setMatrixAt(i, o.matrix);
  });
  o.scale.set(1, 1, 1); o.rotation.set(0, 0, 0);
  tree.castShadow = true; tree.frustumCulled = feet.frustumCulled = false;
  scene.add(tree, feet);

  // lagos: espelho de verdade na qualidade completa, água lisa que reflete só o céu nas outras
  const flat = new THREE.MeshStandardMaterial({ color: L.snow ? 0x8fb0d0 : 0x1b3a46, roughness: L.night ? 0.45 : 0.08, metalness: L.night ? 0 : 0.25, envMapIntensity: L.night ? 0.15 : 1 });
  const ponds = water.map((w) => {
    const real = mirror(LAKE, L, 512), plain = new THREE.Mesh(new THREE.CircleGeometry(LAKE - 2, 40).rotateX(-Math.PI / 2), flat);
    real.position.set(w.x, -0.03, w.y); plain.position.copy(real.position);
    paint(real, -2); paint(plain, -2);
    scene.add(real, plain);
    return { real, plain };
  });

  // placas de 150, 100 e 50 m antes das curvas
  /** @type {Record<number, THREE.Material>} */
  const boards = {};
  for (const d of [150, 100, 50]) {
    boards[d] = new THREE.MeshBasicMaterial({
      map: tex(128, 96, (c) => {
        c.fillStyle = '#f8fafc'; c.fillRect(0, 0, 128, 96);
        c.fillStyle = '#111827'; c.font = '900 64px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(String(d), 64, 52);
      }),
    });
  }
  const boardGeo = new THREE.PlaneGeometry(2.6, 1.9);
  T.corners.forEach((c, i) => {
    const prev = i ? T.corners[i - 1].end : 0;
    for (const d of [150, 100, 50]) {
      if (c.start - d < prev) continue;
      for (const off of [-9, 9]) {
        const p = side(c.start - d, off);
        const m = new THREE.Mesh(boardGeo, boards[d]);
        m.position.set(p.x, 1.6, p.z);
        m.rotation.y = -p.a - Math.PI / 2;
        scene.add(m);
      }
    }
  });

  // largada e chegada: xadrez no chão e um pórtico
  const check = tex(160, 32, (c) => {
    for (let x = 0; x < 20; x++) for (let y = 0; y < 4; y++) { c.fillStyle = (x + y) % 2 ? '#111' : '#fff'; c.fillRect(x * 8, y * 8, 8, 8); }
  });
  for (const s of new Set([course.startLine ?? 8, course.finish % T.length])) {
    const p = side(s, 0);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 2.8), new THREE.MeshBasicMaterial({ map: check }));
    line.rotation.set(-Math.PI / 2, 0, -p.a - Math.PI / 2);
    line.position.set(p.x, 0.035, p.z);
    scene.add(line);
    // pórtico de treliça com painel xadrez
    const truss = kit(); for (const y of [7.2, 8.8]) for (const x of [-0.5, 0.5]) truss.bar(0x8a92a2, [x, y, -HALF - 2], [x, y, HALF + 2], 0.09); for (let z = -HALF - 2; z < HALF + 2; z += 1.5) for (const x of [-0.5, 0.5]) truss.bar(0x8a92a2, [x, 7.2, z], [x, 8.8, z + 1.5], 0.05);
    const arch = truss.mesh(new THREE.MeshLambertMaterial({ vertexColors: true })); arch.position.set(p.x, 0, p.z); arch.rotation.y = -p.a; scene.add(arch);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.1, HALF * 2 + 1), new THREE.MeshBasicMaterial({ map: check }));
    bar.position.set(p.x - Math.cos(p.a) * 0.7, 8, p.z - Math.sin(p.a) * 0.7); bar.rotation.y = -p.a;
    scene.add(bar);
    for (const off of [-HALF - 2, HALF + 2]) {
      const q = side(s, off), leg = new THREE.Mesh(new THREE.BoxGeometry(0.4, 8, 0.4), lambert(0x6b7280));
      leg.position.set(q.x, 4, q.z);
      scene.add(leg);
    }
  }

  // linha de corrida pintada na pista, à frente do carro (cores mudam a cada quadro)
  const GUIDE = 120, GUIDE_STEP = 3;
  const guideGeo = new THREE.BufferGeometry();
  const guidePos = new Float32Array(GUIDE * 18), guideCol = new Float32Array(GUIDE * 18);
  guideGeo.setAttribute('position', new THREE.BufferAttribute(guidePos, 3));
  guideGeo.setAttribute('color', new THREE.BufferAttribute(guideCol, 3));
  const guideMesh = new THREE.Mesh(guideGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
  guideMesh.frustumCulled = false;
  guideMesh.visible = false;
  scene.add(guideMesh);
  const GUIDE_RGB = { go: [0.2, 0.9, 0.3], hold: [1, 0.82, 0.1], brake: [1, 0.2, 0.15] };

  // faixa atravessada na pista no ponto exato de frear
  const markMesh = new THREE.Group();
  for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.05), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffffff : 0xff2a1f, transparent: true, opacity: 0.95, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(0, 0.07, (i - 3.5) * 1.05); markMesh.add(m); }
  markMesh.visible = false;
  scene.add(markMesh);

  /** @param {number} color @param {boolean} [ghost] @param {string} [id] modelo do carro */
  function car(color, ghost = false, id = 'gol') {
    const built = buildCar(id, color, { ghost, shiny: q > 0 }), g = built.group, B = built.spec;
    /** @type {THREE.Sprite[]} */
    const tails = [];
    if (!ghost) {
      for (const z of [-0.6, 0.6]) {
        const tg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xff2a1a, opacity: 0.7 + L.lamp * 0.3, blending: THREE.AdditiveBlending, depthWrite: false }));
        tg.position.set(B.rear - 0.12, B.tail - 0.19, z);
        const hg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xfff3c4, opacity: Math.min(1, L.lamp + 0.05), blending: THREE.AdditiveBlending, depthWrite: false }));
        hg.position.set(B.front + 0.12, B.nose - 0.09, z); hg.scale.set(1.3, 1.3, 1);
        built.body.add(tg, hg);
        tails.push(tg);
      }
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(16, 6).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: glow, color: 0xfff3c4, transparent: true, opacity: 0.55 * L.lamp, blending: THREE.AdditiveBlending, depthWrite: false }));
      beam.position.set(9, 0.06, 0);
      g.add(beam);
    }
    if (!ghost) {
      // escuro debaixo do carro e fachos dos faróis no ar
      const under = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.3).rotateX(-Math.PI / 2), contact);
      under.position.y = 0.045; under.renderOrder = 2;
      g.add(under);
      for (const z of [-0.58, 0.58]) { const b = airBeam(L.beam); b.position.set(B.front + 0.05, B.nose - 0.09, z); b.rotation.z = -0.035; g.add(b); }
    }
    scene.add(g);
    const lean = { roll: 0, pitch: 0, s: NaN };
    return {
      group: g,
      /** @param {number} s @param {number} lane @param {boolean} braking @param {number} [wobble] @param {number} [pitch] */
      place(s, lane, braking, wobble = 0, pitch = 0) {
        // carroceria: mergulha na freada e inclina na curva, voltando suave
        let turn = T.pose(s + 6).a - T.pose(s - 6).a;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        lean.roll += (Math.max(-0.09, Math.min(0.09, -turn * 0.22)) - lean.roll) * 0.12;
        lean.pitch += (pitch - lean.pitch) * 0.12;
        const p = side(s, lane);
        g.position.set(p.x, 0, p.z);
        g.rotation.y = -p.a + wobble - turn * 0.12;
        built.body.rotation.set(lean.roll, 0, lean.pitch); // só a carroceria inclina: as rodas ficam no chão
        built.roll(Number.isNaN(lean.s) || Math.abs(s - lean.s) > 20 ? 0 : s - lean.s, Math.max(-0.45, Math.min(0.45, -turn * 0.8 - wobble)));
        lean.s = s;
        built.red.emissiveIntensity = braking ? 3.2 : 0.9;
        for (const t of tails) t.scale.setScalar(braking ? 1.9 : 1.1);
      },
    };
  }

  const cam = { a: T.pose(0).a, pull: 0, fov: 60 };
  const v = new THREE.Vector3(), eye = new THREE.Vector3();
  const marks = trails(L), dust = spray(), flakes = L.snow ? snowfall() : null, post = finish(renderer, L);
  scene.add(marks.mesh, dust.mesh);
  if (flakes) scene.add(flakes.mesh);
  const POWDER = new THREE.Color(0xe9f1ff), SMOKE = new THREE.Color(L.night ? 0x5b6070 : 0xb9b3ad), DIRT = new THREE.Color(L.snow ? 0xe9f1ff : 0x8a6a45);
  let clock = 0;

  /** Liga e desliga os efeitos pesados. @param {number} level */
  function setQuality(level) {
    q = level;
    renderer.setPixelRatio(Math.min([1.25, 1.5, 2][q], window.devicePixelRatio || 1));
    sun.castShadow = q > 0 && !L.night;
    const px = q > 1 ? 2048 : 1024;
    if (sun.shadow.mapSize.x !== px) { sun.shadow.mapSize.set(px, px); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    for (const f of floors) f.m.material = q > 0 ? f.rich : f.plain;
    for (const p of ponds) { p.real.visible = q > 1; p.plain.visible = q < 2; }
    if (flakes) flakes.mesh.geometry.setDrawRange(0, q > 0 ? Infinity : 160);
    resize();
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    cam.fov = camera.fov = camera.aspect < 1 ? 64 : 55;
    // o painel e os pedais ocupam a parte de baixo: sobe a imagem
    camera.setViewOffset(w, h, 0, h * (camera.aspect < 1 ? 0.1 : 0.17), w, h);
    const r = renderer.getPixelRatio();
    if (q > 0) post.size(Math.round(w * r), Math.round(h * r));
    dust.mat.uniforms.px.value = h * r * 0.9;
    if (flakes) flakes.mat.uniforms.px.value = h * r;
  }
  return {
    car,
    /** Faixa de freada na distância s (null esconde). @param {number | null} s */
    mark(s) {
      markMesh.visible = s !== null;
      if (s === null) return;
      const p = side(s, 0);
      markMesh.position.set(p.x, 0, p.z); markMesh.rotation.y = -p.a;
    },
    /**
     * Desenha a linha de corrida a partir de s0. offAt dá o afastamento lateral
     * e colorAt a cor em cada ponto; passar null esconde a linha.
     * @param {number | null} s0 @param {(s: number) => number} [offAt] @param {(s: number) => 'go' | 'hold' | 'brake'} [colorAt] @param {number} [until]
     */
    guide(s0, offAt, colorAt, until = Infinity) {
      guideMesh.visible = s0 !== null && !!offAt && !!colorAt;
      if (s0 === null || !offAt || !colorAt) return;
      const first = Math.ceil((s0 + 7) / GUIDE_STEP);
      for (let i = 0; i < GUIDE; i++) {
        const a = (first + i) * GUIDE_STEP, b = a + GUIDE_STEP * 0.62; // traço e espaço
        const hide = a > until;
        const oa = offAt(a), ob = offAt(b), rgb = GUIDE_RGB[colorAt(a)];
        const q = [side(a, oa - 0.4), side(a, oa + 0.4), side(b, ob - 0.4), side(b, ob + 0.4)];
        [0, 1, 2, 1, 3, 2].forEach((k, n) => {
          const j = i * 18 + n * 3;
          guidePos[j] = hide ? 0 : q[k].x; guidePos[j + 1] = hide ? -5 : 0.05; guidePos[j + 2] = hide ? 0 : q[k].z;
          guideCol[j] = rgb[0]; guideCol[j + 1] = rgb[1]; guideCol[j + 2] = rgb[2];
        });
      }
      guideGeo.attributes.position.needsUpdate = true;
      guideGeo.attributes.color.needsUpdate = true;
    },
    /**
     * Câmera atrás e acima do carro do jogador: afasta na aceleração, chega
     * perto na freada, abre o campo de visão com a velocidade e treme um pouco.
     * @param {number} s @param {number} dt @param {number} [lane] @param {number} [speed] @param {number} [along] @param {number} [shake]
     */
    follow(s, dt, lane = LANES[0], speed = 0, along = 0, shake = 0) {
      const p = side(s, lane * 0.6);
      cam.pull += (Math.max(-1.3, Math.min(1.1, along * 0.2)) - cam.pull) * (1 - Math.exp(-dt * 3));
      camera.fov = cam.fov + Math.min(12, speed * 0.2);
      camera.updateProjectionMatrix();
      let d = p.a - cam.a;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      cam.a += d * (1 - Math.exp(-dt * 4.5));
      const fx = Math.cos(cam.a), fz = Math.sin(cam.a);
      const tall = camera.aspect < 1;
      const back = (tall ? 8.8 : 9) + cam.pull, up = (tall ? 6.2 : 5) + (Math.random() - 0.5) * shake, ahead = tall ? 9 : 8;
      camera.position.set(p.x - fx * back, up, p.z - fz * back);
      camera.lookAt(p.x + fx * ahead, tall ? -0.5 : 0.5, p.z + fz * ahead);
      camera.updateMatrixWorld();
      dome.position.copy(camera.position);
      ground.position.x = Math.round(p.x / TILE) * TILE; ground.position.z = Math.round(p.z / TILE) * TILE;
      clock += dt; edge.tick(clock, camera.position);
      if (flakes) flakes.mat.uniforms.t.value = clock;
      for (const d of ponds) /** @type {THREE.ShaderMaterial} */ (d.real.material).uniforms.time.value = L.snow ? 0 : clock;
      // a sombra acompanha o carro, em passos inteiros para não tremer
      const snap = (SH * 2) / 256, tx = Math.round((p.x + fx * 38) / snap) * snap, tz = Math.round((p.z + fz * 38) / snap) * snap;
      sun.target.position.set(tx, 0, tz);
      sun.position.set(tx, 0, tz).addScaledVector(sunDir, 130);
      // desfoque: foge do ponto para onde a pista vai e poupa o carro
      post.u.speed.value = Math.max(0, Math.min(1, (speed - 14) / 50)) * 0.1;
      v.set(p.x + fx * 90, 1, p.z + fz * 90).project(camera); post.u.mid.value.set((v.x + 1) / 2, (v.y + 1) / 2);
      const me = side(s, lane);
      eye.set(me.x, 0.9, me.z).project(camera); post.u.car.value.set((eye.x + 1) / 2, (eye.y + 1) / 2);
      if (auto && auto.frame(dt)) { setQuality(auto.level); opt.onQuality?.(q); }
    },
    /** Vitrine do menu: a câmera dá a volta no carro, que aparece no pedaço livre da tela. @param {number} dt */
    showcase(dt) {
      const p = side(30, LANES[0]), w = canvas.clientWidth, h = canvas.clientHeight, tall = w < 900; clock += dt; edge.tick(clock, camera.position); if (flakes) flakes.mat.uniforms.t.value = clock;
      const a = p.a + 2.5 + Math.sin(clock * 0.16) * 0.95, d = tall ? 11.8 : 7.4; camera.fov = 40; camera.setViewOffset(w, h, tall ? 0 : -w * 0.2, h * (tall ? 0.19 : 0), w, h);
      camera.position.set(p.x - Math.cos(a) * d, 1.9, p.z - Math.sin(a) * d); camera.lookAt(p.x, 0.75, p.z); camera.updateMatrixWorld(); dome.position.copy(camera.position);
      ground.position.set(Math.round(p.x / TILE) * TILE, ground.position.y, Math.round(p.z / TILE) * TILE); sun.target.position.set(p.x, 0, p.z); sun.position.copy(sun.target.position).addScaledVector(sunDir, 130); post.u.speed.value = 0;
      if (auto && auto.frame(dt)) { setQuality(auto.level); opt.onQuality?.(q); }
    },
    info: () => { const old = renderer.info.autoReset; renderer.info.autoReset = false; renderer.info.reset(); renderer.render(scene, camera); const r = [renderer.info.render.triangles, renderer.info.render.calls]; renderer.info.autoReset = old; return r; },
    /** Tira um carro de cena. @param {{ group: THREE.Object3D }} c */
    drop(c) { scene.remove(c.group); c.group.traverse((n) => { const m = /** @type {any} */ (n); if (!m.isSprite) m.geometry?.dispose(); }); },
    resize: () => setQuality(q),
    /**
     * Rastro e poeira das rodas. slip: 0 a 1, quanto o pneu escorrega; off: está na grama.
     * @param {number} dt @param {{ car: { group: THREE.Object3D }, v: number, slip: number, off: boolean }[]} list
     */
    wheels(dt, list) {
      for (const { car: c, v: speed, slip, off } of list) {
        const g = c.group, ca = Math.cos(g.rotation.y), sa = Math.sin(g.rotation.y);
        [-0.86, 0.86].forEach((z, i) => {
          const x = g.position.x + ca * -1.3 + sa * z, w = g.position.z - sa * -1.3 + ca * z;
          marks.roll(i ? c : g, x, w, off ? 0.7 : L.snow ? 0.55 + slip * 0.4 : slip > 0.15 ? slip * 0.8 : 0);
          const rate = off ? 50 : L.snow ? Math.min(45, speed * 1.1) * (1 + slip) : slip > 0.25 ? slip * 38 : 0;
          if (speed < 1.5 && slip < 0.3) return;
          for (let k = rate * dt; k > Math.random(); k--) {
            const jet = speed * (0.25 + Math.random() * 0.35), up = off || L.snow ? 1.2 + Math.random() * 2.2 : 0.5 + Math.random();
            dust.emit(x + (Math.random() - 0.5) * 0.3, 0.2, w + (Math.random() - 0.5) * 0.3,
              [ca * jet + (Math.random() - 0.5) * 2.4, up, -sa * jet + (Math.random() - 0.5) * 2.4], off ? DIRT : L.snow ? POWDER : SMOKE, L.snow ? 0.32 : 0.7, 0.45 + Math.random() * 0.5);
          }
        });
      }
      marks.flush();
      dust.update(dt);
    },
    /** posição na tela de um carro (para a etiqueta) @param {THREE.Object3D} g */
    screen(g) {
      v.set(g.position.x, 2.3, g.position.z).project(camera);
      return { x: (v.x + 1) / 2 * canvas.clientWidth, y: (1 - v.y) / 2 * canvas.clientHeight, ok: v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 };
    },
    render: () => {
      for (const d of ponds) if (q > 1) d.real.visible = d.real.position.distanceTo(camera.position) < 260;
      if (q > 0) post.render(scene, camera); else renderer.render(scene, camera);
    },
    dispose() {
      scene.traverse((ob) => {
        const m = /** @type {any} */ (ob);
        m.geometry?.dispose();
        for (const mat of [m.material].flat()) { for (const k of ['map', 'normalMap', 'roughnessMap']) mat?.[k]?.dispose(); mat?.dispose(); }
        if (m.isReflector) m.dispose();
      });
      for (const f of floors) { f.rich.dispose(); f.plain.dispose(); for (const k of ['map', 'normalMap', 'roughnessMap']) /** @type {any} */ (f.rich)[k]?.dispose(); }
      post.dispose(); env.dispose(); sun.shadow.map?.dispose();
      // a próxima cena usa a mesma tela: devolve os ajustes que ela não espera
      const gl = renderer.getContext(); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      renderer.dispose();
    },
  };
}
