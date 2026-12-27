// scene.js — a pista à noite em 3D (three.js): asfalto, zebras, placas de
// freada, postes e os carros com faróis e lanternas acesas.
import * as THREE from 'three';
import { STEP } from './track.js';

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
    const a = r < 0.3 ? 1 - (r / 0.3) * 0.55 : Math.max(0, 0.45 * (1 - (r - 0.3) / 0.7));
    px.set([255, 255, 255, Math.round(a * 255)], (y * n + x) * 4);
  }
  const t = new THREE.DataTexture(px, n, n);
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** @param {HTMLCanvasElement} canvas @param {import('./sim.js').Course & { startLine?: number }} course */
export function createScene(canvas, course) {
  const T = course.T;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0d14);
  scene.fog = new THREE.Fog(0x0b0d14, 60, 330);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 600);
  scene.add(new THREE.HemisphereLight(0xaab8e0, 0x1a1c22, 1.5));
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.1);
  sun.position.set(40, 80, 20);
  scene.add(sun);
  const glow = glowTex();

  /** ponto ao lado da pista: s em metros, off > 0 para a direita */
  const side = (/** @type {number} */ s, /** @type {number} */ off) => {
    const p = T.pose(s);
    return { x: p.x - Math.sin(p.a) * off, z: p.y + Math.cos(p.a) * off, a: p.a };
  };

  /** faixa ao longo da pista, entre os afastamentos a e b */
  const ribbon = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ y, /** @type {THREE.Material} */ mat,
    from = 0, to = T.length, /** @type {((k: number) => number) | null} */ color = null) => {
    const pos = [], col = [], c = new THREE.Color();
    for (let s = from, k = 0; s < to; s += STEP, k++) {
      const e = Math.min(to, s + STEP);
      const q = [side(s, a), side(s, b), side(e, a), side(e, b)];
      for (const i of [0, 1, 2, 1, 3, 2]) {
        pos.push(q[i].x, y, q[i].z);
        if (color) { c.set(color(k)); col.push(c.r, c.g, c.b); }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (color) geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    scene.add(m);
    return m;
  };
  const lambert = (/** @type {number} */ color) => new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
  const basic = (/** @type {number} */ color) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });

  // chão
  const xs = T.pts.map((p) => p.x), ys = T.pts.map((p) => p.y);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), lambert(0x14231a));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set((Math.min(...xs) + Math.max(...xs)) / 2, -0.05, (Math.min(...ys) + Math.max(...ys)) / 2);
  scene.add(ground);

  ribbon(-HALF - 3, HALF + 3, 0, lambert(0x3a3c42)); // acostamento
  ribbon(-HALF, HALF, 0.01, lambert(0x2a2d35)); // asfalto
  ribbon(-HALF + 0.3, -HALF + 0.55, 0.02, basic(0xd9dde6));
  ribbon(HALF - 0.55, HALF - 0.3, 0.02, basic(0xd9dde6));
  for (let s = 0; s < T.length; s += 12) ribbon(-0.1, 0.1, 0.02, basic(0x8b90a0), s, s + 5);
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
  scene.add(rail);

  // postes de luz e árvores
  const poles = Math.ceil(T.length / 45);
  const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15, 0.2, 9, 6), lambert(0x6b7280), poles);
  const lamp = new THREE.SpriteMaterial({ map: glow, color: 0xffe9b0, blending: THREE.AdditiveBlending, depthWrite: false });
  const pool = new THREE.MeshBasicMaterial({ map: glow, color: 0xffd98a, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false });
  const poolGeo = new THREE.PlaneGeometry(20, 20).rotateX(-Math.PI / 2);
  for (let i = 0; i < poles; i++) {
    const off = i % 2 ? 13.5 : -13.5, p = side(i * 45, off), q = side(i * 45, off * 0.55);
    o.position.set(p.x, 4.5, p.z); o.rotation.set(0, 0, 0); o.updateMatrix();
    pole.setMatrixAt(i, o.matrix);
    const sp = new THREE.Sprite(lamp);
    sp.position.set(p.x, 9.2, p.z); sp.scale.set(5, 5, 1);
    const l = new THREE.Mesh(poolGeo, pool);
    l.position.set(q.x, 0.04, q.z);
    scene.add(sp, l);
  }
  scene.add(pole);
  const trees = Math.ceil(T.length / 14);
  const tree = new THREE.InstancedMesh(new THREE.ConeGeometry(2.4, 6.5, 7), lambert(0x1f4d33), trees);
  for (let i = 0; i < trees; i++) {
    const off = (i % 2 ? 1 : -1) * (17 + ((i * 7919) % 23)), p = side(i * 14 + ((i * 31) % 9), off);
    const k = 0.7 + ((i * 53) % 10) / 14;
    o.position.set(p.x, 3 * k, p.z); o.scale.set(k, k, k); o.updateMatrix();
    tree.setMatrixAt(i, o.matrix);
  }
  o.scale.set(1, 1, 1);
  scene.add(tree);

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
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.2, HALF * 2 + 4), new THREE.MeshBasicMaterial({ map: check }));
    bar.position.set(p.x, 8, p.z); bar.rotation.y = -p.a;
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

  /** @param {number} color @param {boolean} [ghost] @param {boolean} [wing] carro de corrida: asa traseira */
  function car(color, ghost = false, wing = false) {
    const g = new THREE.Group();
    const paint = new THREE.MeshStandardMaterial({ color, metalness: 0.35, roughness: 0.32, transparent: ghost, opacity: ghost ? 0.35 : 1 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.6, roughness: 0.15, transparent: ghost, opacity: ghost ? 0.3 : 1 });
    // perfil lateral (x = frente), extrudado na largura
    const prof = (/** @type {[number, number][]} */ pts, /** @type {number} */ w, /** @type {THREE.Material} */ mat) => {
      const sh = new THREE.Shape();
      pts.forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
      const geo = new THREE.ExtrudeGeometry(sh, { depth: w - 0.3, bevelEnabled: true, bevelSize: 0.14, bevelThickness: 0.15, bevelSegments: 3 });
      geo.translate(0, 0, -(w - 0.3) / 2);
      const m = new THREE.Mesh(geo, mat);
      g.add(m);
      return m;
    };
    prof([[-1.95, 0.42], [1.95, 0.42], [2.0, 0.72], [1.55, 0.9], [0.75, 1.0], [-1.9, 1.04], [-2.0, 0.75]], 1.78, paint);
    prof([[0.8, 1.0], [0.15, 1.5], [-1.35, 1.52], [-1.85, 1.02]], 1.52, glass);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.08, 1.3), paint);
    roof.position.set(-0.6, 1.64, 0);
    g.add(roof);
    const stripe = new THREE.MeshBasicMaterial({ color: color === 0xf8fafc || color === 0xe5e7eb ? 0xb6ff3b : 0xf8fafc, transparent: ghost, opacity: ghost ? 0.3 : 1 });
    for (const z of [-0.2, 0.2]) {
      const a = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.02, 0.16), stripe);
      a.position.set(-0.6, 1.69, z);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.02, 0.16), stripe);
      b.position.set(1.28, 1.11, z); b.rotation.z = -0.13;
      g.add(a, b);
    }
    if (wing) {
      const dark = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5 });
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 1.75), dark);
      blade.position.set(-1.95, 1.72, 0);
      g.add(blade);
      for (const z of [-0.6, 0.6]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.62, 0.06), dark);
        post.position.set(-1.9, 1.4, z);
        g.add(post);
      }
      const lip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 1.9), dark);
      lip.position.set(2.05, 0.4, 0);
      g.add(lip);
    }
    const tyre = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.8 });
    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 14).rotateX(Math.PI / 2);
    for (const x of [-1.3, 1.3]) for (const z of [-0.86, 0.86]) {
      const w = new THREE.Mesh(wheelGeo, tyre);
      w.position.set(x, 0.36, z);
      g.add(w);
    }
    for (const z of [-0.94, 0.94]) {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.26), paint);
      mirror.position.set(0.55, 1.08, z);
      g.add(mirror);
    }
    /** @type {THREE.Sprite[]} */
    const tails = [];
    if (!ghost) {
      const red = new THREE.MeshBasicMaterial({ color: 0xff3b2f }), white = new THREE.MeshBasicMaterial({ color: 0xfffbe8 });
      for (const z of [-0.58, 0.58]) {
        const t = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.17, 0.46), red);
        t.position.set(-2.14, 0.85, z);
        const h = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.4), white);
        h.position.set(2.13, 0.72, z);
        g.add(t, h);
        const tg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xff2a1a, blending: THREE.AdditiveBlending, depthWrite: false }));
        tg.position.set(-2.25, 0.85, z);
        const hg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xfff3c4, blending: THREE.AdditiveBlending, depthWrite: false }));
        hg.position.set(2.25, 0.75, z); hg.scale.set(1.3, 1.3, 1);
        g.add(tg, hg);
        tails.push(tg);
      }
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(16, 6).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: glow, color: 0xfff3c4, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }));
      beam.position.set(9, 0.06, 0);
      g.add(beam);
    }
    scene.add(g);
    const lean = { roll: 0, pitch: 0 };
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
        g.rotation.set(lean.roll, -p.a + wobble - turn * 0.12, lean.pitch, 'YXZ');
        for (const t of tails) t.scale.setScalar(braking ? 3 : 1.15);
      },
    };
  }

  const cam = { a: T.pose(0).a, pull: 0, fov: 60 };
  const v = new THREE.Vector3();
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
    },
    resize() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      cam.fov = camera.fov = camera.aspect < 1 ? 64 : 55;
      // o painel e os pedais ocupam a parte de baixo: sobe a imagem
      camera.setViewOffset(w, h, 0, h * (camera.aspect < 1 ? 0.1 : 0.05), w, h);
    },
    /** posição na tela de um carro (para a etiqueta) @param {THREE.Object3D} g */
    screen(g) {
      v.set(g.position.x, 2.3, g.position.z).project(camera);
      return { x: (v.x + 1) / 2 * canvas.clientWidth, y: (1 - v.y) / 2 * canvas.clientHeight, ok: v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 };
    },
    render: () => renderer.render(scene, camera),
    dispose() {
      scene.traverse((ob) => {
        const m = /** @type {any} */ (ob);
        m.geometry?.dispose();
        for (const mat of [m.material].flat()) { mat?.map?.dispose(); mat?.dispose(); }
      });
      renderer.dispose();
    },
  };
}
