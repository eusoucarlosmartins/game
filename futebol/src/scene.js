// scene.js — a partida em 3D: estádio com torcida, monstrinhos, bola que rola e a
// câmera atrás do seu time. As regras ficam em sim.js. O campo do jogo (100 × 60)
// vira 30 × 18 metros: x do jogo = x da cena, y do jogo = z da cena.
import * as THREE from 'three';
import { FIELD, CORNER, FOOT } from './sim.js';
import { TEAM } from './render.js';
import { monster } from './monster.js';
import { CREATURE_BY_ID } from './creatures.js';
import { stage, look, many, land, decal, drawn, smooth, wipe } from '../../comum/cena.js';
import { MODEL, TINT, model } from '../../comum/enfeites.js';
import { kit, paint } from '../../tempestade/src/models.js';
import { surface } from '../../freada/src/effects.js';

const U = 0.3, HX = (FIELD.w * U) / 2, HZ = (FIELD.h * U) / 2, G = ((FIELD.goalBottom - FIELD.goalTop) * U) / 2, GD = FIELD.goalDepth * U, R = 1.5 * U, TALL = 2.5;
const X = (/** @type {number} */ x) => x * U - HX, Z = (/** @type {number} */ y) => y * U - HZ;
const DAY = look({ top: 0x3f86c8, mid: 0xcfe0dc, low: 0xffe2b0, hill: 0x7c9c74, fog: 0xc4d2b8, far: 0.0026, sunK: 3.4 });
const DULL = paint(0.92, 0), M = paint(0.45, 0.2);
const rnd = (/** @type {number} */ n) => Math.abs(Math.sin(n * 127.1 + 3.7) * 43758.5) % 1, any = (/** @type {string} */ s) => /** @type {any} */ (s);

/** O gramado com faixas e as linhas. @param {CanvasRenderingContext2D} c */
function pitch(c) {
  c.fillStyle = '#3f8f3a'; c.fillRect(-60, -40, 120, 80); c.scale(U, U); c.translate(-FIELD.w / 2, -FIELD.h / 2);
  const W = FIELD.w, H = FIELD.h;
  for (let i = -2; i < 12; i++) { c.fillStyle = i % 2 ? '#3d9139' : '#54aa45'; c.fillRect((i * W) / 10, -20, W / 10 + 0.05, H + 40); }
  for (let i = 0; i < 9000; i++) { c.fillStyle = i % 2 ? 'rgba(20,60,10,0.13)' : 'rgba(200,240,120,0.1)'; c.fillRect(rnd(i) * 124 - 12, rnd(i + 0.5) * 84 - 12, 0.25, 0.9); }
  for (const x of [4, W - 4]) { const g = c.createRadialGradient(x, H / 2, 0, x, H / 2, 8); g.addColorStop(0, 'rgba(150,120,60,0.4)'); g.addColorStop(1, 'rgba(150,120,60,0)'); c.fillStyle = g; c.fillRect(x - 8, H / 2 - 8, 16, 16); } // gasto na frente do gol
  c.strokeStyle = c.fillStyle = 'rgba(255,255,255,0.93)'; c.lineWidth = 0.45; const dot = (/** @type {number} */ x) => { c.beginPath(); c.arc(x, H / 2, 0.7, 0, 7); c.fill(); };
  c.beginPath(); c.roundRect(0.3, 0.3, W - 0.6, H - 0.6, CORNER - 0.3); c.moveTo(W / 2, 0); c.lineTo(W / 2, H); c.moveTo(W / 2 + 8, H / 2); c.arc(W / 2, H / 2, 8, 0, 7); c.stroke(); dot(W / 2);
  for (const s of [0, 1]) { const at = (/** @type {number} */ d) => (s ? W - d : 0); c.strokeRect(at(14), H / 2 - 15, 14, 30); c.strokeRect(at(5), H / 2 - 9, 5, 18); dot(s ? W - 10 : 10); c.beginPath(); c.arc(s ? W - 10 : 10, H / 2, 8, s ? Math.PI - 1.04 : -1.04, s ? Math.PI + 1.04 : 1.04); c.stroke(); }
}
/** Mureta com anúncios em volta do campo: é nela que a bola bate. */
function boards() {
  const t = drawn(2048, (c) => { const list = [['MONSTRINHOS FC', '#1d4ed8', '#fff'], ['⚡ FAÍSCA', '#facc15', '#3a2a00'], ['BOLA NA REDE', '#dc2626', '#fff'], ['💧 GOTINHA', '#0ea5e9', '#fff'], ['SUCO DE GOL', '#f8fafc', '#7c2d12'], ['🔥 BRASINHA', '#ea580c', '#fff'], ['VAI, TIME!', '#7c3aed', '#fff'], ['🌱 BROTINHO', '#16a34a', '#fff']]; c.scale(1, 8); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = "800 27px 'Baloo 2', system-ui"; list.forEach(([s, bg, fg], i) => { for (let j = 0; j < 4; j++) { const [q, b, f] = j % 2 ? list[(i + 4) % 8] : [s, bg, fg]; void q; c.fillStyle = b; c.fillRect(i * 256, j * 64, 256, 64); c.fillStyle = f; c.save(); c.translate(i * 256 + 128, j * 64 + 34); c.scale(1, 1); c.fillText(q, 0, 0, 230); c.restore(); } }); });
  t.wrapS = THREE.RepeatWrapping; t.repeat.set(1, 0.25);
  const r = CORNER * U, h = 0.62, P = /** @type {number[][]} */ ([[HX, G + 0.12]]); for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI / 2; P.push([HX - r + Math.cos(a) * r, HZ - r + Math.sin(a) * r]); } for (let i = 0; i <= 10; i++) { const a = Math.PI / 2 + (i / 10) * Math.PI / 2; P.push([-HX + r + Math.cos(a) * r, HZ - r + Math.sin(a) * r]); } P.push([-HX, G + 0.12]);
  const g = new THREE.Group(), pos = [], uv = [], cap = kit();
  for (const s of [1, -1]) { let d = 0; for (let i = 0; i < P.length - 1; i++) { const [ax, az] = P[i].map((v) => v * s), [bx, bz] = P[i + 1].map((v) => v * s), n = Math.hypot(bx - ax, bz - az), a = d / 24, b = (d + n) / 24; d += n; pos.push(ax, 0, az, bx, 0, bz, bx, h, bz, ax, 0, az, bx, h, bz, ax, h, az); uv.push(a, 0, b, 0, b, 1, a, 0, b, 1, a, 1); const ox = (bz - az) / n * 0.09, oz = -(bx - ax) / n * 0.09; cap.bar(0xe8ecf0, [ax + ox, h, az + oz], [bx + ox, h, bz + oz], 0.09, 0.09, 6).box(0x39424e, (ax + bx) / 2 + ox, h / 2, (az + bz) / 2 + oz, 0.12, h, n + 0.06, [0, Math.atan2(bx - ax, bz - az), 0]); } }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.computeVertexNormals();
  const face = new THREE.Mesh(q, new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); face.receiveShadow = true; g.add(face, cap.mesh(M)); return g;
}

/** @param {HTMLCanvasElement} canvas @param {number} quality */
export function createScene(canvas, quality) {
  const S = stage(canvas, { sun: [-0.5, 0.75, 0.42], quality, glow: 0xffe0b0 }), { scene, camera } = S; S.setLook(DAY);
  let W = 1, H = 1, clock = 0; const joy = { value: 0 }, wind = { value: 0 };
  // chão até o horizonte
  const far = (/** @type {number} */ x, /** @type {number} */ z) => Math.hypot(Math.max(0, Math.abs(x) - 26), Math.max(0, Math.abs(z) - 20)), hill = (/** @type {number} */ x, /** @type {number} */ z) => (Math.sin(x / 27 + z / 45) + Math.sin(z / 24 - x / 38) + 1.8) * 4 * smooth((far(x, z) - 22) / 70);
  const g1 = new THREE.Color(0x4c7f2e), g2 = new THREE.Color(0x86a84c), con = new THREE.Color(0xa8a498);
  scene.add(land(S, { x0: -44, x1: 44, z0: -36, z1: 36, step: 1.6, H: hill, mat: surface({ colors: [0xc4c4bc, 0xffffff], n: 256, size: 5, cells: 9, bump: 2, rough: [0.88, 1], seed: 5, grain: 0.7 }), paint(x, z, y, c) { c.copy(g1).lerp(g2, 0.5 + 0.4 * Math.sin(x / 5 + Math.sin(z / 7) * 2) * Math.cos(z / 6)); c.lerp(con, smooth((9 - far(x, z)) / 2)); } }));
  const turf = decal(HX * 2 + 6.4, HZ * 2 + 3.4, 40, pitch, 0.02); scene.add(turf, boards());
  // gols
  const mesh = drawn(128, (c) => { c.clearRect(0, 0, 128, 128); c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = 9; c.strokeRect(0, 0, 128, 128); }); mesh.wrapS = mesh.wrapT = THREE.RepeatWrapping;
  const nets = [-1, 1].map((s) => {
    const post = kit(), w = any(TEAM[s < 0 ? 0 : 1].main), b = GD * 0.95, up = TALL * 0.8;
    for (const z of [-G, G]) post.bar(0xffffff, [0, 0, z], [0, TALL, z], 0.1, 0.1, 14).bar(w, [0, 0, z], [0, 0.5, z], 0.108, 0.108, 14).bar(0xd8dce0, [0, TALL, z], [b * 0.6, TALL * 0.97, z], 0.045).bar(0xd8dce0, [b * 0.6, TALL * 0.97, z], [b, 0, z], 0.045).bar(0xd8dce0, [0, 0.03, z], [b, 0.03, z], 0.045);
    post.bar(0xffffff, [0, TALL, -G - 0.1], [0, TALL, G + 0.1], 0.1, 0.1, 14).bar(0xd8dce0, [b, 0.03, -G], [b, 0.03, G], 0.045); void up;
    const g = new THREE.Group(), pos = /** @type {number[]} */ ([]), uv = /** @type {number[]} */ ([]), quad = (/** @type {number[][]} */ q, /** @type {number[][]} */ t) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...q[i]); uv.push(t[i][0] / 0.3, t[i][1] / 0.3); } };
    const m = b * 0.6, y = TALL * 0.97; quad([[0, TALL, -G], [0, TALL, G], [m, y, G], [m, y, -G]], [[0, 0], [2 * G, 0], [2 * G, m], [0, m]]); quad([[m, y, -G], [m, y, G], [b, 0, G], [b, 0, -G]], [[0, 0], [2 * G, 0], [2 * G, y], [0, y]]); for (const z of [-G, G]) quad([[0, 0, z], [b, 0, z], [m, y, z], [0, TALL, z]], [[0, 0], [b, 0], [m, y], [0, TALL]]);
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.computeVertexNormals();
    const net = new THREE.Mesh(q, new THREE.MeshStandardMaterial({ map: mesh, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.9, opacity: 0.8 })); net.renderOrder = 3; g.add(post.mesh(M), net); g.position.x = s * HX; g.scale.x = s; scene.add(g); return net;
  });
  // arquibancada e torcida
  const st = kit(), ROWS = 8, bodies = [], heads = [], seats = [], SK = [0xf0c49c, 0xd9a074, 0x8a5636, 0xb47a50, 0x5c3a24], HUE = ['#fde047', '#f8fafc', '#fb923c', '#4ade80', '#e879f9'];
  for (let i = 0; i < ROWS; i++) {
    const x = HX + 3.4 + i * 0.95, z = HZ + 2.3 + i * 0.95, y = 0.75 + i * 0.52, c = i % 2 ? 0xb4b0a6 : 0xc6c2b8;
    for (const s of [-1, 1]) st.box(c, 0, y / 2, s * (z + 0.475), 2 * x + 1.9, y, 0.95).box(c, s * (x + 0.475), y / 2, 0, 0.95, y, 2 * z);
    const fan = (/** @type {number} */ px, /** @type {number} */ pz, /** @type {number} */ a, /** @type {number} */ n) => { const v = rnd(n), side = px < 0 ? 0 : 1; seats.push({ x: px, y, z: pz, a, c: side ? 0xa83a3a : 0x34569c }); if (v < 0.1) return; const k = 0.9 + rnd(n + 7) * 0.25; bodies.push({ x: px, y, z: pz, a, k, c: v < 0.72 ? (v < 0.5 ? TEAM[side].main : TEAM[side].light) : HUE[Math.floor(rnd(n + 3) * 5)] }); heads.push({ x: px, y, z: pz, a, k, c: SK[Math.floor(rnd(n + 9) * 5)] }); };
    const nx = Math.floor((2 * x) / 0.78), nz = Math.floor((2 * z - 0.8) / 0.78);
    for (let j = 0; j <= nx; j++) { const px = (j - nx / 2) * 0.78; if (Math.abs(Math.abs(px) - 7) < 0.6) continue; fan(px, z + 0.42, Math.PI, i * 971 + j * 3 + 1); fan(px, -z - 0.42, 0, i * 971 + j * 3 + 400); }
    for (let j = 0; j <= nz; j++) { const pz = (j - nz / 2) * 0.78; fan(x + 0.42, pz, -Math.PI / 2, i * 971 + j * 3 + 700); fan(-x - 0.42, pz, Math.PI / 2, i * 971 + j * 3 + 850); }
  }
  const ox = HX + 3.4 + ROWS * 0.95, oz = HZ + 2.3 + ROWS * 0.95, oy = 0.75 + ROWS * 0.52;
  for (const s of [-1, 1]) { st.box(0x5c6878, 0, oy / 2 + 0.3, s * (oz + 0.15), 2 * ox + 0.6, oy + 0.6, 0.3).box(0x5c6878, s * (ox + 0.15), oy / 2 + 0.3, 0, 0.3, oy + 0.6, 2 * oz); st.box(0x39424e, 0, 0.55, s * (HZ + 2.2), 2 * HX + 6.8, 1.1, 0.12).box(0x39424e, s * (HX + 3.3), 0.55, 0, 0.12, 1.1, 2 * HZ + 4.6);
    for (const q of [-1, 1]) { const x = s * (ox + 1.6), z = q * (oz + 1.6); st.bar(0x8a929c, [x, 0, z], [x, 13, z], 0.3, 0.18, 10); const a = Math.atan2(-x, -z); for (let r = 0; r < 3; r++) st.box(0x4a525c, x + Math.sin(a) * 0.1, 12.6 + r * 0.8, z + Math.cos(a) * 0.1, 3.4, 0.66, 0.24, [0, a, 0]).box(0xfffbe0, x + Math.sin(a) * 0.26, 12.6 + r * 0.8, z + Math.cos(a) * 0.26, 3.1, 0.46, 0.06, [0, a, 0]); } }
  scene.add(st.mesh(DULL));
  scene.add(many(kit().box(0xffffff, 0, 0.16, -0.06, 0.56, 0.1, 0.4).box(0xffffff, 0, 0.4, -0.27, 0.56, 0.46, 0.07).geometry(), DULL, seats, false));
  const alive = new THREE.MeshLambertMaterial({ vertexColors: true }); // cada torcedor pula no seu tempo; no gol, todo mundo
  alive.onBeforeCompile = (s) => { s.uniforms.joy = joy; s.uniforms.wind = wind; s.vertexShader = 'uniform float joy, wind;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph = fract(sin(dot(instanceMatrix[3].xz, vec2(12.99, 78.23))) * 437.5) * 6.28; transformed.y += abs(sin(wind * (2.2 + joy * 5.) + ph)) * (.05 + joy * .42); transformed.x += sin(wind * 1.6 + ph) * .05;'); };
  scene.add(many(kit().add(new THREE.CylinderGeometry(0.17, 0.25, 0.62, 7).translate(0, 0.5, 0), 0xffffff).add(new THREE.CylinderGeometry(0.06, 0.07, 0.42, 5).rotateZ(0.7).translate(-0.31, 0.78, 0), 0xffffff).add(new THREE.CylinderGeometry(0.06, 0.07, 0.42, 5).rotateZ(-0.7).translate(0.31, 0.78, 0), 0xffffff).geometry(), alive, bodies, false));
  scene.add(many(kit().add(new THREE.SphereGeometry(0.19, 8, 6).translate(0, 1.02, 0), 0xffffff).add(new THREE.SphereGeometry(0.2, 8, 4, 0, 6.3, 0, 1.4).rotateX(-0.35).translate(0, 1.05, -0.02), 0x4a3020).geometry(), alive, heads, false));
  /** @type {THREE.Mesh[]} */ const flags = []; const poles = kit();
  for (let i = 0; i < 14; i++) { const s = i % 2 ? 1 : -1, j = (i >> 1) - 3, x = j * 6.6, z = s * (oz + 0.15), side = x < 0 ? 0 : x > 0 ? 1 : i % 4 ? 0 : 1; poles.bar(0xd8dce0, [x, oy, z], [x, oy + 3.6, z], 0.06, 0.04); const f = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.1, 8, 1).translate(0.98, 0, 0), new THREE.MeshStandardMaterial({ color: j === 0 ? 0xfacc15 : TEAM[side].main, side: THREE.DoubleSide, roughness: 0.9 })); f.position.set(x, oy + 2.95, z); flags.push(f); scene.add(f); }
  scene.add(poles.mesh(M));
  // árvores e casas em volta
  /** @type {Record<string, any[]>} */ const by = {};
  for (let i = 0; i < 230; i++) { const a = i * 2.399, r = 36 + 78 * Math.sqrt(i / 230), x = Math.cos(a) * r * 1.15, z = Math.sin(a) * r, n = i % 9 === 4 ? 'house' : i % 4 === 1 ? 'bush' : 'tree', c = /** @type {any} */ (TINT)[n]; if (far(x, z) < 9) continue; (by[n] ||= []).push({ x, z, y: hill(x, z) - 0.05, a: n === 'house' ? Math.atan2(-x, -z) : rnd(i) * 6.28, k: 1.3 + rnd(i + 5) * 0.7, c: c ? c[Math.floor(rnd(i + 2) * c.length)] : 0xffffff }); }
  for (const [n, l] of Object.entries(by)) scene.add(many(model(n), MODEL[n][1] ? M : DULL, l, false));

  // bola
  const bg = new THREE.IcosahedronGeometry(R, 14), bp = bg.attributes.position, bc = new Float32Array(bp.count * 3), spots = new THREE.IcosahedronGeometry(1, 0).attributes.position, v = new THREE.Vector3(), w = new THREE.Vector3();
  for (let i = 0; i < bp.count; i++) { v.fromBufferAttribute(bp, i).normalize(); let d = 0; for (let j = 0; j < spots.count; j++) d = Math.max(d, v.dot(w.fromBufferAttribute(spots, j).normalize())); bc.set(d > 0.938 ? [0.02, 0.02, 0.03] : d > 0.925 ? [0.5, 0.5, 0.5] : [0.95, 0.95, 0.93], i * 3); bg.attributes.normal.setXYZ(i, v.x, v.y, v.z); }
  bg.setAttribute('color', new THREE.BufferAttribute(bc, 3)); const ballMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: 0xff5a10, emissiveIntensity: 0 }), ball = new THREE.Mesh(bg, ballMat); ball.castShadow = true; scene.add(ball);
  const flat = (/** @type {THREE.BufferGeometry} */ g, /** @type {any} */ color, /** @type {number} */ opacity) => { const m = new THREE.Mesh(g.rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -12, polygonOffsetUnits: -12 })); m.renderOrder = 2; m.position.y = 0.04; scene.add(m); return m; };
  const blob = flat(new THREE.CircleGeometry(R, 24), 0x081004, 0.4), feet = [0, 1].map(() => flat(new THREE.CircleGeometry(0.66, 24), 0x081004, 0.2)), ring = flat(new THREE.RingGeometry(1.08, 1.24, 40), 0xffffff, 0.9), foeRing = flat(new THREE.RingGeometry(1.02, 1.1, 40), 0xffffff, 0.55);
  const arrow = flat(new THREE.ShapeGeometry(new THREE.Shape([[-0.16, 0], [0.16, 0], [0.16, 1.1], [0.42, 1.1], [0, 1.75], [-0.42, 1.1], [-0.16, 1.1]].map((p) => new THREE.Vector2(p[0], -p[1])))), 0xffffff, 0.75); // seta: para onde o chute vai (aponta para +z)
  const TR = 12, trail = new THREE.InstancedMesh(new THREE.SphereGeometry(R * 0.8, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2, depthWrite: false }), TR); trail.frustumCulled = false; scene.add(trail);
  const VN = 26, vine = new THREE.InstancedMesh(kit().bar(0x2f9a48, [0, 0, -0.5], [0, 0, 0.5], 0.09, 0.09, 6).add(new THREE.SphereGeometry(1, 8, 6).scale(0.2, 0.04, 0.12).translate(0.22, 0.06, 0), 0x5fd07a).geometry(), DULL, VN * 2); vine.frustumCulled = false; vine.castShadow = true; vine.count = 0; scene.add(vine);
  const bubble = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(1.35, 24, 18), new THREE.MeshStandardMaterial({ color: 0xa8e4ff, transparent: true, opacity: 0.3, roughness: 0.05, metalness: 0.1, depthWrite: false })); m.renderOrder = 4; m.visible = false; scene.add(m); return m; });
  /** @type {({ key: string, k: ReturnType<typeof monster>, slow: number } | null)[]} */ const team = [null, null];
  const who = (/** @type {0 | 1} */ i, /** @type {string} */ id) => { let p = team[i]; if (!p || p.key !== id) { if (p) wipe(p.k.root); p = team[i] = { key: id, k: monster(id, TEAM[i].main, '#ffffff'), slow: 0 }; scene.add(p.k.root); } return p; };

  // papel picado
  const CN = 220, conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.13), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CN), fall = Array.from({ length: CN }, () => ({ x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, r: 0 })); conf.frustumCulled = false; conf.visible = false; scene.add(conf);
  const bits = (/** @type {{ main: string, light: string }} */ c, /** @type {number} */ x) => { conf.visible = true; fall.forEach((q, i) => { const s = i % 2 ? 1 : -1; Object.assign(q, { x: x * 0.8 + (Math.random() - 0.5) * 14, y: 0.4, z: s * (HZ - 0.6), vx: (Math.random() - 0.5) * 6, vy: 6 + Math.random() * 8, vz: -s * (2 + Math.random() * 9), r: Math.random() * 6 }); conf.setColorAt(i, tan.set([c.main, c.light, '#fde047', '#ffffff', '#f472b6'][i % 5])); }); if (conf.instanceColor) conf.instanceColor.needsUpdate = true; };
  const eye = new THREE.Vector3(), at = new THREE.Vector3(), E = new THREE.Vector3(), A = new THREE.Vector3(), foc = new THREE.Vector3(), tan = new THREE.Color(), dummy = new THREE.Object3D(), zero = new THREE.Matrix4().makeScale(0, 0, 0), quat = new THREE.Quaternion(), axis = new THREE.Vector3();
  /** @type {THREE.Vector3[]} */ const past = [];
  let fresh = true, seen = /** @type {any} */ (null), owner = -1, bx = 0, bz = 0, by0 = 0, vy = 0, party = 0, phase = '', spin = 0, net = 0, netSide = 0, wide = 1, acc = 0;

  return {
    S, setQuality: S.setQuality, info: () => S.renderer.info.render,
    /** @param {number} w @param {number} h */
    resize(w, h) { W = w; H = h; camera.fov = w < h ? 54 : 38; S.resize(w, h); fresh = true; },
    /** Retrato do monstrinho para o menu. @param {HTMLCanvasElement} cv @param {string} id */
    portrait(cv, id) {
      const p = monster(id, TEAM[0].main, '#ffffff'), s2 = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 30), r = S.renderer, l = new THREE.DirectionalLight(0xffffff, 2.6); l.position.set(-2, 4, 5);
      s2.background = tan.set(CREATURE_BY_ID[id].light).lerp(new THREE.Color(0xffffff), 0.35).clone(); s2.environment = scene.environment; s2.add(p.root, l, new THREE.HemisphereLight(0xffffff, 0xb09070, 1)); p.pose(0.016, {}); p.root.rotation.y = -0.35; cam.position.set(0, 1.5, 4.9); cam.lookAt(0, 1.06, 0);
      r.setPixelRatio(1); r.setSize(cv.width, cv.height, false); r.render(s2, cam); const c = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d')); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(r.domElement, 0, 0, cv.width, cv.height); wipe(p.root);
    },
    /**
     * @param {import('./sim.js').Match} m
     * @param {{ dt: number, me: 0 | 1, idle?: boolean }} o
     */
    render(m, o) {
      const dt = o.dt; clock += dt; wind.value += dt; if (seen !== m) { seen = m; fresh = true; owner = -1; party = 0; phase = ''; }
      const b = m.ball, x = X(b.x), z = Z(b.y), bv = Math.hypot(b.vx, b.vy) * U, live = m.phase === 'goal' || m.phase === 'end';
      if (m.phase !== phase) {
        if (m.phase === 'goal') { party = 1; net = 1; netSide = x > 0 ? 1 : 0; const c = TEAM[Math.max(0, m.lastGoal >= 0 ? m.lastGoal : x > 0 ? 0 : 1)]; bits(c, x); }
        if (m.phase === 'end') { party = 1; if (m.winner >= 0) bits(TEAM[m.winner], X(m.players[/** @type {0 | 1} */ (m.winner)].x)); } phase = m.phase;
      }
      party = Math.max(0, party - dt / 3); joy.value += ((live ? 1 : party) - joy.value) * Math.min(1, dt * 4); if (m.phase === 'end' && !o.idle) party = 1;
      const scorer = m.phase === 'end' ? m.winner : m.phase === 'goal' ? (m.lastGoal >= 0 ? m.lastGoal : x > 0 ? 0 : 1) : -1;
      // bola: rola no sentido em que anda e quica de leve quando sai o chute
      const dx = x - bx, dz = z - bz, d = Math.hypot(dx, dz), shot = owner >= 0 && m.owner < 0 && bv > 7;
      if (shot) { team[owner]?.k.kick(); vy = b.fire > 0 ? 0.8 : 2.4; S.dust.emit(x, 0.1, z, [0, 1, 0], tan.set(0x8fc060), 0.8, 0.4); }
      if (m.owner >= 0) { vy = 0; by0 *= Math.exp(-dt * 14); } else { vy -= 11 * dt; by0 += vy * dt; if (by0 < 0) { by0 = 0; vy = vy < -1 ? -vy * 0.45 : 0; } } owner = m.owner;
      if (d > 1e-4 && d < 3) { quat.setFromAxisAngle(axis.set(dz / d, 0, -dx / d), d / R); ball.quaternion.premultiply(quat); } bx = x; bz = z;
      ball.position.set(x, R + by0, z); blob.position.set(x, 0.045, z); blob.scale.setScalar(1 + by0 * 0.3); blob.material.opacity = 0.4 / (1 + by0);
      const hot = b.fire > 0; ballMat.emissiveIntensity = hot ? 0.9 : 0; /** @type {THREE.MeshBasicMaterial} */ (trail.material).color.set(hot ? 0xff8a20 : 0xffffff);
      if (m.owner < 0 && bv > 6 && d < 3) past.unshift(ball.position.clone()); else past.pop(); past.length = Math.min(past.length, TR);
      for (let i = 0; i < TR; i++) { if (past[i] && i) { dummy.position.copy(past[i]); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1 - i / TR); dummy.updateMatrix(); trail.setMatrixAt(i, dummy.matrix); } else trail.setMatrixAt(i, zero); } trail.instanceMatrix.needsUpdate = true;
      acc += dt * 60; const puff = acc >= 1; if (puff) acc = 0;
      const flame = (/** @type {number} */ fx, /** @type {number} */ fy, /** @type {number} */ fz) => S.dust.emit(fx + (Math.random() - 0.5) * 0.6, fy, fz + (Math.random() - 0.5) * 0.6, [(Math.random() - 0.5), 2.4, (Math.random() - 0.5)], tan.set(Math.random() < 0.5 ? 0xffc030 : 0xff5a14), 0.6, 0.4);
      if (hot && puff) flame(x, R, z);
      // monstrinhos
      let vines = 0;
      m.players.forEach((p, i) => {
        const q = who(/** @type {0 | 1} */ (i), p.creature), px = X(p.x), pz = Z(p.y), cheer = scorer === i, r = q.k.root; q.k.pose(dt, { v: live ? 0 : p.v * U, cheer, sad: scorer >= 0 && !cheer, dash: p.dash > 0 }); r.position.set(px, 0, pz);
        const face = cheer ? Math.atan2(eye.x - px, eye.z - pz) : Math.PI / 2 - p.a; r.rotation.y += Math.atan2(Math.sin(face - r.rotation.y), Math.cos(face - r.rotation.y)) * (fresh ? 1 : Math.min(1, dt * 22)); feet[i].position.set(px, 0.042, pz);
        const bb = bubble[i]; q.slow += ((p.slow > 0 ? 1 : 0) - q.slow) * Math.min(1, dt * 9); bb.visible = q.slow > 0.03; if (bb.visible) { bb.position.set(px, 1.05 + Math.sin(clock * 3) * 0.06, pz); bb.scale.set(q.slow * (1 + Math.sin(clock * 5) * 0.04), q.slow * (1 - Math.sin(clock * 5) * 0.04), q.slow); }
        if (p.dash > 0 && puff) S.dust.emit(px, 0.3 + Math.random() * 1.2, pz, [-Math.cos(p.a) * 3, Math.random() * 2, -Math.sin(p.a) * 3], tan.set(Math.random() < 0.6 ? 0xffe23c : 0xffffff), 0.45, 0.35);
        else if (puff && p.v > 14 && !live && Math.random() < 0.3) S.dust.emit(px, 0.08, pz, [0, 0.8, 0], tan.set(0x9cb868), 0.5, 0.45);
        if (p.fire > 0 && puff) flame(px, 0.4 + Math.random(), pz);
        if (p.vine > 0) { const n = VN, wob = Math.sin(clock * 22) * 0.4; let ax = px, ay = 0.9, az = pz; const L = Math.hypot(x - px, z - pz) || 1; for (let j = 1; j <= n; j++) { const t = j / n, k = Math.sin(t * Math.PI * 3 + clock * 14) * 0.28 * Math.sin(t * Math.PI), sx = px + (x - px) * t - (z - pz) / L * k, sz = pz + (z - pz) * t + (x - px) / L * k, sy = 0.9 + (R - 0.9) * t + Math.sin(t * Math.PI) * (0.5 + wob * 0.3); dummy.position.set((ax + sx) / 2, (ay + sy) / 2, (az + sz) / 2); dummy.lookAt(sx, sy, sz); dummy.rotateZ(j * 2.4); dummy.scale.set(j % 2 ? 1 : 0.8, j % 2 ? 1 : 0.8, Math.hypot(sx - ax, sy - ay, sz - az) * 1.1); dummy.updateMatrix(); vine.setMatrixAt(vines++, dummy.matrix); ax = sx; ay = sy; az = sz; } }
      });
      vine.count = vines; vine.instanceMatrix.needsUpdate = true;
      const me = m.players[o.me], foe = m.players[o.me ? 0 : 1], show = !o.idle && !live; ring.visible = foeRing.visible = show; ring.position.set(X(me.x), 0.05, Z(me.y)); foeRing.position.set(X(foe.x), 0.05, Z(foe.y)); ring.material.color.set(TEAM[o.me].light); foeRing.material.color.set(TEAM[1 - o.me].main);
      arrow.visible = show && m.owner === o.me; if (arrow.visible) { arrow.position.set(X(me.x + Math.cos(me.a) * (FOOT + 2.6)), 0.05, Z(me.y + Math.sin(me.a) * (FOOT + 2.6))); arrow.rotation.y = Math.PI / 2 - me.a; }
      if (conf.visible) { let up = 0; fall.forEach((q, i) => { const k = Math.exp(-dt * 1.3); q.vx *= k; q.vz *= k; q.vy = Math.max(-1.7, q.vy - 9 * dt); if (q.y > 0.05) up++; q.x += (q.vx + Math.sin(clock * 3 + i) * 0.6) * dt; q.y = Math.max(0.05, q.y + q.vy * dt); q.z += q.vz * dt; if (q.y > 0.05) q.r += dt * 7; dummy.position.set(q.x, q.y, q.z); dummy.rotation.set(q.y > 0.05 ? q.r : Math.PI / 2, q.r * 0.7, 0); dummy.scale.setScalar(dummy.position.distanceTo(eye) < 4 ? 0 : 1); dummy.updateMatrix(); conf.setMatrixAt(i, dummy.matrix); }); conf.instanceMatrix.needsUpdate = true; if (!up && !live) conf.visible = false; }
      net = Math.max(0, net - dt * 0.7); nets.forEach((n, i) => { n.scale.x = 1 + (i === netSide ? Math.sin(net * 26) * net * 0.28 + net * 0.12 : 0); });
      flags.forEach((f, i) => { f.rotation.y = Math.sin(clock * 1.3 + i) * 0.35 - 0.2; const p = f.geometry.attributes.position; for (let j = 0; j < p.count; j++) { const u = p.getX(j); p.setZ(j, Math.sin(u * 3.4 - clock * 6 + i) * 0.16 * u); } p.needsUpdate = true; });
      // câmera: em pé, atrás do seu gol; deitado, na lateral, como na TV
      const tall = W < H, dir = o.me === 0 ? 1 : -1; let rate = 4.5;
      if (o.idle) { spin += dt * 0.07; E.set(Math.sin(spin) * 24, 10, Math.cos(spin) * 19); A.set(x * 0.3, tall ? -3 : 0, z * 0.3); }
      else if (scorer >= 0) { const s = m.players[/** @type {0 | 1} */ (scorer)], sx = X(s.x), sz = Z(s.y); if (tall) E.set(sx - dir * 7.5, 3.2, sz + (sz > 0 ? -1 : 1) * 2.5); else E.set(sx + (sx > 0 ? -1 : 1) * 3, 2.6, sz + dir * 7); A.set(sx, tall ? 0.5 : 1.1, sz); rate = 3; }
      else {
        const mx = X(me.x), mz = Z(me.y), gap = tall ? Math.max(Math.abs(mx - x) * 1.15, Math.abs(mz - z) * 1.9) : Math.max(Math.abs(mx - x) * 0.75, Math.abs(mz - z)); wide += (Math.max(tall ? 20.5 : 17, Math.min(tall ? 37 : 28, (tall ? 14.5 : 10) + gap)) - wide) * (fresh ? 1 : near(dt, 2.2));
        foc.set(mx * 0.45 + x * 0.55, 0, mz * 0.45 + z * 0.55);
        if (tall) { foc.z = Math.max(-HZ + 4.2, Math.min(HZ - 4.2, foc.z)); A.set(foc.x - dir * wide * 0.11, 0, foc.z); E.set(A.x - dir * wide * 0.76, wide * 0.68, foc.z); }
        else { foc.x = Math.max(-HX + 7, Math.min(HX - 7, foc.x)); A.set(foc.x, 0, foc.z * 0.8 + dir * 0.6); E.set(A.x, wide * 0.6, A.z + dir * wide * 0.86); }
      }
      const f = fresh ? 1 : near(dt, rate); eye.lerp(E, f); at.lerp(A, f); fresh = false;
      camera.position.copy(eye); camera.lookAt(at); camera.updateMatrixWorld(); S.draw(dt, at, 19);
    },
  };
}
const near = (/** @type {number} */ dt, /** @type {number} */ k) => 1 - Math.exp(-dt * k);
