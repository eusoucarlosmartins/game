// models.js — triciclo, piloto, guindastes, galpões, farol: tudo feito em código.
import * as THREE from 'three';

/** Junta peças coloridas numa malha só. */
export function kit() {
  /** @type {THREE.BufferGeometry[]} */
  const parts = [];
  /** @param {THREE.BufferGeometry} g @param {number} color */
  const add = (g, color) => {
    const f = g.index ? g.toNonIndexed() : g, c = new THREE.Color(color), n = f.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    f.setAttribute('color', new THREE.BufferAttribute(col, 3)); f.deleteAttribute('uv');
    parts.push(f);
    return K;
  };
  const K = {
    add,
    /** @param {number} color @param {number} x @param {number} y @param {number} z @param {number} w @param {number} h @param {number} d @param {[number, number, number]} [r] */
    box(color, x, y, z, w, h, d, r = [0, 0, 0]) { return add(new THREE.BoxGeometry(w, h, d).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...r))).translate(x, y, z), color); },
    /** cano entre dois pontos @param {number} color @param {number[]} a @param {number[]} b @param {number} r @param {number} [r2] @param {number} [n] */
    bar(color, a, b, r, r2 = r, n = 8) {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      return add(new THREE.CylinderGeometry(r2, r, len, n).applyQuaternion(q).translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2), color);
    },
    /** @param {number} color @param {number} x @param {number} y @param {number} z @param {number} rx @param {number} [ry] @param {number} [rz] */
    ball(color, x, y, z, rx, ry = rx, rz = rx) { return add(new THREE.SphereGeometry(1, 14, 10).scale(rx, ry, rz).translate(x, y, z), color); },
    /** cano curvo @param {number} color @param {number[][]} pts @param {number} r */
    tube(color, pts, r) { return add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 14, r, 7), color); },
    /** @param {number} color @param {number[][]} prof [raio, altura] @param {number} [n] */
    lathe(color, prof, n = 20) { return add(new THREE.LatheGeometry(prof.map((p) => new THREE.Vector2(p[0], p[1])), n), color); },
    geometry() {
      let n = 0; for (const p of parts) n += p.attributes.position.count;
      const g = new THREE.BufferGeometry();
      for (const k of ['position', 'normal', 'color']) {
        const a = new Float32Array(n * 3); let o = 0;
        for (const p of parts) { a.set(/** @type {Float32Array} */ (p.attributes[k].array), o); o += p.attributes[k].array.length; }
        g.setAttribute(k, new THREE.BufferAttribute(a, 3));
      }
      return g;
    },
    /** @param {THREE.Material} mat */
    mesh(mat) { const m = new THREE.Mesh(K.geometry(), mat); m.castShadow = m.receiveShadow = true; return m; },
  };
  return K;
}
const paint = (rough = 0.6, metal = 0.1) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal, side: THREE.DoubleSide });
const glow = (/** @type {number} */ c, /** @type {number} */ k) => new THREE.MeshStandardMaterial({ color: 0x111111, emissive: c, emissiveIntensity: k });

/** @param {number} r @param {number} w @param {number} [rim] */
function wheel(r, w, rim = 0xa08d74) {
  const g = new THREE.Group(), K = kit(), t = w / 2;
  K.add(new THREE.LatheGeometry([[r * 0.62, -t * 0.8], [r * 0.9, -t], [r * 0.99, -t * 0.6], [r, 0], [r * 0.99, t * 0.6], [r * 0.9, t], [r * 0.62, t * 0.8]].map(([x, y]) => new THREE.Vector2(x, y)), 26).rotateX(Math.PI / 2), 0x1b1815);
  for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; K.box(0x24201c, Math.cos(a) * r, Math.sin(a) * r, i % 2 ? t * 0.35 : -t * 0.35, 0.05, 0.05, w * 0.55, [0, 0, a]); }
  K.add(new THREE.TorusGeometry(r * 0.64, 0.024, 6, 24), rim);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; K.bar(rim, [0, 0, i % 2 ? 0.05 : -0.05], [Math.cos(a) * r * 0.64, Math.sin(a) * r * 0.64, 0], 0.011, 0.011, 5); }
  K.bar(0x5b4c3d, [0, 0, -t], [0, 0, t], 0.06);
  g.add(K.mesh(paint(0.8, 0.15)));
  return g;
}

/** @typedef {{ paint: number, rim: number, scarf: number, extra: string }} Dress */
/** Piloto sentado, com cachecol ao vento. @param {THREE.Group} body @param {number} color */
function driver(body, color) {
  // piloto
  const rider = new THREE.Group(), P = kit(), coat = 0x5a4632, skin = 0xb57a50, cloth = 0x3a4148;
  for (const s of [1, -1]) {
    P.bar(cloth, [-0.18, 1.0, s * 0.1], [0.24, 0.84, s * 0.22], 0.085, 0.065).bar(cloth, [0.24, 0.84, s * 0.22], [0.14, 0.46, s * 0.24], 0.065, 0.055).box(0x2a1d14, 0.19, 0.39, s * 0.24, 0.27, 0.11, 0.1);
    P.bar(coat, [0.02, 1.47, s * 0.19], [0.18, 1.3, s * 0.35], 0.06, 0.052).bar(coat, [0.18, 1.3, s * 0.35], [0.36, 1.27, s * 0.4], 0.052, 0.042).ball(0x2a1d14, 0.38, 1.27, s * 0.41, 0.055);
    P.ball(coat, 0.0, 1.47, s * 0.18, 0.08);
  }
  P.add(new THREE.CylinderGeometry(0.17, 0.14, 0.52, 12).scale(0.75, 1, 1.15).rotateZ(-0.32).translate(-0.09, 1.26, 0), coat).box(0x2f2218, -0.17, 1.02, 0, 0.26, 0.06, 0.32);
  P.box(0x6d5a3c, -0.32, 1.36, 0, 0.17, 0.38, 0.28, [0, 0, -0.32]).bar(0x8b3a22, [-0.31, 1.58, -0.18], [-0.31, 1.58, 0.18], 0.065); // mochila e rolo
  rider.add(P.mesh(paint(0.85, 0)));
  const head = new THREE.Group(), H = kit();
  head.position.set(0.06, 1.62, 0);
  H.ball(skin, 0.02, 0.06, 0, 0.1, 0.12, 0.095).ball(0x7a2f1a, -0.01, 0.1, 0, 0.13, 0.125, 0.125).box(0x2a1d14, 0.09, 0.085, 0, 0.06, 0.065, 0.2).ball(0xc89a52, 0.02, -0.05, 0, 0.12, 0.07, 0.12);
  head.add(H.mesh(paint(0.6, 0)));
  const lens = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.17).translate(0.125, 0.085, 0), new THREE.MeshStandardMaterial({ color: 0x331a08, roughness: 0.05, metalness: 0.9 }));
  head.add(lens); rider.add(head); body.add(rider);
  // cachecol ao vento
  const SEG = 9, sg = new THREE.PlaneGeometry(1, 0.13, SEG, 1), scarf = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide }));
  scarf.castShadow = true; scarf.frustumCulled = false; scarf.position.set(-0.05, 1.57, 0.04); body.add(scarf);
  return {
    /** @param {Pose} o */
    pose(o) {
      rider.rotation.x = o.lean * 0.35; rider.position.y = o.air ? 0.1 : -o.squash * 0.25; rider.position.x = o.air ? -0.05 : 0;
      head.rotation.y = -o.steer * 0.45;
      const p = sg.attributes.position, flow = Math.min(1, o.speed / 16);
      for (let i = 0; i <= SEG; i++) {
        const k = i / SEG, x = -k * (0.35 + 0.55 * flow), y = -k * 0.55 * (1 - flow) + Math.sin(o.time * 17 - k * 7) * 0.07 * k * (0.4 + flow), z = Math.sin(o.time * 13 - k * 5) * 0.09 * k;
        p.setXYZ(i, x, y + 0.065 * (1 - k * 0.3), z); p.setXYZ(i + SEG + 1, x, y - 0.065 * (1 - k * 0.3), z + 0.03);
      }
      p.needsUpdate = true;
    },
  };
}
/** O que vai na caçamba: 0 e 1 caixas, 2 a lâmpada acesa, 3 gente, 4 cachorro. @param {THREE.Group} body @param {number} dx @param {number} dy */
function cargo(body, dx = 0, dy = 0) {
  const g = new THREE.Group(); g.position.set(dx, dy, 0); body.add(g);
  return [0x6f9fb0, 0xc9c2b4, 0xd9a441].map((c, i) => {
    const C = kit().box(0x7a5733, -0.95, 1.02, 0, 0.56, 0.42, 0.62);
    for (const y of [0.86, 1.18]) C.box(0x54391f, -0.95, y, 0, 0.6, 0.05, 0.66);
    C.box(c, -0.95, 1.02, 0, 0.6, 0.18, 0.3).box(c, -0.95, 1.24, 0, 0.3, 0.02, 0.3);
    const m = C.mesh(paint(0.8, 0)); m.visible = false; g.add(m);
    if (i === 2) { const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8).translate(-0.95, 1.33, 0), glow(0xffd27a, 3)); m.add(lamp); }
    return m;
  }).concat([0x2f6f8a, 0xc98b3a].map((c, i) => {
    // passageiro (gente ou cachorro) sentado na caçamba, olhando para trás
    const C = kit().box(0x7a5733, -0.95, 0.86, 0, 0.56, 0.1, 0.62), skin = 0xb57a50;
    if (!i) {
      C.add(new THREE.CylinderGeometry(0.15, 0.17, 0.46, 12).translate(-0.86, 1.14, 0), c).ball(skin, -0.88, 1.5, 0, 0.11, 0.13, 0.11).ball(0x2f2218, -0.86, 1.56, 0, 0.125, 0.1, 0.125);
      for (const s of [1, -1]) C.bar(c, [-0.86, 1.32, s * 0.15], [-1.02, 1.08, s * 0.2], 0.05).bar(0x3a4148, [-0.9, 0.95, s * 0.09], [-1.2, 0.97, s * 0.12], 0.07).bar(0x3a4148, [-1.2, 0.97, s * 0.12], [-1.27, 0.72, s * 0.12], 0.055);
    } else {
      C.ball(c, -0.88, 1.08, 0, 0.17, 0.2, 0.14).ball(c, -1.0, 1.34, 0, 0.13, 0.12, 0.11).ball(0x3a2a1c, -1.13, 1.31, 0, 0.07, 0.05, 0.05).ball(0xf0e6d0, -1.0, 1.1, 0, 0.09, 0.13, 0.09).bar(c, [-0.74, 1.0, 0], [-0.62, 1.22, 0.06], 0.03);
      for (const s of [1, -1]) C.ball(0x8a5a24, -0.95, 1.36, s * 0.11, 0.05, 0.1, 0.03).bar(c, [-1.0, 1.05, s * 0.08], [-1.03, 0.9, s * 0.08], 0.035);
    }
    const m = C.mesh(paint(0.85, 0)); m.visible = false; g.add(m); return m;
  }));
}
/** Enfeite escolhido na garagem. nose, top e tail: pontos do veículo. @param {THREE.Group} body @param {string} id @param {{ nose: number[], tail: number[], side: number }} at */
function extra(body, id, at) {
  const K = kit(), [nx, ny] = at.nose, [tx, ty] = at.tail;
  if (id === 'bandeira') K.bar(0xb8b0a0, [tx, ty, 0.36], [tx - 0.12, ty + 1.5, 0.36], 0.014).box(0xffc65a, tx - 0.34, ty + 1.32, 0.36, 0.44, 0.26, 0.012, [0, 0.15, 0.08]).box(0xe0682a, tx - 0.34, ty + 1.32, 0.36, 0.45, 0.08, 0.016, [0, 0.15, 0.08]);
  else if (id === 'farois') { K.bar(0x33302c, [nx, ny, -0.3], [nx, ny, 0.3], 0.018); for (const z of [-0.26, 0.26]) { K.ball(0x33302c, nx, ny + 0.06, z, 0.09); const m = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8).scale(0.5, 1, 1).translate(nx + 0.07, ny + 0.06, z), glow(0xfff0c8, 6)); body.add(m); } } else if (id === 'prancha') K.add(new THREE.SphereGeometry(1, 18, 10).scale(0.86, 0.17, 0.028).rotateZ(0.06).translate(tx + 0.45, ty + 0.12, at.side), 0xf0e6d0).add(new THREE.SphereGeometry(1, 18, 10).scale(0.87, 0.04, 0.032).rotateZ(0.06).translate(tx + 0.45, ty + 0.12, at.side), 0x2f8fa8);
  else if (id === 'chifre') { for (const z of [-1, 1]) K.tube(0xe8dcc0, [[nx, ny, z * 0.07], [nx + 0.05, ny + 0.04, z * 0.28], [nx + 0.1, ny + 0.16, z * 0.42], [nx + 0.14, ny + 0.32, z * 0.4]], 0.032); K.ball(0xd8ccb0, nx + 0.02, ny, 0, 0.08, 0.1, 0.09); } else return;
  body.add(K.mesh(paint(0.6, 0.05)));
}
/** @typedef {{ dist: number, steer: number, lean: number, speed: number, time: number, air: boolean, squash: number }} Pose */
/** Triciclo e piloto, de frente para +x, com o chão em y = 0. @param {Dress} d */
export function buildTrike(d) {
  const group = new THREE.Group(), body = new THREE.Group(), rust = 0x7c3f22, dark = 0x26211d, steel = 0x8a7f72, red = d.paint;
  const M = kit();
  // quadro
  M.tube(rust, [[0.62, 0.86, 0], [0.2, 0.92, 0], [-0.35, 0.74, 0], [-0.75, 0.5, 0]], 0.04).tube(rust, [[0.6, 0.78, 0.02], [0.38, 0.42, 0.13], [-0.2, 0.33, 0.17], [-0.75, 0.42, 0.3]], 0.03).tube(rust, [[0.6, 0.78, -0.02], [0.38, 0.42, -0.13], [-0.2, 0.33, -0.17], [-0.75, 0.42, -0.3]], 0.03);
  M.bar(steel, [-0.75, 0.42, -0.62], [-0.75, 0.42, 0.62], 0.04).ball(dark, -0.75, 0.42, 0, 0.14, 0.13, 0.13);
  // motor em V
  M.box(dark, 0.08, 0.44, 0, 0.42, 0.26, 0.28).ball(steel, 0.1, 0.44, 0.17, 0.13, 0.13, 0.04);
  for (const [x, a] of [[0.2, -0.4], [-0.04, 0.4]]) for (let i = 0; i < 5; i++) M.box(i % 2 ? 0x6b6157 : 0x9a8f82, x - Math.sin(a) * i * 0.045 * 1, 0.58 + i * 0.045, 0, 0.17, 0.03, 0.18, [0, 0, a]);
  M.tube(0xb08a5a, [[0.28, 0.72, 0.1], [0.36, 0.5, 0.2], [0.05, 0.3, 0.24], [-0.6, 0.32, 0.27], [-1.15, 0.42, 0.28]], 0.035).tube(0xb08a5a, [[0.02, 0.74, 0.1], [0.05, 0.52, 0.22], [-0.2, 0.4, 0.27], [-0.7, 0.42, 0.32], [-1.15, 0.52, 0.32]], 0.03);
  // tanque, banco, para-lamas
  M.ball(red, 0.27, 0.98, 0, 0.29, 0.14, 0.16).box(0xe0b070, 0.27, 1.0, 0, 0.3, 0.05, 0.325).ball(0x3a2417, -0.2, 0.9, 0, 0.27, 0.07, 0.18).ball(0x3a2417, -0.42, 1.0, 0, 0.07, 0.14, 0.17);
  for (const s of [1, -1]) {
    for (let i = 0; i < 7; i++) { const a = 0.35 + i * 0.36; M.box(red, -0.72 + Math.cos(a) * 0.46, 0.4 + Math.sin(a) * 0.46, s * 0.62, 0.18, 0.022, 0.3, [0, 0, a + Math.PI / 2]); }
    M.bar(steel, [-0.35, 0.45, s * 0.2], [-0.75, 0.75, s * 0.4], 0.018);
  }
  // caçamba
  M.box(0x54402c, -0.95, 0.78, 0, 0.72, 0.05, 0.86).bar(rust, [-0.6, 0.98, -0.42], [-0.6, 0.98, 0.42], 0.02).bar(rust, [-1.3, 0.98, -0.42], [-1.3, 0.98, 0.42], 0.02);
  for (const s of [1, -1]) { M.bar(rust, [-0.6, 0.98, s * 0.42], [-1.3, 0.98, s * 0.42], 0.02); for (const x of [-0.6, -0.95, -1.3]) M.bar(rust, [x, 0.78, s * 0.42], [x, 0.98, s * 0.42], 0.018); }
  M.box(0x3f4a3a, -1.38, 0.62, -0.2, 0.12, 0.3, 0.22).box(dark, -1.33, 0.7, 0.24, 0.05, 0.12, 0.2);
  const frame = M.mesh(paint(0.5, 0.35));
  body.add(frame);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.07, 0.15).translate(-1.37, 0.7, 0.24), glow(0xff2a10, 1.2));
  body.add(tail);

  // garfo dianteiro (gira junto com a roda)
  const fork = new THREE.Group(), F = kit();
  fork.position.set(0.66, 0.84, 0);
  for (const s of [1, -1]) F.bar(steel, [0, 0.12, s * 0.12], [0.46, -0.42, s * 0.12], 0.026).bar(dark, [0.12, 0, s * 0.12], [0.3, -0.2, s * 0.12], 0.042);
  F.box(steel, 0.02, 0.1, 0, 0.08, 0.05, 0.32).tube(dark, [[-0.3, 0.42, 0.44], [-0.16, 0.44, 0.34], [0, 0.26, 0.1], [0, 0.26, -0.1], [-0.16, 0.44, -0.34], [-0.3, 0.42, -0.44]], 0.02).ball(dark, 0.16, 0.12, 0, 0.12, 0.13, 0.13);
  for (let i = 0; i < 5; i++) { const a = 0.75 + i * 0.36; F.box(red, 0.46 + Math.cos(a) * 0.47, -0.42 + Math.sin(a) * 0.47, 0, 0.18, 0.02, 0.2, [0, 0, a + Math.PI / 2]); }
  fork.add(F.mesh(paint(0.5, 0.35)));
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 8).scale(0.5, 1, 1).translate(0.25, 0.12, 0), glow(0xffe0a8, 5));
  fork.add(lamp);
  const front = wheel(0.43, 0.15, d.rim); front.position.set(0.46, -0.42, 0); fork.add(front);
  group.add(fork);
  const rears = [1, -1].map((s) => { const w = wheel(0.4, 0.24, d.rim); w.position.set(-0.75, 0.4, s * 0.62); group.add(w); return w; });

  const man = driver(body, d.scarf), crates = cargo(body);
  extra(body, d.extra, { nose: [0.72, 1.08], tail: [-1.3, 0.98], side: 0.5 });
  group.add(body);
  return {
    group, body, tail, crates, /** eixos: traseiro x, meia bitola, dianteiro x, meia bitola */ axle: [-0.75, 0.62, 1.1, 0],
    /** @param {Pose} o */
    pose(o) {
      for (const w of rears) w.rotation.z = -o.dist / 0.4;
      front.rotation.z = -o.dist / 0.43;
      fork.rotation.y = -o.steer * 0.42;
      man.pose(o);
    },
  };
}

/** Veículos de quatro rodas: quadriciclo, bugue, picape e protótipo. @param {string} id @param {Dress} d */
function buildFour(id, d) {
  const group = new THREE.Group(), body = new THREE.Group(), M = kit(), c = d.paint, dark = 0x26211d, steel = 0x8a7f72, shade = new THREE.Color(c).multiplyScalar(0.55).getHex();
  const spec = { quadri: { r: 0.36, w: 0.27, xf: 0.84, xr: -0.78, z: 0.58, seat: [0, -0.02], load: [-0.02, 0] }, bugue: { r: 0.4, w: 0.27, xf: 0.94, xr: -0.86, z: 0.62, seat: [-0.02, -0.34], load: [0, -0.02] }, picape: { r: 0.37, w: 0.24, xf: 0.92, xr: -0.86, z: 0.6, seat: [0.2, -0.24], load: [0, -0.16] }, prototipo: { r: 0.36, w: 0.27, xf: 0.98, xr: -0.92, z: 0.6, seat: [0.06, -0.42], load: [-0.08, -0.22] } }[id] || { r: 0.36, w: 0.27, xf: 0.84, xr: -0.78, z: 0.58, seat: [0, 0], load: [0, 0] };
  for (const x of [spec.xf, spec.xr]) M.bar(steel, [x, spec.r, -spec.z], [x, spec.r, spec.z], 0.035);
  const guard = (/** @type {number} */ x, /** @type {number} */ s, /** @type {number} */ r) => { for (let i = 0; i < 7; i++) { const a = 0.4 + i * 0.4; M.box(c, x + Math.cos(a) * r, spec.r + Math.sin(a) * r, s * spec.z, 0.2, 0.026, spec.w + 0.05, [0, 0, a + Math.PI / 2]); } };
  if (id === 'quadri') {
    M.box(dark, 0, 0.46, 0, 1.5, 0.14, 0.34).box(dark, 0.05, 0.6, 0, 0.5, 0.26, 0.32).ball(c, 0.3, 0.88, 0, 0.36, 0.13, 0.2).ball(0x2c2019, -0.22, 0.88, 0, 0.36, 0.08, 0.19).box(c, 0.86, 0.72, 0, 0.42, 0.12, 0.46, [0, 0, -0.2]).box(shade, 1.06, 0.6, 0, 0.1, 0.2, 0.4);
    for (const s of [1, -1]) { guard(spec.xf, s, 0.44); guard(spec.xr, s, 0.44); M.bar(steel, [spec.xf, 0.4, s * 0.45], [0.7, 0.75, s * 0.2], 0.022).bar(steel, [spec.xr, 0.4, s * 0.45], [-0.6, 0.78, s * 0.2], 0.022).box(dark, 0.18, 0.4, s * 0.36, 0.4, 0.04, 0.16); }
    M.tube(dark, [[0.36, 1.28, 0.42], [0.5, 1.3, 0.3], [0.62, 1.1, 0], [0.5, 1.3, -0.3], [0.36, 1.28, -0.42]], 0.022).bar(steel, [0.62, 1.1, 0], [0.76, 0.7, 0], 0.03).box(0x54402c, -0.95, 0.78, 0, 0.74, 0.05, 0.84);
    for (const s of [1, -1]) M.bar(steel, [-0.6, 0.96, s * 0.42], [-1.3, 0.96, s * 0.42], 0.018);
  } else if (id === 'bugue') {
    M.box(c, 0.02, 0.42, 0, 1.9, 0.2, 0.7).ball(c, 0.92, 0.56, 0, 0.46, 0.18, 0.36).box(shade, 0.1, 0.56, 0.36, 1.1, 0.16, 0.05).box(shade, 0.1, 0.56, -0.36, 1.1, 0.16, 0.05).box(0x2c2019, -0.32, 0.86, 0, 0.12, 0.56, 0.42, [0, 0, 0.2]).box(0x2c2019, -0.1, 0.62, 0, 0.42, 0.1, 0.42);
    for (const s of [1, -1]) { M.tube(steel, [[0.72, 0.62, s * 0.34], [0.36, 1.32, s * 0.3], [-0.3, 1.52, s * 0.28], [-0.62, 1.3, s * 0.3], [-1.05, 0.6, s * 0.3]], 0.028).bar(steel, [-0.3, 1.52, s * 0.28], [-0.36, 0.6, s * 0.34], 0.024); guard(spec.xf, s, 0.48); guard(spec.xr, s, 0.48); }
    for (const [x, y] of [[0.36, 1.32], [-0.3, 1.52], [-0.62, 1.3]]) M.bar(steel, [x, y, -0.29], [x, y, 0.29], 0.022);
    M.box(dark, -1.08, 0.52, 0, 0.34, 0.26, 0.5).box(0x54402c, -0.95, 0.76, 0, 0.7, 0.05, 0.74); for (const s of [1, -1]) M.tube(0xc09a6a, [[-1.0, 0.5, s * 0.2], [-1.25, 0.5, s * 0.24], [-1.4, 0.74, s * 0.24]], 0.036);
    M.bar(dark, [0.5, 0.72, 0], [0.36, 0.92, 0], 0.02).add(new THREE.TorusGeometry(0.13, 0.018, 6, 18).rotateY(Math.PI / 2 - 0.4).translate(0.36, 0.93, 0), dark);
  } else if (id === 'picape') {
    M.box(dark, 0, 0.36, 0, 2.6, 0.12, 0.72).box(c, 0.92, 0.62, 0, 0.86, 0.36, 1.0).box(c, 0.1, 0.62, 0, 0.8, 0.4, 1.04).box(shade, 1.36, 0.5, 0, 0.08, 0.22, 1.06).box(0xd8d0c0, 1.36, 0.68, 0, 0.05, 0.14, 0.5);
    M.box(c, 0.1, 1.62, 0, 0.84, 0.06, 0.98).bar(c, [0.5, 0.8, 0.47], [0.34, 1.6, 0.44], 0.035).bar(c, [0.5, 0.8, -0.47], [0.34, 1.6, -0.44], 0.035).bar(c, [-0.32, 0.8, 0.47], [-0.3, 1.6, 0.44], 0.04).bar(c, [-0.32, 0.8, -0.47], [-0.3, 1.6, -0.44], 0.04).box(c, -0.33, 0.96, 0, 0.05, 0.36, 0.96);
    M.box(0x54402c, -0.9, 0.62, 0, 1.06, 0.06, 0.96); for (const s of [1, -1]) M.box(c, -0.9, 0.78, s * 0.5, 1.06, 0.32, 0.05); M.box(shade, -1.42, 0.76, 0, 0.05, 0.3, 1.0);
    for (const s of [1, -1]) { guard(spec.xf, s, 0.45); guard(spec.xr, s, 0.45); }
  } else {
    M.box(dark, 0, 0.3, 0, 2.6, 0.1, 1.0).add(new THREE.SphereGeometry(1, 22, 12).scale(1.42, 0.27, 0.5).translate(0, 0.52, 0), c).box(c, 1.08, 0.46, 0, 0.7, 0.14, 0.9, [0, 0, -0.12]).box(0xf0e6d0, 0.2, 0.71, 0, 1.7, 0.05, 0.14).ball(shade, -0.42, 0.78, 0, 0.36, 0.26, 0.24).box(dark, 1.36, 0.3, 0, 0.26, 0.04, 1.14);
    for (const s of [1, -1]) { M.box(shade, 0, 0.44, s * 0.52, 1.1, 0.22, 0.16).bar(steel, [-1.16, 0.6, s * 0.34], [-1.32, 1.08, s * 0.34], 0.03).box(dark, -1.32, 1.1, s * 0.56, 0.4, 0.2, 0.03); guard(spec.xf, s, 0.43); guard(spec.xr, s, 0.43); }
    M.box(c, -1.32, 1.12, 0, 0.36, 0.035, 1.14, [0, 0, 0.12]).box(0x54402c, -1.0, 0.72, 0, 0.6, 0.04, 0.66);
    for (const s of [1, -1]) M.bar(0xc09a6a, [-1.2, 0.44, s * 0.2], [-1.46, 0.46, s * 0.2], 0.05);
  }
  body.add(M.mesh(paint(id === 'prototipo' ? 0.3 : 0.45, 0.3)));
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.7).translate(id === 'picape' ? -1.46 : -1.38, id === 'picape' ? 0.86 : 0.62, 0), glow(0xff2a10, 1.2)); body.add(tail);
  for (const s of [1, -1]) body.add(new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 8).scale(0.5, 1, 1).translate({ quadri: 1.1, bugue: 1.3, picape: 1.4, prototipo: 1.36 }[id] || 1.2, id === 'picape' ? 0.68 : id === 'quadri' ? 0.72 : 0.56, s * (id === 'quadri' ? 0.14 : 0.3)), glow(0xffe0a8, 5)));
  const seat = new THREE.Group(); seat.position.set(spec.seat[0], spec.seat[1], 0); body.add(seat);
  const man = driver(seat, d.scarf), crates = cargo(body, spec.load[0], spec.load[1]);
  extra(body, d.extra, id === 'picape' ? { nose: [0.5, 1.7], tail: [-1.3, 0.94], side: 0.56 } : id === 'prototipo' ? { nose: [0.72, 0.86], tail: [-1.2, 0.9], side: 0.5 } : { nose: [id === 'bugue' ? 0.4 : 0.8, id === 'bugue' ? 1.4 : 0.92], tail: [-1.28, 0.96], side: 0.5 });
  group.add(body);
  const wheels = [[spec.xf, 1], [spec.xf, -1], [spec.xr, 1], [spec.xr, -1]].map(([x, s]) => { const g = new THREE.Group(), w = wheel(spec.r, spec.w, d.rim); g.position.set(x, spec.r, s * spec.z); g.add(w); group.add(g); return { g, w, front: x > 0 }; });
  return {
    group, body, tail, crates, axle: [spec.xr, spec.z, spec.xf, spec.z],
    /** @param {Pose} o */
    pose(o) { for (const w of wheels) { w.w.rotation.z = -o.dist / spec.r; if (w.front) w.g.rotation.y = -o.steer * 0.4; } man.pose(o); },
  };
}
/** @param {string} id @param {Dress} d */
export const buildRide = (id, d) => (id === 'triciclo' ? buildTrike(d) : buildFour(id, d));
/** Peça dourada da pista: uma engrenagem. */
export function buildGear() {
  const K = kit().add(new THREE.TorusGeometry(0.34, 0.12, 8, 20), 0xffc040).add(new THREE.CylinderGeometry(0.1, 0.1, 0.16, 12).rotateX(Math.PI / 2), 0xffe08a);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; K.box(0xffc040, Math.cos(a) * 0.48, Math.sin(a) * 0.48, 0, 0.16, 0.17, 0.18, [0, 0, a]); }
  for (let i = 0; i < 3; i++) K.box(0xffd060, 0, 0, 0, 0.66, 0.08, 0.1, [0, 0, (i / 3) * Math.PI]);
  return K.geometry();
}

/** Guindaste de porto sobre a pista: x ao longo dela, z atravessado. @param {number} right @param {number} left */
export function buildCrane(right, left) {
  const K = kit(), y = 24, c = 0xa8482a, d = 0x6f3422;
  for (const x of [-7, 7]) {
    for (const z of [right, left]) K.box(c, x, y / 2, z, 1.1, y, 1.1).box(d, x, 0.6, z, 2.4, 1.2, 1.8);
    K.box(c, x, y, (right + left) / 2, 1.2, 1.6, right - left + 2).bar(d, [x, 5, left], [x, y - 2, right], 0.18).bar(d, [x, 9.5, right], [x, 9.5, left], 0.35);
  }
  for (const z of [right, left]) { K.box(c, 0, y - 0.6, z, 14, 1.2, 0.9).bar(d, [-7, 12, z], [7, y - 1, z], 0.16).bar(d, [7, 12, z], [-7, y - 1, z], 0.16); }
  for (const x of [-1.6, 1.6]) { // lança sobre o mar, em treliça
    K.box(c, x, y + 4, right + 8, 0.4, 0.4, 54).box(c, x, y + 1.6, right + 8, 0.4, 0.4, 54);
    for (let i = 0; i < 13; i++) { const z = right - 18 + i * 4; K.bar(d, [x, y + 1.6, z], [x, y + 4, z + 2], 0.1, 0.1, 5).bar(d, [x, y + 4, z + 2], [x, y + 1.6, z + 4], 0.1, 0.1, 5); }
  }
  K.box(c, 0, y + 7, (right + left) / 2, 1, 13, 1).bar(d, [0, y + 13, (right + left) / 2], [0, y + 4, right + 32], 0.12).bar(d, [0, y + 13, (right + left) / 2], [0, y + 4, right - 18], 0.12);
  K.box(0xb9a88a, 0, y + 0.2, right + 5, 2.6, 2.4, 3).bar(0x222222, [0, y + 1, right + 14], [0, 9, right + 14], 0.05).box(0xd9a441, 0, 8.6, right + 14, 1.6, 0.8, 1);
  return K.mesh(paint(0.75, 0.25));
}

/** Galpão de porto. @param {number} color */
export function buildShed(color) {
  const K = kit(), w = 22, d = 14, h = 7;
  K.box(color, 0, h / 2, 0, w, h, d).box(0x3b2c20, 0, 2.2, d / 2 + 0.05, 5, 4.4, 0.1);
  for (const s of [1, -1]) K.box(0x7a5a42, 0, h + 1.35, s * d * 0.26, w + 1, 0.25, d * 0.6, [s * 0.36, 0, 0]);
  for (let i = -5; i <= 5; i++) K.box(0x5b4331, i * 2, h / 2, d / 2 + 0.06, 0.12, h, 0.1);
  K.add(new THREE.CylinderGeometry(d * 0.5, d * 0.5, w, 3, 1).scale(1, 1, 0.42).rotateZ(Math.PI / 2).rotateX(Math.PI / 2).scale(1, 0.72, 1).translate(0, h + 0.5, 0), color);
  for (const x of [-7, 7]) K.box(0xffc873, x, 4.6, d / 2 + 0.08, 2.2, 1, 0.08);
  return K.geometry();
}
/** Barco de pesca. */
export function buildBoat() {
  const K = kit(), hull = new THREE.BoxGeometry(11, 2.4, 3.4, 10, 3, 4), p = hull.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / 5.5, low = (1.2 - p.getY(i)) / 2.4, nose = Math.max(0, x) ** 2.2; p.setZ(i, p.getZ(i) * (1 - nose * 0.95) * (1 - low * 0.35)); p.setY(i, p.getY(i) + Math.max(0, x) ** 2 * 1.1); }
  hull.computeVertexNormals();
  K.add(hull, 0x6b3a2a).box(0xb9a88a, -2, 2.4, 0, 3.4, 2.2, 2.2).box(0x3b2c20, -0.28, 2.8, 0, 0.05, 0.8, 1.8).box(0x7a4a32, -2, 3.6, 0, 3.8, 0.15, 2.6).bar(0x3b2c20, [1, 1.2, 0], [1, 7, 0], 0.09).bar(0x3b2c20, [1, 6.4, 0], [-2, 3.6, 0], 0.03).bar(0x3b2c20, [1, 6.4, 0], [5.4, 2.4, 0], 0.03);
  return K.geometry();
}
/** Farol. */
export function buildLighthouse() {
  const group = new THREE.Group(), K = kit(), H = 34;
  const r = (/** @type {number} */ y) => 3.6 - 1.5 * (y / H);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * H, b = ((i + 1) / 7) * H; K.add(new THREE.CylinderGeometry(r(b), r(a), b - a, 24, 1, true).translate(0, (a + b) / 2, 0), i % 2 ? 0xb0452c : 0xe6d6bd); }
  K.add(new THREE.CylinderGeometry(3.2, 2.5, 0.8, 24).translate(0, H + 0.4, 0), 0x4a3a2c).lathe(0x8a2f1c, [[2.3, H + 5], [1.4, H + 6.2], [0.2, H + 7.4], [0.12, H + 9]]).box(0x3b2c20, -3.5, 1.5, 0, 0.5, 3, 1.6);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; K.bar(0x3b2c20, [Math.cos(a) * 3.1, H + 0.8, Math.sin(a) * 3.1], [Math.cos(a) * 3.1, H + 1.9, Math.sin(a) * 3.1], 0.05, 0.05, 5).bar(0x3b2c20, [Math.cos(a) * 1.9, H + 0.8, Math.sin(a) * 1.9], [Math.cos(a) * 1.9, H + 5, Math.sin(a) * 1.9], 0.07, 0.07, 5); }
  K.add(new THREE.TorusGeometry(3.1, 0.06, 6, 30).rotateX(Math.PI / 2).translate(0, H + 1.9, 0), 0x3b2c20);
  K.box(0xd8c8ac, 3.5, 1.9, 8.4, 9, 3.8, 6).box(0x8a3a24, 3.5, 4.3, 7, 9.8, 0.25, 4, [-0.5, 0, 0]).box(0x8a3a24, 3.5, 4.3, 9.8, 9.8, 0.25, 4, [0.5, 0, 0]).box(0xffc873, -1.02, 2, 8.4, 0.06, 1, 1.4);
  group.add(K.mesh(paint(0.75, 0)));
  const lampMat = glow(0xffd890, 0.6), lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 3, 14).translate(0, H + 2.8, 0), lampMat);
  group.add(lamp);
  const beamMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: 'varying float d; varying vec3 n, e; void main(){ d = abs(position.x) / 150.; vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; e = -p.xyz; gl_Position = projectionMatrix * p; }', fragmentShader: 'varying float d; varying vec3 n, e; uniform float k; void main(){ float s = pow(min(abs(dot(normalize(n), normalize(e))), 1.), 1.5); gl_FragColor = vec4(vec3(1., .84, .5) * k * s * pow(clamp(1. - d, 0., 1.), 1.4), 1.); }' });
  const beams = new THREE.Group();
  for (const s of [1, -1]) beams.add(new THREE.Mesh(new THREE.CylinderGeometry(0.8, 10, 150, 20, 1, true).translate(0, -75, 0).rotateZ((s * Math.PI) / 2), beamMat));
  beams.position.y = H + 2.8; beams.traverse((m) => { m.renderOrder = 4; }); group.add(beams);
  return { group, top: H + 2.8, beams, /** @param {number} k */ light(k) { beamMat.uniforms.k.value = k * 0.55; lampMat.emissiveIntensity = 0.6 + k * 9; beams.visible = k > 0.01; } };
}
export { paint };
