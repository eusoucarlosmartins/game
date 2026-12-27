// scene.js — desenha o areal, a água, as máquinas e os caminhões (three.js).
import * as THREE from 'three';
import { N, CELL, pos, GROUND, RADIUS, rng } from './terrain.js';
import { MACHINES } from './items.js';
import { capacity, wash, count, BODY } from './sim.js';
import { belts } from './belts.js';
import { newTraffic, pose, YARD, ROAD, RAIL, BAYS, GATE } from './traffic.js';
import { machineModel, truckModel, plant, yardStuff, treeGeo, palmGeo, cactusGeo, rockGeo, umbrellaGeo, grassGeo, capybara, M, DULL } from './models.js';
import { surface, sky, skyLight, spray, finish } from '../../freada/src/effects.js';
import { autoQuality, MAX_Q } from '../../freada/src/looks.js';
import { dustyAir, dustCode, sandblow, NOISE, TAIL } from '../../tempestade/src/fx.js';
import { buildBoat } from '../../tempestade/src/models.js';


const RAW = { x: -17, z: YARD }, SIEVE = { x: 0, z: YARD }, CLEAN = { x: GATE, z: YARD }, RING = RADIUS + 4; // RING: raio do tubo que dá a volta na margem
/** Clima de cada lugar. grass: chão em volta; sand: areia seca; deep/shallow: água; far: densidade da poeira. */
const BASE = { snow: false, night: false, sun: 0xffc890, tint: [1.04, 1, 0.94], shade: [0.95, 0.99, 1.07], sat: 1.12 };
/** @type {Record<string, any>} */
const LOOK = {
  areal: { ...BASE, top: 0x5d8fc0, mid: 0xe9c39a, low: 0xffca86, hill: 0x8f8f6c, fog: 0xd9b78c, far: 0.0019, grass: [0x6d7a34, 0x9c9a4c], sand: 0xdda668, deep: 0x1c5a5c, shallow: 0x5f9f8c, trees: [0x3f6428, 0x8fa646], sunK: 3.6 },
  rio: { ...BASE, top: 0x6a97b0, mid: 0xd9cda6, low: 0xf6d79c, hill: 0x55704c, fog: 0xbcbf9a, far: 0.0024, grass: [0x476428, 0x7d8f3c], sand: 0xc9985f, deep: 0x33513a, shallow: 0x8a8a58, trees: [0x234d22, 0x6f9238], sunK: 3.3 },
  praia: { ...BASE, top: 0x3f8fd0, mid: 0xb9d8e0, low: 0xffdca8, hill: 0x7fa3a8, fog: 0xc9d3c6, far: 0.0013, grass: [0xd8bd86, 0xeed8a6], sand: 0xeac58c, deep: 0x0b6a80, shallow: 0x55c2b4, trees: [0x3f6428, 0x8fa646], sunK: 3.9 },
  deserto: { ...BASE, top: 0x7f86a0, mid: 0xe8a468, low: 0xffb060, hill: 0xb06a40, fog: 0xd98f58, far: 0.0026, grass: [0xb87440, 0xdc9a58], sand: 0xd98848, deep: 0x176a66, shallow: 0x56b09a, trees: [0x3f6428, 0x8fa646], sunK: 3.8 },
};
const smooth = (/** @type {number} */ t) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
const FINE = N * 2 - 1; // a areia é desenhada com o dobro de pontos da física
const VIEW = 295, HOME = 44;

/** Altura do terreno fora do areal. @param {string} id @param {number} x @param {number} z */
function around(id, x, z) {
  const r = Math.hypot(x, z), flat = smooth((Math.abs(z - 112) - 34) / 45);
  let y = GROUND + (Math.sin(x / 37 + z / 51) + Math.sin(z / 29 - x / 63) + 1.3) * (id === 'deserto' ? 7 : 4) * smooth((r - 150) / 150) * flat;
  if (id === 'rio') y -= (y + 3) * smooth((21 - Math.abs(z + 108)) / 9);
  if (id === 'praia') y -= (y + 5) * smooth((-z - 88) / 26);
  return y;
}

/** @param {HTMLCanvasElement} canvas @param {{ quality?: number, auto?: boolean }} [opt] */
export function createScene(canvas, opt = {}) {
  let q = Math.max(0, Math.min(MAX_Q, opt.quality ?? MAX_Q));
  let auto = opt.auto ? autoQuality(q) : null;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.28;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(45, 1, 1, 1100), time = { value: 0 }, den = { value: 0.002 };
  const sunDir = new THREE.Vector3(-0.72, 0.5, -0.48).normalize();
  dustyAir(sunDir, BASE.sun);
  const fog = new THREE.Fog(0xffffff, den.value, 1); scene.fog = fog;
  const sun = new THREE.DirectionalLight(BASE.sun, 3.6), hemi = new THREE.HemisphereLight(0xbcd0e6, 0xa07c54, 1.25);
  sun.shadow.normalBias = 0.12; sun.shadow.bias = -0.0008; sun.shadow.radius = 2.5; sun.shadow.mapSize.set(2048, 2048);
  scene.add(sun, sun.target, hemi);
  let look = LOOK.areal, spot = 'areal';
  /** @type {THREE.Mesh | null} */ let dome = null;
  /** @type {THREE.WebGLRenderTarget | null} */ let env = null;
  const post = finish(renderer, look);

  /** chão com versão completa e simples (qualidade leve) @type {{ m: THREE.Mesh, rich: THREE.Material, plain: THREE.Material }[]} */
  const floors = [];
  const floor = (/** @type {THREE.Mesh} */ m) => { const r = /** @type {THREE.MeshStandardMaterial} */ (m.material); floors.push({ m, rich: r, plain: new THREE.MeshLambertMaterial({ map: r.map, color: r.color, vertexColors: r.vertexColors }) }); m.receiveShadow = true; scene.add(m); return m; };

  // ---- areal ----
  const sandMat = surface({ colors: [0xdcd5ca, 0xffffff], n: 512, size: 23, cells: 9, bump: 2.2, rough: [0.78, 1], seed: 11, grain: 0.35 });
  sandMat.vertexColors = true;
  // areia molhada escurece e brilha; no corte aparecem as camadas
  sandMat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float wet; varying float vWet; varying vec3 vPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWet = wet; vPos = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vWet; varying vec3 vPos;\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float steep = 1. - abs(normalize(cross(dFdx(vPos), dFdy(vPos))).y), band = vn(vec2(vPos.y * 2.3 + vn(vPos.xz * .06) * 3., 2.)) * .6 + vn(vec2(vPos.y * 6.1 + vn(vPos.xz * .1) * 2., 8.)) * .4;
        diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.72, .6, .5), vec3(1.12, 1.06, .96), smoothstep(.3, .66, band)), smoothstep(.06, .3, steep) * .85);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .24, smoothstep(.45, 1., vWet));');
  };
  const F2 = FINE * FINE, geo = new THREE.BufferGeometry(), P = new Float32Array(F2 * 3), C = new Float32Array(F2 * 3).fill(1), NR = new Float32Array(F2 * 3), UV = new Float32Array(F2 * 2), WT = new Float32Array(F2), DP = new Float32Array(F2), index = [];
  const HF = new Float32Array(F2), rr = rng(4), grainy = new Float32Array(F2).map(() => 0.95 + rr() * 0.09);
  for (let j = 0; j < FINE; j++) for (let i = 0; i < FINE; i++) {
    const k = j * FINE + i, x = pos(i / 2), z = pos(j / 2);
    P[k * 3] = x; P[k * 3 + 2] = z; UV[k * 2] = x; UV[k * 2 + 1] = z;
    if (i < FINE - 1 && j < FINE - 1 && Math.hypot(x + 0.6, z + 0.6) < RADIUS + 3) index.push(k, k + FINE, k + 1, k + 1, k + FINE, k + FINE + 1);
  }
  const attr = (/** @type {THREE.BufferGeometry} */ g, /** @type {[string, Float32Array, number][]} */ l) => { for (const [n, a, s] of l) g.setAttribute(n, new THREE.BufferAttribute(a, s)); };
  attr(geo, [['position', P, 3], ['color', C, 3], ['normal', NR, 3], ['uv', UV, 2], ['wet', WT, 1]]); geo.setIndex(index);
  const land = floor(new THREE.Mesh(geo, sandMat)); land.frustumCulled = false; land.castShadow = true;

  // ---- água: cor pela profundidade, ondinhas, espuma na beira e brilho do sol ----
  const wetMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time, den, sunD: { value: sunDir }, fogC: { value: new THREE.Color() }, sunC: { value: new THREE.Color(BASE.sun) }, deep: { value: new THREE.Color() }, shallow: { value: new THREE.Color() }, skyC: { value: new THREE.Color() } },
    vertexShader: 'attribute float depth; varying float vD; varying vec3 w; void main(){ vD = depth; vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `varying float vD; varying vec3 w; uniform float time, den; uniform vec3 sunD, fogC, sunC, deep, shallow, skyC; ${NOISE} ${dustCode()}
      float wave(vec2 p){ return vn(p * .35 + time * vec2(.4, .25)) + vn(p * 1.1 - time * vec2(.35, .6)) * .4 + vn(p * 3.2 + time * .9) * .13; }
      void main(){
        if (vD < 0.) discard;
        vec3 v = w - cameraPosition; float dist = length(v), e = .08 + dist * .002, k = 1. / (1. + dist * .006), h = wave(w.xz);
        vec3 n = normalize(vec3((h - wave(w.xz + vec2(e, 0.))) / e * .2 * k, 1., (h - wave(w.xz + vec2(0., e))) / e * .2 * k)), V = v / dist, r = reflect(V, n);
        float f = .03 + .97 * pow(1. - clamp(dot(-V, n), 0., 1.), 5.), s = clamp(dot(r, sunD), 0., 1.);
        vec3 c = mix(shallow, deep, 1. - exp(-vD * .42)) * (.8 + .3 * h * .6);
        c = mix(c, skyC, clamp(f * 1.1 + .06, 0., 1.)) + sunC * (pow(s, 180.) * 4. + pow(s, 20.) * .18);
        float foam = smoothstep(.55, .0, vD + sin(time * 1.1 + w.x * .3 + w.z * .2) * .12 + (vn(w.xz * 1.6 + time * .4) - .5) * .5);
        c = mix(c, vec3(.92, .9, .82), foam * .6);
        gl_FragColor = vec4(dusty(c, v, fogC, den), mix(smoothstep(0., 1.3, vD) * .5 + .42, 1., f) * smoothstep(0., .12, vD));${TAIL}`,
  });
  const wgeo = new THREE.BufferGeometry(), WP = P.slice(); attr(wgeo, [['position', WP, 3], ['depth', DP, 1]]); wgeo.setIndex(index);
  const water = new THREE.Mesh(wgeo, wetMat); water.frustumCulled = false; water.renderOrder = 1; scene.add(water);

  // ---- terreno em volta ----
  const RINGS = 46, SEG = 144, groundGeo = new THREE.BufferGeometry(), GP = new Float32Array((RINGS + 1) * (SEG + 1) * 3), GC = new Float32Array(GP.length), GU = new Float32Array((RINGS + 1) * (SEG + 1) * 2), gi = [];
  for (let r = 0; r <= RINGS; r++) for (let a = 0; a <= SEG; a++) {
    const d = RADIUS + 0.7 + (r < 26 ? r * 2.6 : 67.6 + (r - 26) ** 2 * 1.5), t = (a / SEG) * Math.PI * 2, k = r * (SEG + 1) + a;
    GP[k * 3] = Math.cos(t) * d; GP[k * 3 + 2] = Math.sin(t) * d; GU[k * 2] = GP[k * 3]; GU[k * 2 + 1] = GP[k * 3 + 2];
    if (r < RINGS && a < SEG) gi.push(k, k + 1, k + SEG + 1, k + 1, k + SEG + 2, k + SEG + 1);
  }
  attr(groundGeo, [['position', GP, 3], ['color', GC, 3], ['uv', GU, 2]]); groundGeo.setIndex(gi);
  const grassMat = surface({ colors: [0xcfcfc8, 0xffffff], n: 512, size: 41, cells: 13, bump: 1.8, rough: [0.85, 1], seed: 3, grain: 0.6 }); grassMat.vertexColors = true;
  const ground = floor(new THREE.Mesh(groundGeo, grassMat)); ground.frustumCulled = false;

  const strip = (/** @type {number} */ w, /** @type {number} */ d, /** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ up, /** @type {THREE.MeshStandardMaterial} */ mat, level = 1) => {
    const g = new THREE.PlaneGeometry(w, d, Math.max(1, Math.round(w / 40)), 1).rotateX(-Math.PI / 2).translate(x, GROUND + up, z), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), p.getZ(i));
    mat.polygonOffset = true; mat.polygonOffsetFactor = mat.polygonOffsetUnits = -level * 3;
    return floor(new THREE.Mesh(g, mat));
  };
  strip(230, 43, 25, YARD + 12, 0.05, surface({ colors: [0x7d6040, 0xae8a5c], n: 256, size: 37, cells: 12, bump: 2.4, rough: [0.7, 1], seed: 23, grain: 0.5 }));
  const pave = surface({ colors: [0x54504a, 0x736c62], n: 256, size: 29, cells: 11, bump: 1, rough: [0.7, 0.98], seed: 47 });
  for (const z of BAYS) strip(84, 4.6, GATE + 8, z, 0.08, pave, 2); // faixas de carga
  strip(800, 11.4, 0, ROAD, 0.06, surface({ colors: [0x8a6f4c, 0xa88c62], size: 33, cells: 13, bump: 2, rough: [0.8, 1], seed: 29 }), 1);
  strip(800, 8.6, 0, ROAD, 0.09, surface({ colors: [0x4a4845, 0x66625c], n: 256, size: 31, cells: 11, bump: 0.9, rough: [0.6, 0.95], seed: 37 }), 2);
  strip(800, 5.4, 0, RAIL, 0.1, surface({ colors: [0x5f5850, 0x8f857a], size: 3, cells: 9, bump: 4, rough: [0.8, 1], seed: 41, grain: 1 }), 2);
  const dummy = new THREE.Object3D();
  /** @param {THREE.BufferGeometry} g @param {THREE.Material} mat @param {{ x: number, y?: number, z: number, a?: number, k?: number, sy?: number, c?: number }[]} list @param {boolean} [cast] */
  const many = (g, mat, list, cast = true) => {
    const m = new THREE.InstancedMesh(g, mat, Math.max(1, list.length)), c = new THREE.Color(); m.count = list.length;
    list.forEach((p, i) => { dummy.position.set(p.x, p.y ?? GROUND, p.z); dummy.rotation.set(0, p.a || 0, 0); dummy.scale.set(p.k || 1, (p.k || 1) * (p.sy || 1), p.k || 1); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, c.set(p.c ?? 0xffffff)); });
    m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; return m;
  };
  const flatBox = (/** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ d, /** @type {number} */ c) => { const g = new THREE.BoxGeometry(w, h, d), n = g.attributes.position.count, a = new Float32Array(n * 3), k = new THREE.Color(c); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const row = (/** @type {number} */ from, /** @type {number} */ to, /** @type {number} */ s, /** @type {number} */ z, /** @type {number} */ y) => { const l = []; for (let x = from; x <= to; x += s) l.push({ x, z, y: GROUND + y }); return l; };
  scene.add(many(flatBox(4, 0.03, 0.3, 0xd8cfba), DULL, row(-250, 250, 10, ROAD, 0.13), false), many(flatBox(0.5, 0.2, 3.6, 0x5a4634), DULL, row(-200, 200, 1.4, RAIL, 0.18), false));
  for (const z of [RAIL - 1, RAIL + 1]) { const m = new THREE.Mesh(flatBox(800, 0.2, 0.14, 0x9a8f84), M); m.position.set(0, GROUND + 0.38, z); scene.add(m); }

  // ---- pátio ----
  const pileMat = (/** @type {number} */ c, /** @type {number} */ seed) => surface({ colors: [new THREE.Color(c).multiplyScalar(0.72).getHex(), c], size: 1, cells: 5, bump: 2.4, rough: [0.8, 1], seed });
  const pile = (/** @type {THREE.Material} */ mat, /** @type {{ x: number, z: number }} */ p) => {
    const g = new THREE.CircleGeometry(8.4, 40).rotateX(-Math.PI / 2), pg = new THREE.PlaneGeometry(1, 1, 40, 14), a = pg.attributes.position, uv = pg.attributes.uv; g.dispose();
    for (let i = 0; i < a.count; i++) { const t = (a.getX(i) + 0.5) * Math.PI * 2, r = 0.5 - a.getY(i), d = 8.4 * r * (1 + 0.06 * Math.sin(t * 5) * r), h = 5.6 * (Math.sqrt((1 - r) ** 2 + 0.012) - 0.1) + 0.16 * Math.sin(t * 9 + r * 14) * r * (1 - r); a.setXYZ(i, Math.cos(t) * d, h, -Math.sin(t) * d); uv.setXY(i, Math.cos(t) * d / 6, Math.sin(t) * d / 6); }
    pg.computeVertexNormals(); const m = new THREE.Mesh(pg, mat); m.position.set(p.x, GROUND, p.z); m.castShadow = m.receiveShadow = true; scene.add(m); return m;
  };
  const rawMat = pileMat(0xa87a48, 7), cleanMat = pileMat(0xe8cc98, 9); rawMat.side = cleanMat.side = THREE.DoubleSide;
  const rawPile = pile(rawMat, RAW), cleanPile = pile(cleanMat, CLEAN), sieve = plant(), yard = yardStuff();
  sieve.g.position.set(SIEVE.x, GROUND, SIEVE.z); yard.position.set(0, GROUND, YARD - 53); scene.add(sieve.g, yard);
  const loadMat = pileMat(0xe0bd86, 15); loadMat.map?.repeat.setScalar(3); loadMat.normalMap?.repeat.setScalar(3);

  // ---- o que tem em volta muda com o lugar ----
  let decor = new THREE.Group();
  /** @type {THREE.InstancedMesh | null} */ let fleet = null;
  /** @type {THREE.InstancedMesh | null} */ let tufts = null;
  const boatGeo = buildBoat(), geos = { palm: palmGeo(), cactus: cactusGeo(), rock: rockGeo(), umbrella: umbrellaGeo(), grass: grassGeo() };
  /** @type {Map<string, THREE.BufferGeometry>} */
  const treeOf = new Map();
  const trees = (/** @type {number[]} */ c) => { const k = c.join(); let g = treeOf.get(k); if (!g) { g = treeGeo(c[0], c[1]); treeOf.set(k, g); } return g; };
  /** @param {string} id */
  function decorate(id) {
    spot = Object.hasOwn(LOOK, id) ? id : 'areal'; look = LOOK[spot];
    if (dome) { scene.remove(dome); dome.geometry.dispose(); /** @type {THREE.Material} */ (dome.material).dispose(); env?.dispose(); }
    dome = sky(look, sunDir); env = skyLight(renderer, dome); scene.add(dome);
    scene.environment = env.texture; scene.environmentIntensity = 0.75;
    fog.color.set(look.fog); den.value = look.far * 0.72;
    for (const [k, c] of [['fogC', look.fog], ['deep', look.deep], ['shallow', look.shallow], ['skyC', look.mid]]) wetMat.uniforms[k].value.set(c);
    const a = new THREE.Color(look.grass[0]), b = new THREE.Color(look.grass[1]), s = new THREE.Color(look.sand), c = new THREE.Color();
    for (let i = 0; i < GP.length; i += 3) {
      const x = GP[i], z = GP[i + 2], r = Math.hypot(x, z), y = r < RADIUS + 1 ? GROUND + 0.04 : around(spot, x, z); GP[i + 1] = y;
      const m = 0.5 + 0.28 * Math.sin(x / 19 + Math.sin(z / 27) * 2) * Math.cos(z / 23 - x / 61) + 0.22 * Math.sin(x / 7.3 + z / 5.1 + Math.sin(x / 17) * 3);
      c.copy(a).lerp(b, m).lerp(s, Math.max(smooth((RADIUS + 8 + m * 5 - r) / 8), spot === 'rio' ? smooth((26 - Math.abs(z + 108)) / 5) : spot === 'praia' ? 0.35 : 0) * 0.9); GC.set([c.r, c.g, c.b], i);
    }
    groundGeo.attributes.position.needsUpdate = groundGeo.attributes.color.needsUpdate = true; groundGeo.computeVertexNormals();
    { const n = groundGeo.attributes.normal; if (n.getY(SEG * 3) < 0) for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); }
    scene.remove(decor); decor.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); }); decor = new THREE.Group(); scene.add(decor); fleet = null;
    // rio ou mar
    if (spot === 'rio' || spot === 'praia') {
      const z0 = spot === 'rio' ? -87 : -85, d = spot === 'rio' ? 44 : 620, g = new THREE.PlaneGeometry(900, d, 90, spot === 'rio' ? 16 : 70).rotateX(-Math.PI / 2).translate(0, 0.35, z0 - d / 2), p = g.attributes.position, dp = new Float32Array(p.count);
      for (let i = 0; i < p.count; i++) dp[i] = 0.35 - around(spot, p.getX(i), p.getZ(i));
      g.setAttribute('depth', new THREE.BufferAttribute(dp, 1)); const w = new THREE.Mesh(g, wetMat); w.frustumCulled = false; w.renderOrder = 1; decor.add(w);
      fleet = many(boatGeo, M, [0, 1, 2].map((i) => ({ x: -60 + i * 55, y: 0.4, z: spot === 'rio' ? -106 - i * 3 : -127 - i * 14, k: 0.9 }))); decor.add(fleet);
    }
    const r = rng(12), list = { tree: /** @type {any[]} */ ([]), palm: /** @type {any[]} */ ([]), cactus: /** @type {any[]} */ ([]), rock: /** @type {any[]} */ ([]), umbrella: /** @type {any[]} */ ([]) };
    const total = spot === 'rio' ? 190 : spot === 'areal' ? 130 : 90;
    for (let i = 0; i < total; i++) {
      const t = r() * 6.283, d = 112 + r() ** 1.4 * 180, x = Math.cos(t) * d, z = Math.sin(t) * d, k = 0.9 + r() * 1.1, turn = r() * 6.28, pick = r();
      if ((z > 74 && z < 144 && Math.abs(x) < 400) || (spot === 'rio' && z < -82 && z > -134) || (spot === 'praia' && z < -80)) continue;
      const o = { x, z, y: around(spot, x, z) - 0.1, a: turn, k, sy: 0.85 + r() * 0.35 };
      if (spot === 'deserto') (pick < 0.4 ? list.cactus : list.rock).push({ ...o, k: pick < 0.4 ? k : k * (0.7 + pick * 1.6), c: pick < 0.4 ? 0xffffff : pick < 0.7 ? 0xb06e40 : 0xc98a58 });
      else if (spot === 'praia') (pick < 0.62 ? list.palm : pick < 0.85 && d < 110 ? list.umbrella : list.rock).push({ ...o, c: pick >= 0.62 && !(pick < 0.85 && d < 110) ? 0x9a8f80 : 0xffffff });
      else (pick < 0.9 ? list.tree : list.rock).push({ ...o, k: pick < 0.9 ? k * 1.15 : k * 0.7, c: pick < 0.9 ? [0xffffff, 0xe8f0d0, 0xf4e0b0][i % 3] : 0x8f8878 });
    }
    for (const [k, l] of Object.entries(list)) if (l.length) decor.add(many(k === 'tree' ? trees(look.trees) : /** @type {any} */ (geos)[k], k === 'umbrella' || k === 'cactus' ? M : DULL, l));
    const gl = [];
    for (let i = 0; i < 1100; i++) { const t = r() * 6.283, d = RADIUS + 2 + r() ** 1.7 * 60, x = Math.cos(t) * d, z = Math.sin(t) * d; if ((z > 76 && z < 140 && Math.abs(x) < 300) || (spot === 'rio' && z < -84) || (spot === 'praia' && z < -82)) continue; gl.push({ x, z, y: around(spot, x, z), a: r() * 6.28, k: 0.7 + r() * 0.9, c: c.copy(a).lerp(b, r()).multiplyScalar(1.1).getHex() }); }
    tufts = many(geos.grass, DULL, spot === 'deserto' || spot === 'praia' ? gl.slice(0, 160) : gl, false); tufts.visible = q > 0; decor.add(tufts);
  }
  const tr = rng(12), planted = Array.from({ length: 56 }, (_, i) => { const a = Math.PI * (0.92 + 1.16 * ((i * 0.618) % 1)), d = RADIUS + 19 + tr() * 12; return { x: Math.cos(a) * d, z: Math.sin(a) * d, k: 0.55 + tr() * 0.55, a: i, c: [0xf4ffd0, 0xffffff, 0xe0f0c0][i % 3] }; });
  const saplings = many(trees([0x4a7a2c, 0xa6c050]), DULL, planted); scene.add(saplings);
  const capy = Array.from({ length: 4 }, (_, i) => { const g = capybara(); g.position.set(-60 + i * 5, GROUND, 74 + i * 1.6); g.rotation.y = 1 + i; g.visible = false; scene.add(g); return g; });

  /** achados: figurinha que salta da areia @type {Map<number, { s: THREE.Sprite, t: number }>} */
  const pops = new Map();
  const dust = spray(360), blow = sandblow(500); scene.add(dust.mesh, blow.mesh); blow.u.wind.value.set(0.95, 0, 0.3);
  // chuva: riscos que caem em volta de onde a câmera olha
  const DROPS = 900, rg = new THREE.BufferGeometry(), ra = new Float32Array(DROPS * 6), re = new Float32Array(DROPS * 2);
  for (let i = 0; i < DROPS; i++) { const p = [Math.random(), Math.random(), Math.random()]; ra.set([...p, ...p], i * 6); re[i * 2 + 1] = 1; }
  attr(rg, [['position', ra, 3], ['end', re, 1]]);
  const drops = new THREE.LineSegments(rg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time, at: { value: new THREE.Vector3() }, box: { value: 60 } },
    vertexShader: 'attribute float end; uniform float time, box; uniform vec3 at; varying float a; void main(){ vec3 p = position; p.y = fract(p.y - time * 1.3); p = (p - vec3(.5, .1, .5)) * box * vec3(2., 1., 2.); p.y += end * box * .035; p.x += end * box * .006; a = .16 + end * .2; gl_Position = projectionMatrix * viewMatrix * vec4(p + at, 1.); }',
    fragmentShader: `varying float a; void main(){ gl_FragColor = vec4(vec3(.82, .88, .92), a);${TAIL}` })); drops.frustumCulled = false; drops.renderOrder = 7; drops.visible = false; scene.add(drops);
  const rings = [0xffffff, 0xff5fb0].map((color) => { const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthTest: false, fog: false })); m.visible = false; m.renderOrder = 8; scene.add(m); return m; });
  const arrows = [0xffffff, 0xff5fb0].map((color) => { const m = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.6, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, fog: false })); m.visible = false; m.renderOrder = 8; scene.add(m); return m; });
  // tubo do chupão: gomos boiando até o pátio
  const PIPES = 760, hose = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.42, 0.42, 1, 9).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x33302c, roughness: 0.6 }), PIPES), floats = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.85, 0.85, 1.3, 12).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd8691c, roughness: 0.6 }), PIPES);
  for (const m of [hose, floats]) { m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.count = 0; scene.add(m); }

  /** @type {Map<any, { g: THREE.Group, move: any, slews?: boolean, yaw: number, lean: THREE.Quaternion, v: number, puff: number }>} */
  const machines = new Map();
  /** @type {Map<any, { g: THREE.Group, sand: THREE.Object3D, wheels: THREE.Object3D[] }>} */
  const trucks = new Map();
  const line = belts(scene, loadMat, { clean: CLEAN, bays: BAYS, rail: RAIL }), road = newTraffic();
  /** tubos das balsas neste instante e o quanto o tubo da margem dá a volta para cada lado */
  let tubes = /** @type {number[][]} */ ([]); const ring = [Math.atan2(-17, YARD), Math.atan2(-17, YARD)];
  const tilt = new THREE.Euler(), lean = new THREE.Quaternion(), spin = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), eye = new THREE.Vector3(), aim = new THREE.Vector3(), cTmp = new THREE.Color();
  const view = { x: 0, z: HOME, dist: VIEW }, chase = { on: /** @type {any} */ (null), k: 0, yaw: 0, near: true, eye: new THREE.Vector3(), aim: new THREE.Vector3() };
  let me = 1, W = 1, H = 1, below = 0, above = 0, clock = 0, mark = 0;
  /** @type {import('./terrain.js').Terrain | null} */ let ter = null;
  const hAt = (/** @type {number} */ x, /** @type {number} */ z) => { // altura da areia desenhada, sem degraus
    const u = Math.max(0, Math.min(N - 1.001, x / CELL + (N - 1) / 2)), v = Math.max(0, Math.min(N - 1.001, z / CELL + (N - 1) / 2)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, h = ter?.h;
    if (!h) return GROUND;
    return (h[j * N + i] * (1 - a) + h[j * N + i + 1] * a) * (1 - b) + (h[(j + 1) * N + i] * (1 - a) + h[(j + 1) * N + i + 1] * a) * b;
  };
  /** Tubo no chão: quem cruza sobe nele em vez de atravessar. @param {number} x @param {number} z */
  function bump(x, z) {
    const f = Math.atan2(x, z), d = Math.abs(Math.hypot(x, z) - RING);
    let up = f > ring[0] && f < ring[1] ? 1.45 * smooth(1.6 - d / 2.4) : 0;
    for (const [ax, az, bx, bz] of tubes) { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); up = Math.max(up, 0.9 * smooth(1.6 - Math.hypot(x - ax - dx * t, z - az - dz * t) / 2.2)); }
    return up;
  }
  function setQuality() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, [1, 1.4, 1.8][q])); renderer.setSize(W, H, false);
    post.size(Math.round(W * renderer.getPixelRatio()), Math.round(H * renderer.getPixelRatio()));
    renderer.shadowMap.enabled = sun.castShadow = q > 0; if (tufts) tufts.visible = q > 0;
    for (const f of floors) f.m.material = q ? f.rich : f.plain;
    dust.mat.uniforms.px.value = H * renderer.getPixelRatio();
  }

  const api = {
    view, info: () => renderer.info.render,
    get quality() { return q; },
    /** @param {number} v -1 = automática */
    setQuality(v) { auto = v < 0 ? autoQuality(MAX_Q) : null; q = v < 0 ? MAX_Q : v; setQuality(); },
    /** @param {number} top @param {number} bottom pixels cobertos pelo painel */
    resize(top, bottom) {
      W = window.innerWidth; H = window.innerHeight; above = top; below = bottom;
      setQuality(); cam.aspect = W / H; cam.setViewOffset(W, H, 0, (below - above) / 2, W, H); cam.updateProjectionMatrix();
    },
    /** @param {string} id */
    place(id) { decorate(id); chase.on = null; line.clear(); for (const m of trucks.values()) scene.remove(m.g); trucks.clear(); road.cars.clear(); },
    /** Areia cavada com o dedo voa até a esteira. @param {number} x @param {number} z */
    toss(x, z) { line.toss(x, Math.max(ter ? ter.level : 0, hAt(x, z)) + 0.4, z); },
    /** Qual seta e qual anel são os meus na dupla. @param {number} who */
    iam(who) { me = who; },
    /** Quem você dirige: a câmera vai atrás da máquina. @param {any} u @param {boolean} near */
    ride(u, near) { if (u && !chase.on) { const m = machines.get(u); chase.yaw = m ? m.yaw : 0; } chase.on = u || null; chase.near = near; },
    /** Vista de cima: a câmera acompanha a máquina. @param {{ x: number, z: number }} u @param {number} dt */
    follow(u, dt) { const k = Math.min(1, dt * 1.5); view.x += (u.x - view.x) * k; view.z += (u.z + 6 - view.z) * k; },
    home() { view.x = 0; view.z = HOME; view.dist = VIEW; },
    /** @param {number} f */
    zoom(f) { view.dist = Math.max(32, Math.min(460, view.dist * f)); },
    /** @param {number} dx @param {number} dy em pixels */
    pan(dx, dy) {
      const k = (view.dist * 0.83) / H;
      view.x = Math.max(-105, Math.min(105, view.x - dx * k)); view.z = Math.max(-90, Math.min(140, view.z - dy * k * 1.35));
    },
    /** Ponto do areal sob o dedo. Dirigindo de perto, apontar para o horizonte também vale. @param {number} px @param {number} py @param {import('./terrain.js').Terrain} T */
    pick(px, py, T) {
      const near = chase.on && chase.near;
      const d = v1.set((px / W) * 2 - 1, 1 - (py / H) * 2, 0.5).unproject(cam).sub(cam.position).normalize(), p = v2.copy(cam.position);
      for (let s = 0; s < 700 && !(near && s > 60); s++) {
        p.add(d);
        if (p.y > 30) continue;
        const i = Math.round(p.x / CELL + (N - 1) / 2), j = Math.round(p.z / CELL + (N - 1) / 2);
        const h = i < 0 || j < 0 || i >= N || j >= N ? GROUND : Math.max(T.h[j * N + i], T.level);
        if (p.y <= h) { if (Math.hypot(p.x, p.z) < RADIUS) return { x: p.x, z: p.z }; break; }
      }
      if (!near) return null;
      const r = Math.hypot(p.x, p.z), k = r > RADIUS - 2 ? (RADIUS - 2) / r : 1;
      return { x: p.x * k, z: p.z * k };
    },
    /** @param {number} x @param {number} y @param {number} z @param {number} n @param {number} color */
    burst(x, y, z, n, color) {
      const wet = color === 0xbfe9f5 || color === 0x9fdcf0; cTmp.set(color);
      for (let i = 0; i < n; i++) dust.emit(x + (Math.random() - 0.5) * 2.4, y + 0.4, z + (Math.random() - 0.5) * 2.4, [(Math.random() - 0.5) * 5, 2 + Math.random() * (wet ? 6 : 3.5), (Math.random() - 0.5) * 5], cTmp, wet ? 0.5 : 1.5, wet ? 0.8 : 1.4);
    },
    /** @param {number} id @param {import('./sim.js').Game} S */
    find(id, S) {
      const f = S.finds[id], cv = document.createElement('canvas'); cv.width = cv.height = 96;
      const g = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d')); g.font = '72px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(S.place.finds[id].emoji, 48, 54);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, fog: false, toneMapped: false })); s.scale.setScalar(9); s.position.set(f.x, 6, f.z); s.renderOrder = 9; scene.add(s); pops.set(id, { s, t: 0 });
    },
    /** @param {{ x: number, z: number, r: number } | null} p @param {import('./terrain.js').Terrain} T @param {number} [who] 0 eu, 1 a outra pessoa */
    brush(p, T, who = 0) { const ring = rings[who]; ring.visible = !!p && !(who === 0 && chase.on && chase.near); if (p) { ring.position.set(p.x, Math.max(T.level, hAt(p.x, p.z)) + 0.4, p.z); ring.scale.setScalar(p.r); } },
    /** Refaz a malha da areia: entre dois pontos da física, uma curva suave. @param {import('./terrain.js').Terrain} T */
    land(T) {
      ter = T; const h = T.h, S = HF;
      const mid = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ c, /** @type {number} */ d) => (9 * (b + c) - a - d) / 16;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, o = j * 2 * FINE + i * 2; S[o] = h[k]; if (i < N - 1) S[o + 1] = mid(h[i ? k - 1 : k], h[k], h[k + 1], h[i < N - 2 ? k + 2 : k + 1]); }
      for (let j = 1; j < FINE; j += 2) for (let i = 0; i < FINE; i++) { const o = j * FINE + i; S[o] = mid(S[j > 1 ? o - 3 * FINE : o - FINE], S[o - FINE], S[o + FINE], S[j < FINE - 2 ? o + 3 * FINE : o + FINE]); }
      cTmp.set(look.sand); const { r, g, b } = cTmp, level = T.level;
      for (let j = 1; j < FINE - 1; j++) for (let i = 1; i < FINE - 1; i++) {
        const o = j * FINE + i, y = S[o], bed = T.floor[(j >> 1) * N + (i >> 1)], out = bed >= GROUND, wet = out ? 0 : Math.max(0, Math.min(1, (level + 1.3 - y) / 1.5));
        let nx = S[o - 1] - S[o + 1], nz = S[o - FINE] - S[o + FINE]; const l = 1 / Math.sqrt(nx * nx + nz * nz + CELL * CELL); nx *= l; nz *= l;
        P[o * 3 + 1] = y; NR[o * 3] = nx; NR[o * 3 + 1] = CELL * l; NR[o * 3 + 2] = nz; WT[o] = wet; DP[o] = out && y >= level ? -1 : level - y;
        const clay = bed < GROUND - 1.5 && y - bed < 0.12, n = grainy[o] * (1 - 0.44 * wet);
        C[o * 3] = (clay ? 0.13 : r) * n; C[o * 3 + 1] = (clay ? 0.1 : g) * n; C[o * 3 + 2] = (clay ? 0.055 : b) * n;
      }
      for (const k of ['position', 'color', 'normal', 'wet']) geo.attributes[k].needsUpdate = true;
      wgeo.attributes.depth.needsUpdate = true;
    },
    /** @param {import('./sim.js').Game} S @param {number} dt */
    draw(S, dt) {
      if (auto && document.visibilityState === 'visible' && auto.frame(dt)) { q = auto.level; setQuality(); }
      clock += dt; time.value += dt; ter = ter || S.T;
      const rain = S.rain > 0, storm = rain && S.place.weather === 'vento';
      water.position.y = S.T.level + 0.03 + Math.sin(clock * 1.3) * 0.03; water.visible = S.T.level > -20;
      sun.intensity += (look.sunK * (rain ? (storm ? 0.6 : 0.4) : 1) - sun.intensity) * Math.min(1, dt * 2);
      den.value += (look.far * 0.72 * (rain ? (storm ? 4 : 2.2) : 1) - den.value) * Math.min(1, dt); fog.near = den.value;
      drops.visible = rain && !storm; blow.mesh.visible = storm || spot === 'deserto'; blow.u.t.value += dt * (storm ? 1.4 : 0.5); blow.u.power.value = storm ? 1 : 0.12;
      if (fleet) for (let i = 0; i < 3; i++) { const x = ((clock * (1.5 + i * 0.6) + i * 75 + 110) % 260) - 130; dummy.position.set(x, 0.4 + Math.sin(clock * 1.6 + i) * 0.15, spot === 'rio' ? -106 - i * 3 : -127 - i * 14); dummy.rotation.set(Math.sin(clock * 1.2 + i) * 0.04, 0, Math.sin(clock + i) * 0.03); dummy.scale.setScalar(0.9); dummy.updateMatrix(); fleet.setMatrixAt(i, dummy.matrix); fleet.instanceMatrix.needsUpdate = true; }
      for (const a of arrows) a.visible = false;
      const cap = capacity(S), size = (/** @type {number} */ v) => Math.cbrt(Math.min(1, v / cap)) * (0.55 + S.yard * 0.1);
      rawPile.scale.setScalar(Math.max(0.001, size(S.raw))); cleanPile.scale.setScalar(Math.max(0.001, size(S.clean)));
      const sk = 0.55 + S.sieve * 0.12, washing = S.sieve > 0 && S.raw > 0 && wash(S) > 0;
      sieve.g.visible = S.sieve > 0; sieve.g.scale.setScalar(sk);
      if (washing) { sieve.run(dt); if (Math.random() < dt * 14) dust.emit(CLEAN.x - 6.5 * (1 - sk * 0.2), GROUND + 5 * sk, SIEVE.z, [2, -1, Math.random() - 0.5], cTmp.set(0xf0d8a8), 0.7, 0.8); if (Math.random() < dt * 5) api.burst(SIEVE.x, GROUND + 6 * sk, SIEVE.z + 1.6 * sk, 1, 0x9fdcf0); }
      saplings.count = S.over ? planted.length : Math.min(planted.length, count(S, 'mudas') * 7);
      capy.forEach((g, i) => { g.visible = S.over || S.boost > 0; g.position.y = GROUND + Math.abs(Math.sin(clock * 3 + i)) * 0.25; });

      // máquinas
      for (const [u, m] of machines) if (!S.units.includes(u)) { scene.remove(m.g); machines.delete(u); }
      let pipes = 0, balls = 0, sucking = false;
      const MOUTH = Math.atan2(RAW.x, RAW.z), reach = [MOUTH, MOUTH], pipesNow = /** @type {number[][]} */ ([]);
      /** @type {{ u: any, x: number, z: number, y: number, w: number, on: boolean, feed: number }[]} */
      const dry = [];
      for (const u of S.units) {
        let m = machines.get(u);
        const wet = MACHINES.find((x) => x.id === u.k)?.kind === 'wet';
        if (!m) { const made = machineModel(u.k); m = { ...made, yaw: 0, lean: new THREE.Quaternion(), v: 0, puff: 0 }; machines.set(u, m); m.g.position.set(u.x, GROUND, u.z); scene.add(m.g); }
        const g = m.g, k = Math.min(1, dt * 8), sand = hAt(u.x, u.z), floats2 = wet && sand < S.T.level - 0.4, y = Math.max(wet ? S.T.level : S.T.level - 0.7, sand), px = g.position.x, pz = g.position.z, over = wet ? 0 : bump(px, pz);
        g.position.x += (u.x - px) * k; g.position.z += (u.z - pz) * k; g.position.y += (y + over + (wet ? Math.sin(clock * 2 + u.x) * 0.1 : 0) - g.position.y) * k;
        m.v += (Math.hypot(g.position.x - px, g.position.z - pz) / Math.max(dt, 0.001) - m.v) * Math.min(1, dt * 6);
        // a caminho, olha para onde anda; no posto, a de terra olha o barranco e a balsa fica de costas para a margem
        const going = m.v > 0.7, turn = going ? Math.atan2(g.position.x - px, g.position.z - pz) : wet && !u.drive ? Math.atan2(-u.x, -u.z) : Math.atan2(u.tx - u.x, u.tz - u.z);
        if (going || wet || Math.hypot(u.tx - u.x, u.tz - u.z) > 1) m.yaw += Math.atan2(Math.sin(turn - m.yaw), Math.cos(turn - m.yaw)) * Math.min(1, dt * (wet ? 1.2 : 3));
        const d = Math.max(2, BODY[u.k].size * 0.6), sx = floats2 ? Math.sin(clock * 1.7 + u.z) * 0.025 : Math.atan((hAt(u.x, u.z + d) - hAt(u.x, u.z - d)) / (2 * d)), sz = floats2 ? Math.sin(clock * 1.4 + u.x) * 0.03 : Math.atan((hAt(u.x + d, u.z) - hAt(u.x - d, u.z)) / (2 * d));
        tilt.set(-sx, 0, sz); lean.setFromEuler(tilt); m.lean.slerp(lean, Math.min(1, dt * 4)); spin.setFromAxisAngle(UP, m.yaw);
        // balde cheio: gira para o lado da esteira, despeja e volta para o barranco
        const wheel = u.k === 'roda', hand = u.k === 'ajudante', side = Math.atan2(-g.position.x, 0), half = u.busy && !wet && !wheel ? smooth(u.cycle / 0.2) * (1 - smooth((u.cycle - 0.4) / 0.22)) : 0, swing = half * Math.atan2(Math.sin(side - m.yaw), Math.cos(side - m.yaw));
        if (!m.slews) spin.setFromAxisAngle(UP, m.yaw + swing);
        g.quaternion.copy(m.lean).multiply(spin);
        if (!wet) {
          const arm = Math.min(Math.abs(g.position.x), hand ? 1.7 : wheel ? 9 : u.k === 'dragline' ? 12 : u.k === 'carregadeira' ? 5 : 5.6 * g.scale.x);
          dry.push({ u, x: g.position.x - Math.sign(g.position.x) * arm, z: g.position.z, y: g.position.y + (hand ? 0.5 : 1.1), w: hand ? 0.5 : wheel ? 1.5 : 0.85, on: Math.hypot(g.position.x, g.position.z) < RADIUS && (!!u.drive || m.v < 0.8), feed: u.busy && (wheel || (u.cycle > 0.18 && u.cycle < 0.52)) ? (hand ? 0.7 : 1.3) : 0 });
        }
        m.move({ turn: swing, c: u.cycle, busy: u.busy, t: clock, dt, depth: S.T.level - hAt(u.x + Math.sin(m.yaw) * 8, u.z + Math.cos(m.yaw) * 8), v: m.v });
        g.visible = !S.over; if (S.over) continue; // no fim, a frota vai embora e fica o lago
        if (u.drive && !(u.drive === me && chase.near)) { const a = arrows[u.drive === me ? 0 : 1]; a.visible = true; a.position.set(g.position.x, g.position.y + 9 + Math.sin(clock * 5) * 0.6, g.position.z); a.rotation.y = clock * 2; }
        if (u.busy && Math.random() < dt * 5) api.burst(wet ? u.x + Math.sin(m.yaw) * 9 * g.scale.x : u.tx, Math.max(y, 0), wet ? u.z + Math.cos(m.yaw) * 9 * g.scale.x : u.tz, 1, wet ? 0xbfe9f5 : 0xe0b76a);
        if (u.k !== 'ajudante' && (m.v > 0.5 || u.busy) && (m.puff += dt) > 0.35) { m.puff = 0; dust.emit(g.position.x - Math.sin(m.yaw) * 1.6, g.position.y + 4 * g.scale.x, g.position.z - Math.cos(m.yaw) * 1.6, [0.6, 1.8, 0.2], cTmp.set(0x5a544c), 0.9, 1.6); if (!wet && m.v > 0.5) dust.emit(g.position.x, g.position.y, g.position.z, [Math.random() - 0.5, 0.8, Math.random() - 0.5], cTmp.set(look.sand), 2, 1.5); }
        if (wet) { // o tubo sai de trás da balsa, boia até a margem mais próxima e entra no tubo que dá a volta no areal
          const s = g.scale.x, a = v1.set(-0.2, 1.2, -4.5).applyQuaternion(g.quaternion).multiplyScalar(s).add(g.position), r0 = Math.hypot(g.position.x, g.position.z) || 1, bx = g.position.x / r0 * RING, bz = g.position.z / r0 * RING, back = Math.min(6 * s, (RADIUS - r0) * 0.4);
          const cx = a.x - Math.sin(m.yaw) * back, cz = a.z - Math.cos(m.yaw) * back, len = Math.hypot(cx - a.x, cz - a.z) + Math.hypot(bx - cx, bz - cz), n = Math.min(40, Math.max(3, Math.round(len / 2.4)));
          let ox = a.x, oy = a.y, oz = a.z;
          for (let i = 1; i <= n && pipes < PIPES; i++) {
            const t = i / n, x = (1 - t) * (1 - t) * a.x + 2 * t * (1 - t) * cx + t * t * bx, z = (1 - t) * (1 - t) * a.z + 2 * t * (1 - t) * cz + t * t * bz, base = Math.hypot(x, z) < RADIUS ? hAt(x, z) : GROUND, afloat = base < S.T.level - 0.2;
            let yy = Math.max(base, S.T.level) + 0.35 * s + (afloat ? Math.sin(clock * 2 + x) * 0.08 : 0); yy += (a.y - yy) * smooth(1 - i / 2.5);
            dummy.position.set((x + ox) / 2, (yy + oy) / 2, (z + oz) / 2); dummy.lookAt(x, yy, z); dummy.scale.set(s, s, Math.hypot(x - ox, yy - oy, z - oz) + 0.12); dummy.updateMatrix(); hose.setMatrixAt(pipes++, dummy.matrix);
            if (afloat && i % 3 === 0 && i > 1) { dummy.scale.set(s, s, s); dummy.updateMatrix(); floats.setMatrixAt(balls++, dummy.matrix); }
            ox = x; oy = yy; oz = z;
          }
          const f = Math.atan2(bx, bz); pipesNow.push([a.x, a.z, bx, bz]); if (f < MOUTH) reach[0] = Math.min(reach[0], f); else reach[1] = Math.max(reach[1], f);
          if (u.busy) sucking = true;
        }
      }
      // tubo da margem: recolhe de todas as balsas e termina no monte sujo
      tubes = pipesNow;
      for (const e of [0, 1]) {
        ring[e] += (reach[e] - ring[e]) * Math.min(1, dt * 3); const span = Math.abs(ring[e] - MOUTH), n = Math.ceil(span * RING / 3), dir = e ? 1 : -1;
        for (let i = 0; i < n && pipes < PIPES; i++) { const p = MOUTH + dir * span * (i / n), w = MOUTH + dir * span * ((i + 1) / n), x = Math.sin(p) * RING, z = Math.cos(p) * RING, x2 = Math.sin(w) * RING, z2 = Math.cos(w) * RING; dummy.position.set((x + x2) / 2, GROUND + 0.65, (z + z2) / 2); dummy.lookAt(x2, GROUND + 0.65, z2); dummy.scale.set(1.7, 1.7, Math.hypot(x2 - x, z2 - z) + 0.2); dummy.updateMatrix(); hose.setMatrixAt(pipes++, dummy.matrix); if (i % 5 === 2) { dummy.scale.set(1.05, 1.05, 0.5); dummy.updateMatrix(); floats.setMatrixAt(balls++, dummy.matrix); } }
      }
      if (reach[0] < MOUTH || reach[1] > MOUTH) { // sobe da margem e joga no alto do monte
        const x0 = Math.sin(MOUTH) * RING, z0 = Math.cos(MOUTH) * RING, top = GROUND + 2.6 + 5.6 * size(S.raw), x1 = RAW.x - 2.5; let ox = x0, oy = GROUND + 0.65, oz = z0;
        for (let i = 1; i <= 5; i++) { const t = i / 5, x = x0 + (x1 - x0) * t, y = GROUND + 0.65 + (top - GROUND - 0.65) * smooth(t * 1.1), z = z0 + (RAW.z - z0) * t; dummy.position.set((x + ox) / 2, (y + oy) / 2, (z + oz) / 2); dummy.lookAt(x, y, z); dummy.scale.set(1.7, 1.7, Math.hypot(x - ox, y - oy, z - oz) + 0.2); dummy.updateMatrix(); if (pipes < PIPES) hose.setMatrixAt(pipes++, dummy.matrix); ox = x; oy = y; oz = z; }
        if (sucking && Math.random() < dt * 60) dust.emit(ox, oy, oz, [(Math.random() - 0.5) * 2, 0.5, 2.5 + Math.random() * 2], cTmp.set(Math.random() < 0.5 ? 0xc79a62 : 0xb8d4d4), 1.8, 0.8);
      }
      hose.count = pipes; floats.count = balls; hose.instanceMatrix.needsUpdate = floats.instanceMatrix.needsUpdate = true;

      // caminhões e trens: o movimento é do traffic.js; aqui só se desenha
      road.step(dt, S.hauls, S.raw + S.clean > 0.3 || S.rate.sell > 0);
      for (const [h, m] of trucks) if (!road.cars.has(h)) { scene.remove(m.g); trucks.delete(h); }
      let loading = 0;
      for (const [h, c] of road.cars) {
        let m = trucks.get(h); const train = c.k === 'trem', p = pose(c);
        if (!m) { m = truckModel(c.k, loadMat); trucks.set(h, m); m.g.scale.setScalar(1.25); scene.add(m.g); }
        for (const w of m.wheels) w.rotation.z -= (c.v * dt) / (w.position.y * 1.25);
        m.g.position.set(p.x, GROUND + (c.stuck ? -0.3 : train ? 0.45 : 0.1), p.z); m.g.rotation.set(0, p.yaw, c.stuck ? 0.1 : 0);
        if (train) m.sand.children.forEach((w, i) => { const k = Math.max(0, Math.min(1, (GATE + 4 - (c.x - (5 - i * 9) * 1.25)) / 8)); w.visible = c.fill > 0 && k > 0.03; w.scale.y = Math.max(0.05, k); }); // vagão por vagão
        else { m.sand.visible = c.fill > 0.02; m.sand.scale.y = Math.max(0.05, c.fill); }
        m.g.visible = Math.abs(p.x) < 290;
        if (c.filling) { loading = Math.max(loading, p.z + 1); if (Math.random() < dt * 40) dust.emit(GATE, GROUND + 7.2, p.z, [(Math.random() - 0.5) * 0.6, -5, (Math.random() - 0.5) * 0.6], cTmp.set(0xe8cc98), 0.9, 0.6); }
        if (!train && c.v > 5 && Math.abs(p.x) < 130 && Math.random() < dt * 7) dust.emit(p.x + 6, GROUND + 0.4, p.z, [2, 1, Math.random() - 0.5], cTmp.set(0xc9a878), 2.2, 1.4);
      }
      const rawTop = GROUND + 1.6 + 5.6 * size(S.raw);
      line.draw(dt, { level: S.T.level, hAt, top: rawTop, cleanTop: GROUND + 1 + 4 * size(S.clean), over: S.over, train: count(S, 'trem') > 0, loading, dry });
      if (line.spill > 0.05 && !S.over && Math.random() < dt * 30) dust.emit(RAW.x, rawTop + 0.8, RAW.z, [-1 + Math.random(), -1.5, Math.random() - 0.5], cTmp.set(0xc79a62), 1, 0.7);
      for (const [id, p] of pops) { p.t += dt; p.s.position.y = 6 + p.t * 5; p.s.material.opacity = Math.min(1, 3 - p.t); if (p.t > 3) { scene.remove(p.s); p.s.material.map?.dispose(); p.s.material.dispose(); pops.delete(id); } }
      dust.update(dt);

      // câmera: de cima quando longe, baixa quando perto; dirigindo, atrás da máquina
      if (S.over) view.x = Math.sin(clock * 0.15) * 14;
      const pitch = 0.32 + 0.52 * smooth((view.dist - 40) / 120), cy = Math.max(S.T.level, 0) + 1.5; // rad acima do horizonte
      eye.set(view.x, Math.sin(pitch) * view.dist + 2, view.z + Math.cos(pitch) * view.dist); aim.set(view.x, cy, view.z);
      const m = chase.on && machines.get(chase.on), want = m && chase.near ? 1 : 0; chase.k += (want - chase.k) * Math.min(1, dt * 3.2); if (chase.k < 0.002) chase.k = 0;
      if (m) {
        chase.yaw += Math.atan2(Math.sin(m.yaw - chase.yaw), Math.cos(m.yaw - chase.yaw)) * Math.min(1, dt * 1.6);
        const b = BODY[chase.on.k].size, far = (W < H ? 15 : 10) + b * 3, s = Math.sin(chase.yaw), c = Math.cos(chase.yaw), p = m.g.position;
        v1.set(p.x - s * far, p.y + 5 + b * 1.9, p.z - c * far); { const r = Math.hypot(v1.x, v1.z), l = v1.z > 50 ? RADIUS + 2 : RADIUS + 14; if (r > l) { v1.x *= l / r; v1.z *= l / r; v1.y += (r - l) * 0.5; } } v1.y = Math.max(v1.y, (Math.hypot(v1.x, v1.z) < RADIUS ? hAt(v1.x, v1.z) : around(spot, v1.x, v1.z)) + 2.5);
        // nada de areia entre a câmera e a máquina
        for (let i = 1; i < 6; i++) { const t = i / 6, x = v1.x + (p.x - v1.x) * t, z = v1.z + (p.z - v1.z) * t; if (Math.hypot(x, z) < RADIUS) v1.y = Math.max(v1.y, (hAt(x, z) + 1.2 - (p.y + 2) * t) / (1 - t)); }
        v1.y = Math.min(v1.y, p.y + 14 + b * 3);
        const e = Math.min(1, dt * 5); if (chase.k < 0.02) { chase.eye.copy(v1); chase.aim.copy(p); } chase.eye.lerp(v1, e); chase.aim.lerp(v2.set(p.x + s * (5 + b), p.y + 2 + b * 0.3, p.z + c * (5 + b)), e);
      }
      const k = smooth(chase.k); eye.lerp(chase.eye, k); aim.lerp(chase.aim, k);
      cam.position.copy(eye); cam.lookAt(aim); if (dome) dome.position.copy(eye);
      drops.material.uniforms.at.value.copy(aim); drops.material.uniforms.box.value = Math.max(30, eye.distanceTo(aim) * 0.7);
      // sombra só onde a câmera olha, para ficar nítida de perto
      const SH = Math.round((28 + (Math.min(125, view.dist * 0.5) - 28) * (1 - k)) / 6) * 6;
      if (SH !== mark) { mark = SH; Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 1, far: 460 }); sun.shadow.camera.updateProjectionMatrix(); }
      const cs = SH / 20; sun.target.position.set(Math.round(aim.x / cs) * cs, 0, Math.round(aim.z / cs) * cs); sun.position.copy(sun.target.position).addScaledVector(sunDir, 230);
      if (q === 2) post.render(scene, cam); else renderer.render(scene, cam);
    },
  };
  decorate('areal');
  return api;
}
