// effects.js — os efeitos visuais em three.js usados pela cena: céu, texturas
// calculadas, lago espelhado, marcas de pneu, partículas, facho do farol e o
// acabamento final (desfoque de movimento e correção de cor).
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { noiseMap, normalMap } from './looks.js';

/** @typedef {typeof import('./looks.js').LOOKS['tarde']} Look */
const NOISE_GLSL = `
float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ return vn(p) * .55 + vn(p * 2.1 + 7.) * .28 + vn(p * 4.3 + 3.) * .17; }`;

/** @param {Uint8Array} px @param {number} n @param {boolean} color @param {number} size metros que a textura cobre */
function data(px, n, color, size) {
  const t = new THREE.DataTexture(px, n, n);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.setScalar(1 / size);
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

/**
 * Superfície calculada por ruído: cor, relevo, brilho e sombra das frestas.
 * @param {{ colors: number[], n?: number, size: number, cells: number, bump: number, rough: [number, number], seed: number, grain?: number, ice?: boolean }} o
 */
export function surface({ colors, n = 256, size, cells, bump, rough, seed, grain = 0.35, ice = false }) {
  const big = noiseMap(n, cells, 5, seed), fine = noiseMap(n, n / 4, 2, seed + 50), h = new Float32Array(n * n);
  const a = new THREE.Color(colors[0]), b = new THREE.Color(colors[1]), c = new THREE.Color();
  const px = new Uint8Array(n * n * 4), orm = new Uint8Array(n * n * 4);
  for (let i = 0; i < h.length; i++) {
    const m = Math.min(1, Math.max(0, (big[i] - 0.32) * 2.8)), g = fine[i];
    h[i] = big[i] * 1.2 + g * grain;
    c.copy(a).lerp(b, ice ? m * m : m).multiplyScalar(0.84 + g * 0.32).convertLinearToSRGB();
    px.set([Math.min(255, c.r * 255), Math.min(255, c.g * 255), Math.min(255, c.b * 255), 255], i * 4);
    // gelo: onde a neve falta, a pista brilha
    const r = rough[0] + (rough[1] - rough[0]) * (ice ? Math.min(1, m * 1.6) : g);
    orm.set([Math.round(255 * Math.min(1, 0.55 + g * 0.8)), Math.round(255 * Math.min(1, r)), 0, 255], i * 4);
  }
  const packed = data(orm, n, false, size);
  return new THREE.MeshStandardMaterial({
    map: data(px, n, true, size), normalMap: data(normalMap(h, n, bump), n, false, size),
    roughnessMap: packed, aoMap: packed, roughness: 1, metalness: 0,
  });
}

/** Neve: a luz atravessa e acende por dentro contra o sol, com brilhinhos. @param {THREE.MeshStandardMaterial} mat */
export function glowThrough(mat) {
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE_GLSL}`)
      .replace('#include <opaque_fragment>', `
      #if NUM_DIR_LIGHTS > 0
        vec3 toCam = normalize(vViewPosition), sunV = directionalLights[0].direction;
        float back = pow(max(dot(-toCam, sunV), 0.), 5.);
        outgoingLight += diffuseColor.rgb * directionalLights[0].color * back * .16 + diffuseColor.rgb * vec3(.02, .05, .12);
        #ifdef USE_MAP
          float spark = step(.9965, h2(floor(vMapUv * 900.))) * smoothstep(26., 4., length(vViewPosition));
          outgoingLight += directionalLights[0].color * spark * .5;
        #endif
      #endif
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'neve';
  return mat;
}

/** Céu calculado, com sol muito mais claro que o resto (HDR). @param {Look} L @param {THREE.Vector3} sunDir */
export function sky(L, sunDir) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(L.top) }, mid: { value: new THREE.Color(L.mid) }, low: { value: new THREE.Color(L.low) }, fogC: { value: new THREE.Color(L.fog) },
      hill: { value: new THREE.Color(L.hill) }, sunC: { value: new THREE.Color(L.sun) }, sunD: { value: sunDir }, disc: { value: 1 }, night: { value: L.night ? 1 : 0 },
    },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 top, mid, low, fogC, hill, sunC, sunD; uniform float disc, night; ${NOISE_GLSL}
      void main(){
        vec3 v = normalize(d); float y = max(v.y, 0.), s = max(dot(v, sunD), 0.);
        vec3 c = mix(mid, top, smoothstep(0., .32, y));
        c = mix(c, low, exp(-y * 9.) * (.35 + .65 * pow(s, 2.)));
        float cl = smoothstep(.48, .78, fbm(v.xz / (v.y + .16) * 1.3)) * smoothstep(.02, .2, v.y);
        c = mix(c, mix(low, sunC, .5) * (1. + pow(s, 6.)), cl * mix(.38, .12, night));
        c += sunC * (pow(s, 40.) * .5 + pow(s, 400.) * 1.2) * mix(1., .25, night);
        c += sunC * smoothstep(.99955, .9998, s) * 14. * disc * mix(1., .4, night);
        c += night * step(.9985, h2(floor(v.xz / (v.y + .3) * 160.))) * smoothstep(.05, .3, v.y) * .7;
        float r = .035 + .07 * fbm(normalize(v.xz) * 3.5 + 9.) + .025 * vn(normalize(v.xz) * 19.);
        c = mix(c, mix(hill, fogC, .55 - v.y * 3.), smoothstep(r + .004, r - .004, v.y));
        gl_FragColor = vec4(mix(c, fogC, smoothstep(.02, -.01, v.y)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 20), mat);
  m.frustumCulled = false; m.renderOrder = -50; // por último entre os opacos do fundo: só pinta o que sobrou
  return m;
}

/** Luz do céu para os reflexos dos carros e da pista. @param {THREE.WebGLRenderer} renderer @param {THREE.Mesh} dome */
export function skyLight(renderer, dome) {
  const gen = new THREE.PMREMGenerator(renderer), sc = new THREE.Scene(), mat = /** @type {THREE.ShaderMaterial} */ (dome.material);
  mat.uniforms.disc.value = 0; // o disco do sol viraria manchas; ele já é a luz direta
  sc.add(dome);
  const rt = gen.fromScene(sc, 0, 1, 1000);
  sc.remove(dome);
  mat.uniforms.disc.value = 1;
  gen.dispose();
  return rt;
}

/** Pinheiro com sombra pintada embaixo de cada camada (e neve em cima). @param {Look} L */
export function pine(L) {
  const pos = [], col = [], nor = [], leaf = new THREE.Color(L.leaf), top = new THREE.Color(L.leafTop), bark = new THREE.Color(0x4a3626), c = new THREE.Color(), n = 7;
  const cone = (/** @type {number} */ y0, /** @type {number} */ y1, /** @type {number} */ r, /** @type {THREE.Color} */ from, /** @type {THREE.Color} */ to, /** @type {number} */ dark) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, m = (a + b) / 2, up = r / (y1 - y0);
      for (const [x, y, z, k] of [[Math.cos(a) * r, y0, Math.sin(a) * r, 0], [0, y1, 0, 1], [Math.cos(b) * r, y0, Math.sin(b) * r, 0]]) {
        pos.push(x, y, z); nor.push(Math.cos(m), up, Math.sin(m));
        c.copy(from).lerp(to, k).multiplyScalar(k ? 1 : dark); col.push(c.r, c.g, c.b);
      }
    }
  };
  cone(0, 3, 0.35, bark, bark, 0.5);
  const mix = L.snow ? 0.95 : 0.55;
  cone(1.1, 5, 2.5, leaf, leaf.clone().lerp(top, mix * 0.7), 0.45);
  cone(3.2, 7, 1.95, leaf, leaf.clone().lerp(top, mix * 0.85), 0.55);
  cone(5.3, 9, 1.3, leaf, leaf.clone().lerp(top, mix), 0.7);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** Lago: espelho de verdade (desenha a cena de cabeça para baixo). @param {number} r @param {Look} L @param {number} px */
export function mirror(r, L, px) {
  const m = new Reflector(new THREE.CircleGeometry(r, 40), {
    textureWidth: px, textureHeight: px, multisample: 0, clipBias: 0.003,
    shader: {
      name: 'Lago',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 }, fogC: { value: new THREE.Color(L.fog) }, deep: { value: new THREE.Color(L.snow ? 0x7f9cc0 : 0x16303a) }, fogR: { value: new THREE.Vector2(L.near, L.far) }, ice: { value: L.snow ? 1 : 0 }, rad: { value: r } },
      vertexShader: 'uniform mat4 textureMatrix; varying vec4 u; varying vec3 w, e; varying vec2 l; void main(){ l = position.xy; u = textureMatrix * vec4(position, 1.); vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; e = cameraPosition - w; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 fogC, deep; uniform vec2 fogR; uniform float time, ice, rad; varying vec4 u; varying vec3 w, e; varying vec2 l; ${NOISE_GLSL}
        void main(){
          float n = fbm(w.xz * .7 + time * .25) - .5, edge = rad - length(l) - fbm(w.xz * .35) * 5.;
          if (edge < 0.) discard;
          vec2 q = u.xy / u.w + vec2(n, n * .6) * mix(.022, .008, ice);
          vec3 c = texture2D(tDiffuse, q).rgb;
          float f = pow(1. - clamp(normalize(e).y, 0., 1.), 3.);
          c = mix(deep, c, mix(.45, .92, f));
          c = mix(c, vec3(.85, .92, 1.), ice * smoothstep(.55, .75, fbm(w.xz * .22)) * .55);
          c = mix(c * .6, c, smoothstep(0., 1.4, edge));
          gl_FragColor = vec4(mix(c, fogC, smoothstep(fogR.x, fogR.y, length(e))), 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    },
  });
  m.rotation.x = -Math.PI / 2;
  return m;
}

/** Marcas de pneu: sulcos com relevo que ficam na pista. @param {Look} L */
export function trails(L) {
  const MAX = 700, n = 32, h = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { // fundo do sulco no meio, beirada levantada, desenho da banda
    const u = Math.abs(x / (n - 1) - 0.5) * 2;
    h[y * n + x] = (u < 0.62 ? 0 : u < 0.85 ? 1 : (1 - u) / 0.15) + (u < 0.6 && (y + (x > n / 2 ? x : n - x)) % 8 < 3 ? 0.22 : 0);
  }
  const map = data(normalMap(h, n, 1.6), n, false, 1);
  const pos = new Float32Array(MAX * 12), uv = new Float32Array(MAX * 8), col = new Float32Array(MAX * 16), nor = new Float32Array(MAX * 12), idx = [];
  for (let i = 0; i < MAX; i++) { idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2); for (let k = 0; k < 4; k++) nor[i * 12 + k * 3 + 1] = 1; }
  const g = new THREE.BufferGeometry();
  g.setIndex(idx);
  for (const [k, a, z] of /** @type {[string, Float32Array, number][]} */ ([['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 4]])) g.setAttribute(k, new THREE.BufferAttribute(a, z));
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: L.snow ? 0x7d8ba3 : 0x08080a, normalMap: map, normalScale: new THREE.Vector2(L.snow ? 1.4 : 0.5, L.snow ? 1.4 : 0.5), roughness: L.snow ? 0.55 : 0.85, transparent: true, vertexColors: true, depthWrite: false }));
  mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.receiveShadow = true;
  let head = 0, dirty = false;
  /** @type {Map<object, { x: number, z: number, nx: number, nz: number, a: number, d: number }>} */
  const last = new Map();
  return {
    mesh,
    /** Pneu `key` passou por (x, z). a = força da marca (0 a 1). @param {object} key @param {number} x @param {number} z @param {number} a */
    roll(key, x, z, a) {
      const p = last.get(key);
      if (!p) { last.set(key, { x, z, nx: 0, nz: 0, a: 0, d: 0 }); return; }
      const dx = x - p.x, dz = z - p.z, len = Math.hypot(dx, dz);
      if (len < 0.6) return;
      const w = 0.17, nx = (-dz / len) * w, nz = (dx / len) * w;
      if (len < 6 && (a > 0.02 || p.a > 0.02)) {
        const ox = p.nx || p.nz ? p.nx : nx, oz = p.nx || p.nz ? p.nz : nz, j = head * 12;
        pos.set([p.x - ox, 0.032, p.z - oz, p.x + ox, 0.032, p.z + oz, x - nx, 0.032, z - nz, x + nx, 0.032, z + nz], j);
        uv.set([0, p.d, 1, p.d, 0, p.d + len * 2, 1, p.d + len * 2], head * 8);
        col.set([1, 1, 1, p.a, 1, 1, 1, p.a, 1, 1, 1, a, 1, 1, 1, a], head * 16);
        head = (head + 1) % MAX; dirty = true;
      }
      last.set(key, { x, z, nx, nz, a, d: (p.d + len * 2) % 64 });
    },
    flush() { if (!dirty) return; dirty = false; for (const k of ['position', 'uv', 'color']) g.attributes[k].needsUpdate = true; },
  };
}

/** Neve, fumaça e terra levantadas pelas rodas. @param {number} [max] */
export function spray(max = 260) {
  const pos = new Float32Array(max * 3).fill(-50), look = new Float32Array(max * 2), rgb = new Float32Array(max * 3), vel = new Float32Array(max * 3), life = new Float32Array(max), age = new Float32Array(max).fill(9), size = new Float32Array(max);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('look', new THREE.BufferAttribute(look, 2)); g.setAttribute('rgb', new THREE.BufferAttribute(rgb, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { px: { value: 800 } },
    vertexShader: 'attribute vec2 look; attribute vec3 rgb; uniform float px; varying float a; varying vec3 c; void main(){ a = look.y; c = rgb; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = min(look.x * px / max(-p.z, .5), 160.); }',
    fragmentShader: 'varying float a; varying vec3 c; void main(){ float r = length(gl_PointCoord - .5) * 2.; float k = a * smoothstep(1., .1, r); if (k < .004) discard; gl_FragColor = vec4(c, k);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  });
  const mesh = new THREE.Points(g, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 5;
  let head = 0;
  return {
    mesh, mat,
    /** @param {number} x @param {number} y @param {number} z @param {number[]} v velocidade @param {THREE.Color} c @param {number} sz @param {number} t segundos de vida */
    emit(x, y, z, v, c, sz, t) {
      const i = head; head = (head + 1) % max;
      pos.set([x, y, z], i * 3); vel.set(v, i * 3); rgb.set([c.r, c.g, c.b], i * 3); life[i] = t; age[i] = 0; size[i] = sz;
    },
    /** @param {number} dt */
    update(dt) {
      for (let i = 0; i < max; i++) {
        if (age[i] >= life[i]) { look[i * 2 + 1] = 0; continue; }
        age[i] += dt;
        const k = age[i] / life[i], drag = Math.exp(-dt * 2.2);
        for (let j = 0; j < 3; j++) { vel[i * 3 + j] *= drag; pos[i * 3 + j] += vel[i * 3 + j] * dt; }
        vel[i * 3 + 1] -= 2.4 * dt;
        pos[i * 3 + 1] = Math.max(0.05, pos[i * 3 + 1]);
        look[i * 2] = size[i] * (0.5 + k * 1.6); look[i * 2 + 1] = Math.max(0, 0.5 * (1 - k) * Math.min(1, k * 8));
      }
      for (const k of ['position', 'look', 'rgb']) g.attributes[k].needsUpdate = true;
    },
  };
}

/** Neve caindo em volta da câmera, toda na placa de vídeo. @param {number} [n] */
export function snowfall(n = 420) {
  const g = new THREE.BufferGeometry(), a = new Float32Array(n * 3).map(() => Math.random());
  g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, px: { value: 800 } },
    vertexShader: `uniform float t, px; varying float a; void main(){ vec3 b = vec3(44., 18., 44.);
      vec3 p = position * b + vec3(t * 1.6 + sin(t + position.y * 20.) * .4, -t * (1.6 + position.x), t * .7);
      p = mod(p - cameraPosition, b) - b * .5; a = smoothstep(22., 12., length(p)) * smoothstep(1.5, 4., length(p));
      vec4 v = viewMatrix * vec4(p + cameraPosition, 1.); gl_Position = projectionMatrix * v; gl_PointSize = min(.075 * px / max(-v.z, .5), 9.); }`,
    fragmentShader: 'varying float a; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(.95, .97, 1.), a * .8 * smoothstep(1., .3, r));\n#include <colorspace_fragment>\n}',
  });
  const mesh = new THREE.Points(g, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 6;
  return { mesh, mat };
}

const beamGeo = () => new THREE.CylinderGeometry(0.1, 1.9, 13, 20, 1, true).translate(0, -6.5, 0).rotateZ(Math.PI / 2);
/** Facho do farol visível no ar. @param {number} power */
export function beam(power) {
  return new THREE.Mesh(beamGeo(), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: power } },
    vertexShader: 'varying float d; varying vec3 n, e; void main(){ d = position.x / 13.; vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; e = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying float d; varying vec3 n, e; uniform float k; void main(){ float s = pow(min(abs(dot(normalize(n), normalize(e))), 1.), 1.6); gl_FragColor = vec4(vec3(1., .93, .74) * k * s * pow(clamp(1. - d, 0., 1.), 1.8), 1.); }',
  }));
}

/** Acabamento: a cena vai para uma imagem HDR e sai com desfoque de movimento e cor de cinema. @param {THREE.WebGLRenderer} renderer @param {Look} L */
export function finish(renderer, L) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { t: { value: rt.texture }, speed: { value: 0 }, mid: { value: new THREE.Vector2(0.5, 0.6) }, car: { value: new THREE.Vector2(0.5, 0.4) }, asp: { value: 1 }, tint: { value: new THREE.Vector3(...L.tint) }, shade: { value: new THREE.Vector3(...L.shade) }, sat: { value: L.sat } },
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform sampler2D t; uniform float speed, asp, sat; uniform vec2 mid, car; uniform vec3 tint, shade; varying vec2 u;
      // um ponto inválido (nem número é) viraria uma mancha preta: vira zero
      vec3 ok(vec3 c){ return vec3(c.r >= 0. ? min(c.r, 16.) : 0., c.g >= 0. ? min(c.g, 16.) : 0., c.b >= 0. ? min(c.b, 16.) : 0.); }
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 d = u - mid, q = (u - car) * vec2(asp, 1.);
        float k = speed * smoothstep(.1, .55, length(d * vec2(max(asp, .8), 1.))) * smoothstep(.1, .24, length(q));
        vec3 c = ok(texture2D(t, u).rgb);
        if (k > .004) { float j = h(gl_FragCoord.xy); c = vec3(0.); for (int i = 0; i < 9; i++) c += ok(texture2D(t, u - d * k * (float(i) + j) / 9.).rgb); c /= 9.; }
        float l = dot(c, vec3(.2126, .7152, .0722));
        c = mix(vec3(l), c, sat) * mix(shade, tint, smoothstep(.05, .6, l));
        c *= 1. - .32 * smoothstep(.45, .95, length((u - .5) * vec2(.9, 1.)));
        gl_FragColor = vec4(max(c, vec3(0.)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), sc = new THREE.Scene(), cam = new THREE.Camera();
  quad.frustumCulled = false; sc.add(quad);
  return {
    u: mat.uniforms,
    /** @param {number} w @param {number} h */
    size(w, h) { rt.setSize(w, h); mat.uniforms.asp.value = w / h; },
    /** @param {THREE.Scene} scene @param {THREE.Camera} camera */
    render(scene, camera) { renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.render(sc, cam); },
    dispose() { rt.dispose(); mat.dispose(); quad.geometry.dispose(); },
  };
}
