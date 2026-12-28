// cena.js — o palco 3D dos jogos: luz, céu, poeira, sombras, acabamento,
// qualidade automática e as peças que se repetem. Cada jogo monta o seu cenário.
import * as THREE from 'three';
import { sky, skyLight, spray, finish } from '../freada/src/effects.js';
import { autoQuality, MAX_Q } from '../freada/src/looks.js';
import { dustyAir, dustCode, NOISE, TAIL } from '../tempestade/src/fx.js';

/**
 * Clima: top/mid/low (céu), hill (morros ao longe), fog e far (poeira: cor e densidade),
 * sun e sunK (luz), amb (luz do céu), env (reflexos), expo (claridade), tint/shade/sat (cor final).
 * @typedef {{ top: number, mid: number, low: number, hill: number, fog: number, far: number, sun: number, sunK: number, amb: number, env: number, expo: number, tint: number[], shade: number[], sat: number, night: boolean, snow: boolean }} Look
 */
/** @param {Partial<Look>} l @returns {Look} */
export const look = (l) => ({ top: 0x5d8fc0, mid: 0xe2cba8, low: 0xffcf90, hill: 0x8f8f6c, fog: 0xd9c09a, far: 0.003, sun: 0xffd6a4, sunK: 3.6, amb: 1.2, env: 0.75, expo: 1.2, tint: [1.04, 1, 0.95], shade: [0.95, 0.99, 1.07], sat: 1.14, night: false, snow: false, ...l });

// ---- escolha de imagem guardada por jogo: -1 automática, 0 a 2, e 9 = desenho clássico ----
const NAMES = { '-1': 'automática', 0: 'leve', 1: 'média', 2: 'completa', 9: 'clássica' };
/** @param {string} key */
export function picture(key) {
  let v = -1;
  try { const s = Number(localStorage.getItem(key) ?? -1); if ([0, 1, 2, 9].includes(s)) v = s; } catch { /* sem acesso */ }
  return {
    get value() { return v; },
    get name() { return `🖼️ Imagem: ${NAMES[/** @type {keyof typeof NAMES} */ (v)]}`; },
    /** Próxima opção; ligar ou desligar o clássico recarrega a página. @param {(v: number) => void} apply */
    next(apply) {
      const was = v; v = v === -1 ? 0 : v === 2 ? 9 : v === 9 ? -1 : v + 1;
      try { localStorage.setItem(key, String(v)); } catch { /* sem espaço */ }
      if (was === 9 || v === 9) location.reload(); else apply(v);
    },
  };
}
/** Tela 3D por baixo da tela de desenho (que fica transparente, com os textos e o toque). @param {HTMLCanvasElement} over */
export function under(over) {
  const cv = document.createElement('canvas'); cv.className = 'cena3d'; cv.setAttribute('aria-hidden', 'true');
  Object.assign(cv.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', display: 'block', pointerEvents: 'none' });
  over.before(cv); return cv;
}

/** @param {HTMLCanvasElement} canvas @param {{ sun: [number, number, number], quality: number, far?: number, glow?: number }} opt */
export function stage(canvas, opt) {
  let q = opt.quality < 0 ? MAX_Q : Math.min(MAX_Q, opt.quality), auto = opt.quality < 0 ? autoQuality(MAX_Q) : null, W = 1, H = 1, L = look({}), dim = 1, mark = -1;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1, 0.2, opt.far || 1100), time = { value: 0 }, den = { value: 0.003 }, sunDir = new THREE.Vector3(...opt.sun).normalize();
  dustyAir(sunDir, opt.glow ?? 0xffd09a);
  const fog = new THREE.Fog(0xffffff, den.value, 1); scene.fog = fog;
  const sun = new THREE.DirectionalLight(0xffffff, 3.6), hemi = new THREE.HemisphereLight(0xbcd0e6, 0xa07c54, 1.2);
  sun.shadow.bias = -0.0008; sun.shadow.radius = 2.5; sun.shadow.mapSize.set(2048, 2048);
  scene.add(sun, sun.target, hemi);
  const post = finish(renderer, /** @type {any} */ (L)), dust = spray(320); scene.add(dust.mesh);
  /** @type {THREE.Mesh | null} */ let dome = null;
  /** @type {THREE.WebGLRenderTarget | null} */ let env = null;
  /** @type {{ m: THREE.Mesh, rich: THREE.Material, plain: THREE.Material }[]} */
  let floors = [];
  const quality = () => {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, [1, 1.4, 1.8][q])); renderer.setSize(W, H, false);
    post.size(Math.round(W * renderer.getPixelRatio()), Math.round(H * renderer.getPixelRatio()));
    renderer.shadowMap.enabled = sun.castShadow = q > 0; dust.mat.uniforms.px.value = H * renderer.getPixelRatio();
    for (const f of floors) f.m.material = q ? f.rich : f.plain;
  };
  return {
    renderer, scene, camera, sun, sunDir, hemi, time, den, dust, post,
    get quality() { return q; },
    /** @param {number} v -1 = automática */
    setQuality(v) { auto = v < 0 ? autoQuality(MAX_Q) : null; q = v < 0 ? MAX_Q : Math.min(v, MAX_Q); quality(); },
    /** @param {number} w @param {number} h */
    resize(w, h) { W = w; H = h; quality(); camera.aspect = w / h; camera.updateProjectionMatrix(); },
    /** @param {Look} l */
    setLook(l) {
      L = l; if (dome) { scene.remove(dome); dome.geometry.dispose(); /** @type {THREE.Material} */ (dome.material).dispose(); env?.dispose(); }
      dome = sky(/** @type {any} */ (l), sunDir); env = skyLight(renderer, dome); scene.add(dome);
      scene.environment = env.texture; scene.environmentIntensity = l.env; fog.color.set(l.fog); den.value = fog.near = l.far;
      sun.color.set(l.sun); sun.intensity = l.sunK; hemi.intensity = l.amb; renderer.toneMappingExposure = l.expo;
      post.u.tint.value.set(...l.tint); post.u.shade.value.set(...l.shade); post.u.sat.value = l.sat;
    },
    /** Passa aos poucos de uma luz para outra, sem refazer o céu. @param {ReturnType<typeof look>} a @param {ReturnType<typeof look>} b @param {number} k @param {number} [warm] luz rasante do fim de tarde, 0 a 1 */
    blend(a, b, k, warm = 0) {
      const m = (/** @type {number} */ p, /** @type {number} */ r) => p + (r - p) * k;
      L = { ...a, sunK: m(a.sunK, b.sunK) }; den.value = fog.near = m(a.far, b.far);
      fog.color.set(a.fog).lerp(new THREE.Color(b.fog), k); sun.color.set(a.sun).lerp(new THREE.Color(b.sun), k).lerp(new THREE.Color(0xff9a4a), warm * 0.55);
      scene.environmentIntensity = m(a.env, b.env); hemi.intensity = m(a.amb, b.amb); renderer.toneMappingExposure = m(a.expo, b.expo);
      post.u.tint.value.set(...a.tint).lerp(new THREE.Vector3(...b.tint), k); post.u.shade.value.set(...a.shade).lerp(new THREE.Vector3(...b.shade), k); post.u.sat.value = m(a.sat, b.sat);
    },
    /** Escurece e enche o ar de poeira (chuva, tempestade). @param {number} v 1 = normal */
    dim(v) { dim = v; },
    /** Chão: material completo, ou simples na qualidade leve. @param {THREE.Mesh} m */
    floor(m) { const r = /** @type {THREE.MeshStandardMaterial} */ (m.material), plain = new THREE.MeshLambertMaterial({ map: r.map, color: r.color, vertexColors: r.vertexColors, polygonOffset: r.polygonOffset, polygonOffsetFactor: r.polygonOffsetFactor, polygonOffsetUnits: r.polygonOffsetUnits, transparent: r.transparent, opacity: r.opacity }); floors.push({ m, rich: r, plain }); m.material = q ? r : plain; m.receiveShadow = true; return m; },
    /** Esquece os chãos do cenário anterior. */
    clearFloors() { for (const f of floors) f.plain.dispose(); floors = []; },
    /** Ponto da tela → ponto no plano de altura y. @param {number} px @param {number} py @param {number} y */
    ground(px, py, y) {
      const d = new THREE.Vector3((px / W) * 2 - 1, 1 - (py / H) * 2, 0.5).unproject(camera).sub(camera.position).normalize(), t = d.y < -0.02 ? (y - camera.position.y) / d.y : 400;
      return { x: camera.position.x + d.x * t, z: camera.position.z + d.z * t };
    },
    /** Ponto do mundo → tela. @param {number} x @param {number} y @param {number} z */
    toScreen(x, y, z) { const v = new THREE.Vector3(x, y, z).project(camera); return { x: (v.x + 1) * W / 2, y: (1 - v.y) * H / 2, front: v.z < 1 }; },
    /** Desenha. A sombra cobre `ext` metros em volta do ponto olhado. @param {number} dt @param {THREE.Vector3} at @param {number} ext */
    draw(dt, at, ext) {
      if (auto && document.visibilityState === 'visible' && auto.frame(dt)) { q = auto.level; quality(); }
      time.value += dt; dust.update(dt);
      const k = Math.min(1, dt * 2); sun.intensity += (L.sunK * dim - sun.intensity) * k; fog.near = den.value;
      if (dome) dome.position.copy(camera.position);
      if (ext !== mark) { mark = ext; Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: ext * 6 + 60 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.normalBias = ext / 700; }
      const cs = ext / 20; sun.target.position.set(Math.round(at.x / cs) * cs, at.y, Math.round(at.z / cs) * cs); sun.position.copy(sun.target.position).addScaledVector(sunDir, ext * 3 + 20);
      if (q === 2) post.render(scene, camera); else renderer.render(scene, camera);
    },
  };
}
/** @typedef {ReturnType<typeof stage>} Stage */

const dummy = new THREE.Object3D(), tone = new THREE.Color();
/** Muitas cópias de um modelo. @param {THREE.BufferGeometry} g @param {THREE.Material} mat @param {{ x: number, y?: number, z: number, a?: number, k?: number, sy?: number, c?: number | string }[]} list @param {boolean} [cast] */
export function many(g, mat, list, cast = true) {
  const m = new THREE.InstancedMesh(g, mat, Math.max(1, list.length)); m.count = list.length;
  list.forEach((p, i) => { dummy.position.set(p.x, p.y ?? 0, p.z); dummy.rotation.set(0, p.a || 0, 0); dummy.scale.set(p.k || 1, (p.k || 1) * (p.sy || 1), p.k || 1); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, tone.set(p.c ?? 0xffffff)); });
  m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; return m;
}
/** Água: cor pela profundidade (atributo depth), ondas, espuma na beira e brilho do sol. @param {Stage} S @param {{ deep: number, shallow: number, sky: number, fog: number }} c @param {number} [size] tamanho das ondas */
export function waterMat(S, c, size = 1) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: S.time, den: S.den, sunD: { value: S.sunDir }, fogC: { value: new THREE.Color(c.fog) }, sunC: { value: S.sun.color }, deep: { value: new THREE.Color(c.deep) }, shallow: { value: new THREE.Color(c.shallow) }, skyC: { value: new THREE.Color(c.sky) }, size: { value: size } },
    vertexShader: 'attribute float depth; varying float vD; varying vec3 w; void main(){ vD = depth; vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `varying float vD; varying vec3 w; uniform float time, den, size; uniform vec3 sunD, fogC, sunC, deep, shallow, skyC; ${NOISE} ${dustCode()}
      float wave(vec2 p){ return vn(p * .35 + time * vec2(.4, .25)) + vn(p * 1.1 - time * vec2(.35, .6)) * .4 + vn(p * 3.2 + time * .9) * .13; }
      void main(){
        if (vD < 0.) discard;
        vec3 v = w - cameraPosition; float dist = length(v); vec2 g = w.xz / size; float e = .08 + dist * .002, k = 1. / (1. + dist * .006), h = wave(g);
        vec3 n = normalize(vec3((h - wave(g + vec2(e, 0.))) / e * .2 * k, 1., (h - wave(g + vec2(0., e))) / e * .2 * k)), V = v / dist, r = reflect(V, n);
        float f = .03 + .97 * pow(1. - clamp(dot(-V, n), 0., 1.), 5.), s = clamp(dot(r, sunD), 0., 1.);
        vec3 c = mix(shallow, deep, 1. - exp(-vD * .42 / size)) * (.8 + .18 * h);
        c = mix(c, skyC, clamp(f * 1.1 + .06, 0., 1.)) + sunC * (pow(s, 180.) * 4. + pow(s, 20.) * .18);
        float foam = smoothstep(.55, .0, vD / size + sin(time * 1.1 + g.x * .3 + g.y * .2) * .12 + (vn(g * 1.6 + time * .4) - .5) * .5);
        c = mix(c, vec3(.92, .9, .82), foam * .6);
        gl_FragColor = vec4(dusty(c, v, fogC, den), mix(smoothstep(0., 1.3, vD / size) * .5 + .42, 1., f) * smoothstep(0., .12, vD / size));${TAIL}`,
  });
}
/** Desenho ou emoji numa textura. @param {number} n @param {(c: CanvasRenderingContext2D) => void} paint */
export function drawn(n, paint) {
  const cv = document.createElement('canvas'); cv.width = cv.height = n; paint(/** @type {CanvasRenderingContext2D} */ (cv.getContext('2d')));
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export const smooth = (/** @type {number} */ t) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

/**
 * Chão do cenário: malha fina no miolo, larga até o horizonte, com a cor de cada ponto.
 * @param {Stage} S @param {{ x0: number, x1: number, z0: number, z1: number, step?: number, H: (x: number, z: number) => number, paint: (x: number, z: number, y: number, c: THREE.Color) => void, mat: THREE.MeshStandardMaterial }} o
 */
export function land(S, o) {
  const st = o.step || 0.6, axis = (/** @type {number} */ a, /** @type {number} */ b) => { const out = [], n = Math.ceil((b - a) / st); for (let i = 14; i > 0; i--) out.push(a - 2 * i - 1.4 * i * i); for (let i = 0; i <= n; i++) out.push(a + ((b - a) * i) / n); for (let i = 1; i <= 14; i++) out.push(b + 2 * i + 1.4 * i * i); return out; };
  const X = axis(o.x0, o.x1), Z = axis(o.z0, o.z1), P = [], U = [], C = [], I = [], c = new THREE.Color();
  Z.forEach((z, j) => X.forEach((x, i) => { const y = o.H(x, z); P.push(x, y, z); U.push(x, z); o.paint(x, z, y, c); C.push(c.r, c.g, c.b); if (i < X.length - 1 && j < Z.length - 1) { const k = j * X.length + i; I.push(k, k + X.length, k + 1, k + 1, k + X.length, k + X.length + 1); } }));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
  o.mat.vertexColors = true; const m = S.floor(new THREE.Mesh(g, o.mat)); m.frustumCulled = false; return m;
}
/** Desenho no chão (giz, linhas), pintado numa imagem. @param {number} w @param {number} d @param {number} px pontos por metro @param {(c: CanvasRenderingContext2D) => void} draw em metros, com o centro em 0 @param {number} [up] */
export function decal(w, d, px, draw, up = 0.02) {
  const cv = document.createElement('canvas'); cv.width = Math.round(w * px); cv.height = Math.round(d * px); const c = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d')); c.setTransform(px, 0, 0, px, cv.width / 2, cv.height / 2); draw(c);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })); m.position.y = up; m.receiveShadow = true; m.renderOrder = 1; return m;
}
/** Apaga um cenário inteiro. @param {THREE.Object3D} g @param {Map<string, THREE.BufferGeometry>} [keep] modelos que continuam */
export function wipe(g, keep) { const k = new Set(keep?.values()); g.removeFromParent(); g.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); if (o instanceof THREE.Mesh && !k.has(o.geometry)) o.geometry.dispose(); }); }
