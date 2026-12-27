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

/** @param {number} r @param {number} w */
function wheel(r, w) {
  const g = new THREE.Group(), K = kit(), t = w / 2;
  K.add(new THREE.LatheGeometry([[r * 0.62, -t * 0.8], [r * 0.9, -t], [r * 0.99, -t * 0.6], [r, 0], [r * 0.99, t * 0.6], [r * 0.9, t], [r * 0.62, t * 0.8]].map(([x, y]) => new THREE.Vector2(x, y)), 26).rotateX(Math.PI / 2), 0x1b1815);
  for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; K.box(0x24201c, Math.cos(a) * r, Math.sin(a) * r, i % 2 ? t * 0.35 : -t * 0.35, 0.05, 0.05, w * 0.55, [0, 0, a]); }
  K.add(new THREE.TorusGeometry(r * 0.64, 0.02, 6, 24), 0x8c7a63);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; K.bar(0xa08d74, [0, 0, i % 2 ? 0.05 : -0.05], [Math.cos(a) * r * 0.64, Math.sin(a) * r * 0.64, 0], 0.011, 0.011, 5); }
  K.bar(0x5b4c3d, [0, 0, -t], [0, 0, t], 0.06);
  g.add(K.mesh(paint(0.8, 0.15)));
  return g;
}

/** Triciclo e piloto, de frente para +x, com o chão em y = 0. */
export function buildTrike() {
  const group = new THREE.Group(), body = new THREE.Group(), rust = 0x7c3f22, dark = 0x26211d, steel = 0x8a7f72, red = 0xa63a1e;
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
  const front = wheel(0.43, 0.15); front.position.set(0.46, -0.42, 0); fork.add(front);
  group.add(fork);
  const rears = [1, -1].map((s) => { const w = wheel(0.4, 0.24); w.position.set(-0.75, 0.4, s * 0.62); group.add(w); return w; });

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
  const SEG = 9, sg = new THREE.PlaneGeometry(1, 0.13, SEG, 1), scarf = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: 0xc8452a, roughness: 0.9, side: THREE.DoubleSide }));
  scarf.castShadow = true; scarf.frustumCulled = false; scarf.position.set(-0.05, 1.57, 0.04); body.add(scarf);
  const crates = [0x6f9fb0, 0xc9c2b4, 0xd9a441].map((c, i) => {
    const C = kit().box(0x7a5733, -0.95, 1.02, 0, 0.56, 0.42, 0.62);
    for (const y of [0.86, 1.18]) C.box(0x54391f, -0.95, y, 0, 0.6, 0.05, 0.66);
    C.box(c, -0.95, 1.02, 0, 0.6, 0.18, 0.3).box(c, -0.95, 1.24, 0, 0.3, 0.02, 0.3);
    const m = C.mesh(paint(0.8, 0)); m.visible = false; body.add(m);
    if (i === 2) { const g = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8).translate(-0.95, 1.33, 0), glow(0xffd27a, 3)); m.add(g); }
    return m;
  });
  group.add(body);
  return {
    group, body, tail, crates,
    /** @param {{ dist: number, steer: number, lean: number, speed: number, time: number, air: boolean, squash: number }} o */
    pose(o) {
      for (const w of rears) w.rotation.z = -o.dist / 0.4;
      front.rotation.z = -o.dist / 0.43;
      fork.rotation.y = -o.steer * 0.42;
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
