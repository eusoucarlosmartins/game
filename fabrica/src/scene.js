// scene.js — a fábrica em 3D, vista de cima e de lado, com a lanterna do Heitor, as
// lâmpadas e a escuridão. As regras ficam em sim.js e mp.js. Uma casa do mapa = 1,5 m;
// x do jogo = x da cena, y do jogo = z da cena.
import * as THREE from 'three';
import { KINDS, objective } from './sim.js';
import { canSee } from './world.js';
import { cam, hash, minimap } from './render.js';
import { THING, gear, mouse, slime, robot, locker, generator } from './figures.js';
import { stage, look, drawn, many, wipe } from '../../comum/cena.js';
import { kid } from '../../comum/gente.js';
import { kit } from '../../tempestade/src/models.js';

const U = 1.5, HI = 1.05, LAMP = 3.6, PX = 6;
/** Luz das grades do chão em algumas fases. @type {Record<string, [number, number, number]>} */
const HOT = { fundicao: [1.5, 0.5, 0.12], laboratorio: [0.35, 1.2, 0.3], controle: [0.35, 0.5, 1.4] };
const near = (/** @type {number} */ dt, /** @type {number} */ k) => 1 - Math.exp(-dt * k), arc = (/** @type {number} */ a) => Math.atan2(Math.sin(a), Math.cos(a));
const DIR = [[0, 1], [0, -1], [1, 0], [-1, 0]];

/** @param {HTMLCanvasElement} canvas @param {number} quality */
export function createScene(canvas, quality) {
  const S = stage(canvas, { sun: [-0.42, 0.86, 0.3], quality, glow: 0x20242c, far: 300 }), { scene, camera } = S;
  S.setLook(look({ top: 0x05070d, mid: 0x0a0e18, low: 0x0a0e18, hill: 0x05070d, fog: 0x05070d, far: 0.00001, sun: 0xffe8c8, sunK: 2.7, amb: 1.7, env: 0.5, expo: 1.15, tint: [1.02, 1, 0.98], shade: [0.92, 0.98, 1.12], sat: 1.12, night: true }));
  S.hemi.color.set(0xc8d8f0); S.hemi.groundColor.set(0x8a7a68);
  // ---- luz do jogo: cada ponto fica claro conforme a lanterna, as lâmpadas e as paredes ----
  const blank = () => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; };
  const L = { hero: { value: new THREE.Vector2() }, face: { value: new THREE.Vector2(0, 1) }, size: { value: new THREE.Vector2(1, 1) }, amb: { value: 0.2 }, lampT: { value: blank() }, wallT: { value: blank() }, torch: { value: 1 } };
  const lit = (/** @type {any} */ m) => { m.onBeforeCompile = (/** @type {any} */ s) => { Object.assign(s.uniforms, L); s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wq = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nwq = instanceMatrix * wq;\n#endif\nvW = (modelMatrix * wq).xyz;');
    s.fragmentShader = `varying vec3 vW; uniform vec2 hero, face, size; uniform float amb, torch; uniform sampler2D lampT, wallT;
      vec3 lamp(){ vec2 t = vW.xz / ${U.toFixed(1)}, d = t - hero; float r = max(length(d), .001), v = 1.;
        for (int i = 1; i <= 12; i++) { vec2 p = hero + d * (float(i) / 12.) * max(0., 1. - .55 / r); v *= 1. - texture2D(wallT, p / size).r * .5; }
        float f = smoothstep(5.2, .8, r), c = smoothstep(.62, .95, dot(d / r, face)) * smoothstep(9., 1., r) * smoothstep(.2, 1.2, r);
        return amb * vec3(.72, .9, 1.3) + texture2D(lampT, t / size).rgb * 1.6 + vec3(1.12, 1., .8) * torch * (f * mix(.34, .95, v) + c * v * .6); }
      ` + s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\nvec3 lm = lamp(); gl_FragColor.rgb *= lm / (1. + max(0., max(lm.r, lm.g) - 1.) * .6);'); }; return m; };
  const VC = lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.12 })), SHINY = lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.25, emissive: 0x6a5a30, emissiveIntensity: 0.35 }));
  const SLIME = lit(new THREE.MeshStandardMaterial({ color: 0x86cc22, roughness: 0.12, metalness: 0, emissive: 0x3a7a08, emissiveIntensity: 0.5 })), MUD = lit(new THREE.MeshStandardMaterial({ color: 0x5f9a14, roughness: 0.08, emissive: 0x2a5a04, emissiveIntensity: 0.5 }));
  const glow = (/** @type {number} */ c) => new THREE.MeshBasicMaterial({ color: c }), Mats = { skin: VC, glow, slime: SLIME };
  const add2 = (/** @type {number} */ c, /** @type {number} */ o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending });
  const halo = drawn(64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  const bricks = drawn(256, (c) => { c.fillStyle = '#8c8478'; c.fillRect(0, 0, 256, 256); for (let j = 0; j < 6; j++) for (let i = -1; i < 4; i++) { const v = 205 + (hash(i + 7, j * 5 + 3) % 45); c.fillStyle = `rgb(${v},${v - 6},${v - 12})`; c.fillRect(i * 85.4 + (j % 2) * 42 + 3, j * 42.7 + 3, 80, 37); } }); bricks.wrapS = bricks.wrapT = THREE.RepeatWrapping;

  let world = new THREE.Group(), key = /** @type {any} */ (null), fresh = true, W = 1, H = 1, clock = 0, wide = 0, deep = 0, lastCaught = 0, shake = 0;
  /** @type {{ x: number, y: number, k: string, m: THREE.Object3D, open: number, lamp: THREE.MeshBasicMaterial }[]} */ let doors = [];
  /** @type {(ReturnType<typeof locker> & { x: number, y: number })[]} */ let lockers = [];
  /** @type {{ m: THREE.Object3D, x: number, y: number, on: () => boolean, tilt: boolean }[]} */ let things = [];
  /** @type {{ m: THREE.Mesh, v: number }[]} */ let gears = [];
  /** @type {{ kind: string, k: ReturnType<typeof slime>, cone: THREE.Mesh | null, x: number, z: number, v: number }[]} */ let beasts = [];
  /** @type {{ cloth: THREE.Mesh, pad: THREE.MeshBasicMaterial }[]} */ let flags = [];
  /** @type {ReturnType<typeof generator> | null} */ let gen = null;
  /** @type {THREE.InstancedMesh | null} */ let bubbles = null; let mud = /** @type {number[][]} */ ([]), vents = /** @type {number[][]} */ ([]), walls = '';
  const people = /** @type {Map<string, { k: import('../../comum/gente.js').Kid, yaw: number }>} */ (new Map());
  const rat = mouse().mesh(VC), rings = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 32).rotateX(-Math.PI / 2), add2(0xf472b6, 0.7)); m.position.y = 0.06; return m; }); scene.add(rat, ...rings);
  const torch = kit().bar(0x30343c, [0, 0, -0.12], [0, 0, 0.1], 0.04).bar(0xe8b830, [0, 0, 0.1], [0, 0, 0.2], 0.05, 0.08).mesh(VC);

  /** @param {any} g */
  function build(g) {
    wipe(world); world = new THREE.Group(); scene.add(world); doors = []; lockers = []; things = []; gears = []; beasts = []; flags = []; gen = null; bubbles = null; mud = []; vents = []; walls = '';
    for (const p of people.values()) wipe(p.k.root); people.clear();
    const M = g.W, w = M.w, h = M.h, T = M.tiles, at = (/** @type {number} */ x, /** @type {number} */ y) => T[y]?.[x] ?? '#', brick = (/** @type {number} */ x, /** @type {number} */ y) => at(x, y) === '#', hot = HOT[g.level?.id]; wide = w; deep = h; L.size.value.set(w, h);
    // ilhas de "parede" no meio da sala viram máquinas
    const rim = new Set(['0,0']), queue = [[0, 0]]; while (queue.length) { const [x, y] = /** @type {number[]} */ (queue.pop()); for (const [a, b] of DIR) { const n = `${x + a},${y + b}`; if (x + a >= 0 && y + b >= 0 && x + a < w && y + b < h && !rim.has(n) && T[y + b][x + a] !== '.' && 'DQPEp#'.includes(T[y + b][x + a])) { rim.add(n); queue.push([x + a, y + b]); } } }
    const isl = (/** @type {number} */ x, /** @type {number} */ y) => brick(x, y) && !rim.has(`${x},${y}`);
    // piso inteiro numa pintura só
    const q = w > 40 ? 40 : 48, cv = document.createElement('canvas'); cv.width = w * q; cv.height = h * q; const c = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d')), fl = g.level?.floor || ['#5d6675', '#57606f'];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const px = x * q, py = y * q, n = hash(x, y), k = at(x, y); c.fillStyle = fl[(x + y) % 2]; c.fillRect(px, py, q, q); c.fillStyle = `rgba(${n % 2 ? '255,255,255' : '0,0,0'},${(n % 9) / 160})`; c.fillRect(px, py, q, q);
      c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 1.5; c.strokeRect(px + 0.7, py + 0.7, q - 1.4, q - 1.4); c.strokeStyle = 'rgba(255,255,255,0.1)'; c.beginPath(); c.moveTo(px + 2.5, py + q - 3); c.lineTo(px + 2.5, py + 2.5); c.lineTo(px + q - 3, py + 2.5); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.22)'; for (const a of [0.14, 0.86]) for (const b of [0.14, 0.86]) { c.beginPath(); c.arc(px + a * q, py + b * q, 1.6, 0, 7); c.fill(); }
      if (k === '.') {
        if (n < 8) { c.fillStyle = '#20262e'; c.fillRect(px + q * 0.14, py + q * 0.14, q * 0.72, q * 0.72); for (let i = 0; i < 6; i++) { c.fillStyle = hot ? `rgb(${hot.map((v) => Math.min(255, v * 170)).join(',')})` : '#07090c'; c.fillRect(px + q * 0.2, py + q * (0.2 + i * 0.105), q * 0.6, q * 0.055); } vents.push([x + 0.5, y + 0.5, n]); }
        else if (n < 11) { c.fillStyle = 'rgba(10,12,18,0.32)'; c.beginPath(); c.ellipse(px + q * 0.5, py + q * 0.52, q * 0.4, q * 0.26, n, 0, 7); c.arc(px + q * 0.8, py + q * 0.3, q * 0.09, 0, 7); c.fill(); }
        else if (n < 17) { c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(px + q * 0.06, py + q * 0.3); c.lineTo(px + q * 0.36, py + q * 0.5); c.lineTo(px + q * 0.52, py + q * 0.42); c.lineTo(px + q * 0.9, py + q * 0.75); c.stroke(); }
      }
      for (const [a, b] of DIR) if (k !== '#' && 'DQEP'.includes(at(x + a, y + b))) for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#14161a' : '#e8b41c'; const o = (i * q) / 6; if (b) c.fillRect(px + o, b > 0 ? py + q * 0.84 : py, q / 6 + 0.5, q * 0.16); else c.fillRect(a > 0 ? px + q * 0.84 : px, py + o, q * 0.16, q / 6 + 0.5); }
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ('#xT'.includes(at(x, y))) for (const [a, b] of DIR) if (!'#xT'.includes(at(x + a, y + b))) { const sx = (x + (a > 0 ? 1 : 0)) * q, sy = (y + (b > 0 ? 1 : 0)) * q, gr = c.createLinearGradient(sx, sy, sx + a * q * 0.45, sy + b * q * 0.45); gr.addColorStop(0, 'rgba(0,0,0,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(a < 0 ? sx - q * 0.45 : sx, b < 0 ? sy - q * 0.45 : sy, a ? q * 0.45 : q, b ? q * 0.45 : q); }
    const ft = new THREE.CanvasTexture(cv); ft.colorSpace = THREE.SRGBColorSpace; ft.anisotropy = 8;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w * U, h * U).rotateX(-Math.PI / 2).translate(w * U / 2, 0, h * U / 2), lit(new THREE.MeshStandardMaterial({ map: ft, roughness: 0.55, metalness: 0.15 }))); floor.receiveShadow = true; world.add(floor);
    // paredes de tijolo
    const pos = /** @type {number[]} */ ([]), uv = /** @type {number[]} */ ([]), cap = kit(), deco = kit(), base = new THREE.Color(g.level?.wall || '#7c5a3a'), trim = base.clone().lerp(new THREE.Color(0xffffff), 0.3).getHex(), top = base.clone().multiplyScalar(0.5).getHex(), glass = [], lamps = [];
    const steel = [0x5c6874, 0x6a5c50, 0x4c6a70];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = at(x, y), X = (x + 0.5) * U, Z = (y + 0.5) * U, n = hash(x, y);
      if (k === '#' && !isl(x, y)) {
        cap.box(top, X, HI - 0.02, Z, U, 0.04, U);
        for (const [a, b] of DIR) if (!brick(x + a, y + b) || isl(x + a, y + b)) {
          if (x + a < 0 || y + b < 0 || x + a >= w || y + b >= h) continue;
          const cx = X + a * U / 2, cz = Z + b * U / 2, tx = b * U / 2, tz = -a * U / 2, u0 = (a ? Z : X) / U; pos.push(cx - tx, 0, cz - tz, cx + tx, 0, cz + tz, cx + tx, HI, cz + tz, cx - tx, 0, cz - tz, cx + tx, HI, cz + tz, cx - tx, HI, cz - tz); uv.push(u0, 0, u0 + 1, 0, u0 + 1, 0.9, u0, 0, u0 + 1, 0.9, u0, 0.9);
          cap.box(trim, cx - a * 0.05, HI, cz - b * 0.05, a ? 0.2 : U + 0.1, 0.1, b ? 0.2 : U + 0.1).box(0x2a2e36, cx + a * 0.03, 0.09, cz + b * 0.03, a ? 0.06 : U, 0.18, b ? 0.06 : U);
        }
        if (y + 1 < h && !brick(x, y + 1) && !'DQEP'.includes(at(x, y + 1))) { // de frente para a câmera
          const f = Z + U / 2;
          if (n < 18) { deco.bar(0x7a8894, [X - U / 2, 0.7, f + 0.12], [X + U / 2, 0.7, f + 0.12], 0.09, 0.09, 12).bar(0xb0683c, [X - 0.12, 0.7, f + 0.12], [X + 0.12, 0.7, f + 0.12], 0.13, 0.13, 12).bar(0x7a8894, [X - U / 2, 0.44, f + 0.08], [X + U / 2, 0.44, f + 0.08], 0.045); if (n < 5) vents.push([x + 0.5, y + 1.02, 99]); }
          else if (n < 27) { const m = gear(0.38, n % 2 ? 0xb8a890 : 0xb87840).mesh(VC); m.position.set(X, 0.56, f + 0.1); world.add(m); gears.push({ m, v: n % 2 ? 0.9 : -0.9 }); }
          else if (n < 38) { deco.box(0x2a3038, X, 0.58, f + 0.03, 1.02, 0.66, 0.06).box(0x2a3038, X, 0.58, f + 0.07, 0.05, 0.62, 0.03).box(0x2a3038, X, 0.58, f + 0.07, 0.92, 0.05, 0.03); glass.push([X, 0.58, f + 0.062, 0.9, 0.6, 0x5a90d8]); lamps.push([x + 0.5, y + 1.3, 1.5, 0.12, 0.24, 0.5]); }
          else if (n < 50) { deco.box(0x39424e, X, 0.58, f + 0.06, 0.8, 0.6, 0.12).box(0x14181e, X - 0.14, 0.66, f + 0.125, 0.38, 0.28, 0.02); glass.push([X - 0.14, 0.66, f + 0.14, 0.32, 0.22, 0x2a9a6a]); for (let i = 0; i < 3; i++) glass.push([X + 0.22, 0.76 - i * 0.13, f + 0.125, 0.09, 0.07, [0xff5040, 0xffc830, 0x40e080][(i + n) % 3]]); }
          else if (n < 57) { deco.box(0xe8dcc0, X, 0.58, f + 0.02, 0.62, 0.72, 0.03, [0, 0, 0.05]).box([0xd04838, 0x3878c0, 0xe0a020][n % 3], X, 0.7, f + 0.04, 0.46, 0.3, 0.01, [0, 0, 0.05]).box(0x4a4038, X, 0.42, f + 0.04, 0.4, 0.05, 0.01, [0, 0, 0.05]).box(0x4a4038, X, 0.34, f + 0.04, 0.3, 0.04, 0.01, [0, 0, 0.05]); }
        }
      } else if (k === '#') { // máquina
        const s = steel[(x + y * 3) % 3 === 0 ? 1 : (n % 2) * 2], side = DIR.map(([a, b]) => (brick(x + a, y + b) ? U / 2 : U / 2 - 0.05)); deco.box(s, X + (side[2] - side[3]) / 2, 0.48, Z + (side[0] - side[1]) / 2, side[2] + side[3], 0.96, side[0] + side[1]).box(0xe0a828, X, 0.1, Z, U, 0.14, U).box(0x2c343c, X, 0.98, Z, U - 0.1, 0.06, U - 0.1);
        if (n % 4 === 0) { const m = gear(0.52, 0xc08a48).mesh(VC); m.rotation.x = -Math.PI / 2; const o = new THREE.Group(); o.add(m); o.position.set(X, 1.08, Z); world.add(o); gears.push({ m, v: 0.7 }); } else if (n % 4 === 1) deco.bar(0x8a96a0, [X, 1, Z], [X, 1.4, Z], 0.48, 0.44, 20).bar(0xc8d0d6, [X, 1.4, Z], [X, 1.46, Z], 0.3, 0.2, 16).ball(0xd04030, X + 0.3, 1.46, Z, 0.07); else if (n % 4 === 2) deco.bar(0xb0683c, [X - 0.7, 1.16, Z - 0.2], [X + 0.7, 1.16, Z - 0.2], 0.14, 0.14, 12).bar(0x7a8894, [X - 0.7, 1.12, Z + 0.24], [X + 0.7, 1.12, Z + 0.24], 0.1, 0.1, 12); else { deco.box(0x39424e, X, 1.14, Z, 0.9, 0.28, 0.6); glass.push([X, 1.14, Z + 0.31, 0.6, 0.16, 0x38c0a0]); }
        if (!brick(x, y + 1)) for (let i = 0; i < 4; i++) deco.box(0x20262c, X, 0.36 + i * 0.12, Z + U / 2 - 0.04, 0.9, 0.05, 0.03);
      } else if (k === 'x') { const m = new THREE.Mesh(THING[n % 3 ? 'crate' : 'barrels'](), VC); m.position.set(X, 0, Z); m.rotation.y = n % 3 ? ((n % 5) - 2) * 0.03 : n; m.castShadow = m.receiveShadow = true; world.add(m); }
      else if (k === '~') mud.push([x, y]);
      else if ('DQPE'.includes(k)) {
        const across = !brick(x - 1, y) || !brick(x + 1, y), group = new THREE.Group(), slab = new THREE.Group(), col = { D: 0xc83030, Q: 0x2f68d0, P: 0x7c3aed, E: 0x0f8a7c }[k] || 0, lamp = glow({ D: 0xff6050, Q: 0x60a0ff, P: 0xb090ff, E: 0x5effe0 }[k] || 0);
        const y0 = brick(x, y - 1) || 'DQ'.includes(at(x, y - 1)), wd = U, kk = kit().box(col, 0, 0.68, 0, wd, 1.36, 0.42).box(0x2c323a, 0, 1.38, 0, wd, 0.08, 0.5); void y0; for (const s of [-1, 1]) { for (let i = -2; i < 3; i++) kk.box(0xf2cc30, i * 0.3, 0.2, s * 0.212, 0.13, 0.3, 0.01, [0, 0, 0.6]); kk.box(0x1c2026, 0, 0.82, s * 0.215, 0.62, 0.46, 0.02); }
        const mark = drawn(128, (d) => { d.fillStyle = '#12161c'; d.fillRect(0, 0, 128, 128); d.textAlign = 'center'; d.textBaseline = 'middle'; d.fillStyle = '#fff'; d.font = `800 ${k === 'E' ? 30 : 92}px 'Baloo 2', system-ui`; if (k === 'E') { d.fillStyle = '#5effe0'; d.fillText('SAÍDA', 64, 40); d.font = '56px system-ui'; d.fillText('🔐', 64, 92); } else if (k === 'P') d.fillText('?', 64, 72); else { d.fillStyle = k === 'D' ? '#ff6a5a' : '#6aa8ff'; d.beginPath(); d.roundRect(18, 34, 92, 60, 10); d.fill(); d.fillStyle = '#fff'; d.fillRect(30, 46, 24, 18); d.fillRect(30, 74, 66, 8); } });
        slab.add(kk.mesh(VC)); for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.42), new THREE.MeshBasicMaterial({ map: mark })); p.position.set(0, 0.82, s * 0.23); if (s < 0) p.rotation.y = Math.PI; slab.add(p); } const up = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.42).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: mark })); up.position.y = 1.43; if (across) { up.rotation.y = -Math.PI / 2; } slab.add(up);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(wd, 0.07, 0.07), lamp); bar.position.set(0, 1.44, 0.26); slab.add(bar); const bar2 = bar.clone(); bar2.position.z = -0.26; slab.add(bar2);
        group.add(slab); group.position.set(X, 0, Z); group.rotation.y = across ? Math.PI / 2 : 0; world.add(group); doors.push({ x, y, k, m: slab, open: 0, lamp }); if (k === 'E') lamps.push([x + 0.5, y + 0.5, 2.6, 0.25, 0.9, 0.8]);
      } else if (k === 'T') { gen = generator(Mats, g.fuses?.length || 0); gen.g.position.set(X, 0, Z); world.add(gen.g); lamps.push([x + 0.5, y + 0.5, 1.8, 0.7, 0.5, 0.15]); }
      else if (k === 'H') { const l = locker(Mats), d = DIR.findIndex(([a, b], i) => i !== 0 && '#x'.includes(at(x + a, y + b))), [a, b] = d > 0 ? DIR[d] : brick(x, y + 1) ? DIR[0] : DIR[1]; l.g.position.set(X, 0, Z); l.g.rotation.y = Math.atan2(-a, -b); world.add(l.g); lockers.push({ ...l, x: x + 0.5, y: y + 0.5 }); }
      else if (k === 'C') { const pad = add2(0x94a3b8, 0.4), p = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 36).rotateX(-Math.PI / 2), pad), cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.4, 6, 1).translate(0.31, 0, 0), lit(new THREE.MeshStandardMaterial({ color: 0x94a3b8, side: THREE.DoubleSide, roughness: 0.9 }))); p.position.set(X, 0.03, Z); cloth.position.set(X - 0.55, 1.35, Z - 0.55); deco.bar(0xe2e8f0, [X - 0.55, 0, Z - 0.55], [X - 0.55, 1.6, Z - 0.55], 0.035).ball(0xf0c840, X - 0.55, 1.62, Z - 0.55, 0.06); world.add(p, cloth); flags.push({ cloth, pad }); }
    }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); wg.computeVertexNormals();
    const wm = new THREE.Mesh(wg, lit(new THREE.MeshStandardMaterial({ map: bricks, bumpMap: bricks, bumpScale: 1.2, color: base.clone().lerp(new THREE.Color(0xffffff), 0.18), roughness: 0.9 }))); wm.receiveShadow = true; world.add(wm, cap.mesh(VC), deco.mesh(VC));
    if (glass.length) { const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial(), glass.length), o = new THREE.Object3D(), t = new THREE.Color(); glass.forEach((v, i) => { o.position.set(v[0], v[1], v[2]); o.scale.set(v[3], v[4], 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, t.set(v[5])); }); m.frustumCulled = false; world.add(m); }
    // poças de gosma
    if (mud.length) { const pool = new THREE.SphereGeometry(1, 28, 10), pp = pool.attributes.position; for (let i = 0; i < pp.count; i++) { const a = pp.getX(i), b = pp.getZ(i), m = Math.hypot(a, b), q = m < 1e-6 ? 0 : Math.pow((a / m) ** 4 + (b / m) ** 4, -0.25) * (0.95 + Math.sin(Math.atan2(b, a) * 5) * 0.035); pp.setXYZ(i, a * q, pp.getY(i) * 0.09, b * q); } pool.computeVertexNormals();
      world.add(many(pool, MUD, mud.map(([x, y]) => ({ x: (x + 0.5) * U, y: 0.01, z: (y + 0.5) * U, a: (hash(x, y) % 4) * Math.PI / 2, k: 1 })), false)); bubbles = many(new THREE.SphereGeometry(0.1, 10, 8), SLIME, mud.map(([x, y]) => ({ x: x * U, z: y * U })), false); world.add(bubbles); }
    // lâmpadas penduradas
    const shade = kit(); for (const l of M.lamps) { const x = l.x * U, z = l.y * U; shade.add(new THREE.ConeGeometry(0.34, 0.24, 18, 1, true).translate(x, 2.5, z), 0x2f6a58).bar(0x2a2e34, [x, 2.6, z], [x, 4.2, z], 0.02); const b = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), glow(0xfff2c0)); b.position.set(x, 2.42, z); const pool = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 5.4).rotateX(-Math.PI / 2), Object.assign(add2(0xffd890, 0.16), { map: halo })); pool.position.set(x, 0.04, z); world.add(b, pool); lamps.push([l.x, l.y, LAMP, 1, 0.86, 0.6]); }
    if (M.lamps.length) { const m = shade.mesh(VC); m.castShadow = false; world.add(m); }
    if (hot) for (const v of vents) if (v[2] < 99) lamps.push([v[0], v[1], 2, ...hot.map((n) => n * 0.55)]);
    // mapa de luz das lâmpadas: não atravessa parede
    const lw = w * PX, lh = h * PX, acc = new Float32Array(lw * lh * 3); for (const [lx, ly, r, cr, cg, cb] of lamps) for (let j = Math.max(0, Math.floor((ly - r) * PX)); j < Math.min(lh, (ly + r) * PX); j++) for (let i = Math.max(0, Math.floor((lx - r) * PX)); i < Math.min(lw, (lx + r) * PX); i++) { const x = (i + 0.5) / PX, y = (j + 0.5) / PX, d = Math.hypot(x - lx, y - ly); if (d > r) continue; const back = Math.max(0, d - 0.3) / (d || 1), k = Math.pow(1 - d / r, 1.3) * (r < 2.1 || canSee(M, lx, ly, lx + (x - lx) * back, ly + (y - ly) * back) ? 1 : 0.12), o = (j * lw + i) * 3; acc[o] += cr * k; acc[o + 1] += cg * k; acc[o + 2] += cb * k; }
    const data = new Uint8Array(lw * lh * 4); for (let i = 0; i < lw * lh; i++) { for (let j = 0; j < 3; j++) data[i * 4 + j] = Math.min(255, acc[i * 3 + j] * 200); data[i * 4 + 3] = 255; } L.lampT.value.dispose(); const lt = new THREE.DataTexture(data, lw, lh); lt.magFilter = lt.minFilter = THREE.LinearFilter; lt.needsUpdate = true; L.lampT.value = lt;
    // coisas para pegar
    const put = (/** @type {string} */ n, /** @type {{ x: number, y: number }} */ p, /** @type {() => boolean} */ on, /** @type {number} */ color, tint = 0xffffff) => { const o = new THREE.Group(), m = new THREE.Mesh(THING[n](), tint === 0xffffff ? SHINY : lit(new THREE.MeshStandardMaterial({ vertexColors: true, color: tint, roughness: 0.4, emissive: tint, emissiveIntensity: 0.3 }))); m.castShadow = true; m.scale.setScalar(1.25); const r = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2), Object.assign(add2(color, 0.55), { map: halo })); r.position.y = 0.05; o.add(m, r); o.position.set(p.x * U, 0, p.y * U); world.add(o); things.push({ m: o, x: p.x, y: p.y, on, tilt: n === 'toy' }); };
    const G = () => key;
    M.notes.forEach((/** @type {any} */ p, /** @type {number} */ i) => put('note', p, () => !G().notes[i], 0xffd850)); M.items.forEach((/** @type {any} */ p, /** @type {number} */ i) => put(g.riddle.items ? g.riddle.items[p.kind].icon : '⚙️', p, () => !G().items[i], 0xffd850));
    M.keys.forEach((/** @type {any} */ p, /** @type {number} */ i) => put('key', p, () => !G().keysTaken[i], p.door === 'Q' ? 0x4a90ff : 0xff5a4a, p.door === 'Q' ? 0x4a90ff : 0xff5a4a)); for (const f of g.fuses || []) put('fuse', f, () => !f.taken, 0xffc020); for (const f of g.toys || []) put('toy', f, () => !f.taken, 0xf472b6);
    for (const m of g.monsters) { const k = m.kind === 'robo' ? robot(Mats) : slime(Mats), cone = m.kind === 'robo' ? new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })) : null; if (cone) { cone.geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(66 * 3), 3)); cone.geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(66 * 3), 3)); cone.frustumCulled = false; cone.renderOrder = 2; world.add(cone); } world.add(k.root); beasts.push({ kind: m.kind, k, cone, x: m.x * U, z: m.y * U, v: 0 }); }
    lastCaught = g.caught || 0;
  }
  /** Paredes e portas fechadas seguram a luz. @param {string[][]} T */
  function shadeMap(T) { const now = T.map((r) => r.join('')).join(''); if (now === walls) return; walls = now; const d = new Uint8Array(wide * deep * 4); for (let i = 0; i < wide * deep; i++) d[i * 4] = '#DQPET'.includes(now[i]) ? 255 : now[i] === 'x' ? 110 : 0; L.wallT.value.dispose(); const t = new THREE.DataTexture(d, wide, deep); t.needsUpdate = true; L.wallT.value = t; }
  const person = (/** @type {string} */ id, /** @type {any} */ h) => { let p = people.get(id); if (!p) { const hunter = !!h.cap, k = kid({ shirt: h.shirt || '#f97316', shorts: 0x23408a, skin: 0xe6b488, hair: 0x4a2c17, cap: h.cap || null, pack: hunter ? null : 0x2f8a5a, tall: 1.06 }); k.root.traverse((o) => { if (o instanceof THREE.Mesh) o.material = VC; }); const t = torch.clone(); t.position.set(0.3, 0.78, 0.26); k.root.add(t); k.root.scale.multiplyScalar(1.22); p = { k, yaw: 0 }; people.set(id, p); scene.add(k.root); } return p; };
  const eye = new THREE.Vector3(), aim = new THREE.Vector3(), E = new THREE.Vector3(), A = new THREE.Vector3(), tan = new THREE.Color(), dummy = new THREE.Object3D(); let helpAt = -9, helpTo = /** @type {{ x: number, y: number } | null} */ (null), puffT = 0;

  /** Desenha uma pessoa. @param {string} id @param {any} h @param {number} dt @param {boolean} won */
  function show(id, h, dt, won) {
    const p = person(id, h), r = p.k.root, blink = h.grace > 0 && Math.floor(clock * 9) % 2 === 1; r.visible = !h.hidden && !blink; r.position.set(h.x * U, 0, h.y * U);
    const face = won ? 0 : Math.PI / 2 - h.a; p.yaw += arc(face - p.yaw) * near(dt, 16); r.rotation.y = p.yaw; p.k.pose(dt, won ? { cheer: true } : { v: h.moving ? (h.running ? 5.4 : 3) : 0 }); return p;
  }

  return {
    S, setQuality: S.setQuality, info: () => S.renderer.info.render, reset() { fresh = true; },
    /** @param {number} w @param {number} h */
    resize(w, h) { W = w; H = h; camera.fov = w < h ? 46 : 36; S.resize(w, h); fresh = true; },
    /**
     * @param {CanvasRenderingContext2D} c textos e mapinha por cima @param {any} g
     * @param {{ dt: number, key: any, idle?: boolean }} o key: muda quando a partida é outra
     */
    render(c, g, o) {
      const dt = o.dt; clock += dt; if (key !== o.key) { key = o.key; build(g); fresh = true; }
      const T = g.W.tiles, h = g.hero, hx = h.x * U, hz = h.y * U; shadeMap(T);
      const lp = g.power && g.fuses?.length, am = g.levelIndex === 0 ? 0.3 : lp ? 0.4 : 0.17; L.amb.value += ((o.idle ? 0.42 : am) - L.amb.value) * near(dt, 2); L.hero.value.set(h.x, h.y); L.torch.value += ((h.hidden ? 0.55 : 1) - L.torch.value) * near(dt, 6);
      const p0 = show(h.cap ? 'hunter' : 'hero', h, dt, !!g.won); L.face.value.set(Math.sin(p0.yaw), Math.cos(p0.yaw));
      if (h.moving && T[Math.floor(h.y)]?.[Math.floor(h.x)] === '~' && Math.random() < dt * 14) S.dust.emit(hx, 0.1, hz, [(Math.random() - 0.5) * 2, 1.6, (Math.random() - 0.5) * 2], tan.set(0x7ab82a), 0.25, 0.4); else if (h.running && Math.random() < dt * 9) S.dust.emit(hx, 0.06, hz, [0, 0.6, 0], tan.set(0x8a8478), 0.4, 0.4);
      for (const q of g.others || []) { const id = q.cap ? 'hunter' : 'hero'; if (q.visible) show(id, q, dt, false); else { const p = people.get(id); if (p) p.k.root.visible = false; } }
      // monstros
      const mark = /** @type {{ x: number, z: number, s: string }[]} */ ([]);
      g.monsters.forEach((/** @type {import('./sim.js').Monster} */ m, /** @type {number} */ i) => {
        const b = beasts[i], x = m.x * U, z = m.y * U, sleep = !!(m.sleep && m.sleep > 0), angry = m.state === 'chase', far = Math.hypot(x - b.x, z - b.z) > 3, v = dt > 0 && !far ? Math.hypot(x - b.x, z - b.z) / dt : 0; b.v += (Math.min(7, v) - b.v) * near(dt, 10); b.x = x; b.z = z;
        const r = b.k.root; r.position.set(x, 0, z); const face = Math.PI / 2 - (b.kind === 'gosma' && !sleep && Math.hypot(h.x - m.x, h.y - m.y) < 5 && !h.hidden ? Math.atan2(h.y - m.y, h.x - m.x) : m.a); r.rotation.y += arc(face - r.rotation.y) * near(dt, 9); b.k.pose(dt, b.v, angry, sleep);
        if (b.kind === 'gosma' && b.v > 0.4 && Math.random() < dt * 5) S.dust.emit(x, 0.05, z, [0, 0.3, 0], tan.set(0x5a9a18), 0.45, 0.8);
        if (sleep) mark.push({ x, z, s: '💤' }); else if (angry) mark.push({ x, z, s: '!' });
        if (b.cone) { // o que o robô está vendo, parando nas paredes
          b.cone.visible = !angry && !sleep; if (b.cone.visible) { const k = KINDS.robo, half = Math.acos(k.cone), p = b.cone.geometry.attributes.position, cc = b.cone.geometry.attributes.color, N = 22, a0 = Math.PI / 2 - r.rotation.y; let n = 0, px = 0, pz = 0; for (let j = 0; j <= N; j++) { const a = a0 - half + (2 * half * j) / N; let d = 0.4; while (d < k.sight && !'#xDQTEP'.includes(T[Math.floor(m.y + Math.sin(a) * d)]?.[Math.floor(m.x + Math.cos(a) * d)] ?? '#')) d += 0.2; const qx = x + Math.cos(a) * d * U, qz = z + Math.sin(a) * d * U, e = 0.03 * (1 - d / k.sight); if (j) { p.setXYZ(n, x, 0.05, z); cc.setXYZ(n++, 0.42, 0.36, 0.1); p.setXYZ(n, px, 0.05, pz); cc.setXYZ(n++, 0.05 + e, 0.045 + e, 0.01); p.setXYZ(n, qx, 0.05, qz); cc.setXYZ(n++, 0.05 + e, 0.045 + e, 0.01); } px = qx; pz = qz; } p.needsUpdate = cc.needsUpdate = true; } }
      });
      if ((g.caught || 0) > lastCaught) { lastCaught = g.caught; shake = 0.5; for (let i = 0; i < 26; i++) S.dust.emit(hx, 0.8, hz, [(Math.random() - 0.5) * 7, Math.random() * 4, (Math.random() - 0.5) * 7], tan.set(i % 2 ? 0xffe070 : 0xffffff), 0.35, 0.7); }
      // coisas, portas, armários, gerador
      for (const q of things) { const on = q.on(); if (q.m.visible && !on) for (let i = 0; i < 20; i++) S.dust.emit(q.x * U, 0.8, q.y * U, [(Math.random() - 0.5) * 4, 1 + Math.random() * 3, (Math.random() - 0.5) * 4], tan.set(i % 2 ? 0xffe060 : 0xffffff), 0.22, 0.7); q.m.visible = on; if (on) { const m = q.m.children[0]; m.position.y = (q.tilt ? 0.32 : 0.62) + Math.sin(clock * 3 + q.x) * 0.07; m.rotation.set(-0.35, Math.sin(clock * 1.6 + q.y) * 0.7, 0); } }
      for (const d of doors) { const shut = T[d.y][d.x] === d.k; d.open += ((shut ? 0 : 1) - d.open) * near(dt, 5); d.m.position.y = -1.39 * d.open; d.m.visible = d.open < 0.98 || T[d.y][d.x] === 'p'; if (d.k === 'E') d.lamp.color.setHSL(0.47, 1, 0.5 + Math.sin(clock * 3) * 0.12); }
      for (const l of lockers) { const inside = h.hidden && Math.hypot(l.x - h.x, l.y - h.y) < 0.5; l.door.rotation.y += ((inside ? 0 : -1.25) - l.door.rotation.y) * near(dt, 10); l.eyes.visible = inside; }
      if (gen) { const n = (g.fuses || []).filter((/** @type {any} */ f) => f.taken).length; gen.fan.rotation.z += dt * (g.power ? 9 : 0); gen.light.color.set(g.power ? 0x50ff90 : Math.sin(clock * 5) > 0 ? 0xff5040 : 0x501410); gen.slots.forEach((s, i) => s.color.set(g.power || i < n ? 0xffd040 : 0x20242a)); if (g.power && Math.random() < dt * 3) S.dust.emit(gen.g.position.x, 1.4, gen.g.position.z, [(Math.random() - 0.5) * 3, 2, (Math.random() - 0.5) * 3], tan.set(0xa0f0ff), 0.14, 0.4); }
      flags.forEach((f, i) => { const on = g.checkpointsOn[i], p = f.cloth.geometry.attributes.position; /** @type {THREE.MeshStandardMaterial} */ (f.cloth.material).color.set(on ? 0x22c55e : 0x94a3b8); f.pad.color.set(on ? 0x4ade80 : 0x94a3b8); f.pad.opacity = on ? 0.55 + Math.sin(clock * 3) * 0.2 : 0.35; for (let j = 0; j < p.count; j++) p.setZ(j, Math.sin(p.getX(j) * 8 - clock * 7) * 0.12 * p.getX(j)); p.needsUpdate = true; });
      for (const q of gears) q.m.rotation.z += q.v * dt;
      if (bubbles) { mud.forEach(([x, y], i) => { const t = (clock * 0.5 + hash(x, y) / 50) % 1, s = t < 0.85 ? 0.4 + t : 0; dummy.position.set((x + 0.2 + (hash(y, x) % 60) / 100) * U, 0.05 + t * 0.09, (y + 0.2 + (hash(x + 3, y) % 60) / 100) * U); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(s); dummy.updateMatrix(); bubbles?.setMatrixAt(i, dummy.matrix); }); bubbles.instanceMatrix.needsUpdate = true; }
      puffT += dt; if (puffT > 0.16 && vents.length) { puffT = 0; const v = vents[Math.floor(Math.random() * vents.length)]; if (Math.hypot(v[0] - h.x, v[1] - h.y) < 7) S.dust.emit(v[0] * U, v[2] === 99 ? 0.7 : 0.1, v[1] * U + 0.1, [0, 1.6, v[2] === 99 ? 1 : 0], tan.set(0x59626e), 0.9, 1.4); }
      rat.visible = !!g.lure; rings.forEach((r, i) => { r.visible = !!g.lure; if (g.lure) { const k = (clock * 1.2 + i / 2) % 1; r.position.set(g.lure.x * U, 0.06, g.lure.y * U); r.scale.setScalar(0.4 + k * 2.2); r.material.opacity = 0.8 * (1 - k); } }); if (g.lure) { const a = clock * 8; rat.position.set(g.lure.x * U + Math.cos(a) * 0.3, 0, g.lure.y * U + Math.sin(a) * 0.3); rat.rotation.y = -a; }
      // câmera: sempre do mesmo lado, para o joystick andar como na tela
      const tall = W < H, D = tall ? 31 : 23, pitch = o.idle ? 0.86 : 1.1, half = Math.tan((camera.fov * Math.PI) / 360) * D * camera.aspect, lim = Math.max(0, half - 1.2), mw = wide * U; A.set(mw < lim * 2 ? mw / 2 : Math.max(lim, Math.min(mw - lim, hx)), 0.5, hz + (tall ? 2.4 : 0.7)); if (o.idle) A.x += Math.sin(clock * 0.2) * 2;
      if (g.won) A.set(hx, 0.8, hz + 0.4); const dd = g.won ? D * 0.55 : D; E.set(A.x, A.y + Math.sin(pitch) * dd, A.z + Math.cos(pitch) * dd); if (Math.hypot(A.x - aim.x, A.z - aim.z) > 14) fresh = true;
      const f = fresh ? 1 : near(dt, 7); eye.lerp(E, f); aim.lerp(A, f); fresh = false; shake = Math.max(0, shake - dt); camera.position.copy(eye); camera.position.x += Math.sin(clock * 50) * shake * 0.3; camera.lookAt(aim.x + (camera.position.x - eye.x), aim.y, aim.z); camera.updateMatrixWorld(); S.draw(dt, aim, tall ? 18 : 20);
      // por cima: mapinha, seta de ajuda, avisos
      c.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0); c.clearRect(0, 0, cam.w, cam.h); if (o.idle) return;
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
      for (const m of mark) { const p = S.toScreen(m.x, 2.1, m.z); c.font = m.s === '!' ? "800 34px 'Baloo 2', system-ui" : '24px system-ui'; if (m.s === '!') { c.lineWidth = 6; c.strokeStyle = '#1a0a08'; c.strokeText('!', p.x, p.y + Math.sin(clock * 12) * 3); c.fillStyle = '#ff5040'; } c.fillText(m.s, p.x, p.y + Math.sin(clock * (m.s === '!' ? 12 : 2)) * 3); }
      if (g.seen) {
        if (g.t - g.lastProgress > 40 && !g.won) { if (!helpTo || Math.abs(clock - helpAt) > 1) { helpAt = clock; helpTo = objective(g); } const a = Math.atan2(helpTo.y - h.y, helpTo.x - h.x), p = S.toScreen(hx + Math.cos(a) * 1.7, 0.1, hz + Math.sin(a) * 1.7), q = S.toScreen(hx, 0.1, hz); c.save(); c.translate(p.x, p.y); c.rotate(Math.atan2(p.y - q.y, p.x - q.x)); c.fillStyle = '#facc15'; c.strokeStyle = '#3a2a04'; c.lineWidth = 3; const s = 1 + Math.sin(clock * 6) * 0.1; c.beginPath(); c.moveTo(17 * s, 0); c.lineTo(-9 * s, -13 * s); c.lineTo(-9 * s, 13 * s); c.closePath(); c.stroke(); c.fill(); c.restore(); }
        minimap(c, g, clock);
      }
      for (const q of g.others || []) if (q.noise && !q.visible) { const p = S.toScreen(q.x * U, 0.1, q.y * U), x = Math.max(24, Math.min(W - 24, p.x)), y = Math.max(90, Math.min(H - 24, p.y)); c.strokeStyle = `rgba(250,204,21,${Math.min(1, q.noise * 1.6)})`; c.lineWidth = 3; for (const k of [0.4, 0.75]) { c.beginPath(); c.arc(x, y, 44 * k * (1.6 - q.noise), 0, 7); c.stroke(); } c.font = '22px system-ui'; c.fillStyle = '#fff'; c.fillText('👣', x, y); }
    },
  };
}
