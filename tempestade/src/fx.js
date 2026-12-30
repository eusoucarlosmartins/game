// fx.js — o ar e a água: poeira que acende contra o sol, parede de tempestade,
// mar, poças espelhadas e areia voando.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

const TARDE = {
  snow: false, night: false, top: 0x8d7466, mid: 0xc48a58, low: 0xffb05c, hill: 0xa06a44, fog: 0xba8250,
  sun: 0xffa860, sunAlt: 12, sunAz: 24, tint: [1.07, 1.0, 0.9], shade: [0.95, 0.98, 1.08], sat: 1.1,
  power: 4.4, sky: 0xc9b6b4, soil: 0x7a5232, fill: 0.9, env: 0.85, deep: 0x232c2a, sea: 0xb08058, seaUp: 0x84705f, dark: 0x4a2712, lit: 0xc98247, haze: 0.0062, expo: 1.12, bolt: 0,
};
/** Hora do dia e tempo de cada região. haze: poeira no ar; bolt: relâmpagos. @type {Record<string, typeof TARDE>} */
export const LOOKS = {
  tarde: TARDE,
  manha: { ...TARDE, top: 0x4f8fc4, mid: 0xa9cfe2, low: 0xfbe3bd, hill: 0x9a9a92, fog: 0xc9cdc6, sun: 0xfff0d2, sunAlt: 34, sunAz: 40, tint: [1.03, 1.01, 0.97], shade: [0.94, 0.99, 1.08], power: 4, sky: 0xcfe2f0, soil: 0xa89a80, fill: 1.1, env: 0.8, deep: 0x1f5f6c, sea: 0xa9cfe2, seaUp: 0x6fa3c6, dark: 0x6b4a2c, lit: 0xdcaa70, haze: 0.004, expo: 0.92 },
  nublado: { ...TARDE, top: 0x5d6b74, mid: 0x93a0a4, low: 0xd8cdb8, hill: 0x67727a, fog: 0x98a0a0, sun: 0xffe6c4, sunAlt: 20, tint: [1.02, 1.0, 0.97], shade: [0.92, 0.98, 1.08], sat: 1.02, power: 2.9, sky: 0xc2ced4, soil: 0x6d665a, fill: 1.15, deep: 0x1d3438, sea: 0x93a0a4, seaUp: 0x67777f, dark: 0x40301f, lit: 0xa98556, haze: 0.0058, expo: 1.08 },
  aurora: { ...TARDE, top: 0x4b4f7c, mid: 0xc98a9a, low: 0xffc48a, hill: 0x7b5f78, fog: 0xc49296, sun: 0xffc09a, sunAlt: 9, sunAz: 18, tint: [1.06, 0.99, 0.97], shade: [0.96, 0.95, 1.1], power: 4, sky: 0xc4b2d2, soil: 0x7c5a5a, deep: 0x26304a, sea: 0xc98a9a, seaUp: 0x6a6390, dark: 0x4d2a2a, lit: 0xd28c6a, haze: 0.005 },
  noite: { ...TARDE, night: true, top: 0x0a1024, mid: 0x182440, low: 0x33466a, hill: 0x121a2e, fog: 0x1b2740, sun: 0x9db8ff, sunAlt: 32, sunAz: 34, tint: [0.98, 1.0, 1.06], shade: [0.9, 0.97, 1.16], sat: 1.02, power: 2.6, sky: 0x51689a, soil: 0x2a2a34, fill: 2.1, env: 0.8, deep: 0x08131f, sea: 0x182440, seaUp: 0x0e1830, dark: 0x120e14, lit: 0x4d4350, haze: 0.0056, expo: 1.5, bolt: 1 },
  rubro: { ...TARDE, top: 0x3a1c1c, mid: 0x9a3f26, low: 0xff7a34, hill: 0x5c281c, fog: 0x8c3f26, sun: 0xff7a40, sunAlt: 8, sunAz: 20, tint: [1.12, 0.96, 0.88], shade: [1.0, 0.95, 1.06], power: 4.6, sky: 0xb08078, soil: 0x7c4630, fill: 1.7, deep: 0x1d1614, sea: 0x9a3f26, seaUp: 0x4f2a26, dark: 0x2a100a, lit: 0xb0502a, haze: 0.0078, expo: 1.32, bolt: 0.6 },
};
/** O clima em uso. */
export let LOOK = TARDE;
/** @param {string} [k] */
export function setLook(k) { LOOK = LOOKS[k || 'tarde'] || TARDE; }
export const NOISE = `
float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ return vn(p) * .5 + vn(p * 2.1 + 7.) * .27 + vn(p * 4.3 + 3.) * .15 + vn(p * 8.7 + 1.) * .08; }`;

/** poeira no ar: mais densa perto do chão, e dourada na direção do sol */
let DUST = '';
/** Troca a neblina padrão do three.js pela poeira (vale para todos os materiais). @param {THREE.Vector3} sun @param {number} [glow] cor da poeira contra o sol */
export function dustyAir(sun, glow = LOOK.sun) {
  const c = new THREE.Color(glow);
  DUST = `vec3 dusty(vec3 col, vec3 v, vec3 fogC, float den){
    float d = length(v); vec3 n = v / max(d, .001);
    float y = cameraPosition.y + v.y * .6, k = 1. - exp(-pow(d * den * mix(1., .4, smoothstep(2., 45., y)), 1.4));
    float s = max(dot(n, vec3(${sun.x.toFixed(4)}, ${sun.y.toFixed(4)}, ${sun.z.toFixed(4)})), 0.);
    return mix(col, mix(fogC, vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)}) * 1.25, pow(s, 5.) * .75), k); }`;
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogV;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vFogV = mvPosition.xyz;\n#endif';
  C.fog_pars_fragment = `#ifdef USE_FOG\n uniform vec3 fogColor; uniform float fogNear; uniform float fogFar; varying vec3 vFogV;\n${DUST}\n#endif`;
  C.fog_fragment = '#ifdef USE_FOG\n gl_FragColor.rgb = dusty(gl_FragColor.rgb, (vec4(vFogV, 0.) * viewMatrix).xyz, fogColor, fogNear);\n#endif';
}
/** A função `dusty` em GLSL, para outros efeitos (chame dustyAir antes). */
export const dustCode = () => DUST;
export const TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';

/** Mar com ondinhas e o brilho do sol na água. @param {THREE.Vector3} sun @param {{ value: number }} time @param {{ value: number }} den */
export function sea(sun, time, den) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { time, den, sunD: { value: sun }, fogC: { value: new THREE.Color(LOOK.fog) }, sunC: { value: new THREE.Color(LOOK.sun) }, deep: { value: new THREE.Color(LOOK.deep) }, sky: { value: new THREE.Color(LOOK.sea) }, up: { value: new THREE.Color(LOOK.seaUp) } },
    vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `varying vec3 w; uniform float time, den; uniform vec3 sunD, fogC, sunC, deep, sky, up; ${NOISE} ${DUST}
      float wave(vec2 p){ return vn(p * .22 + time * vec2(.35, .2)) * 1.3 + vn(p * .7 - time * vec2(.3, .55)) * .5 + vn(p * 2.3 + time * .9) * .16; }
      void main(){
        vec3 v = w - cameraPosition; float d = length(v), e = .06 + d * .004, k = 1. / (1. + d * .012);
        float h = wave(w.xz); vec3 n = normalize(vec3((h - wave(w.xz + vec2(e, 0.))) / e * .42 * k, 1., (h - wave(w.xz + vec2(0., e))) / e * .42 * k));
        vec3 V = v / d, r = reflect(V, n); float f = .04 + .96 * pow(1. - clamp(dot(-V, n), 0., 1.), 5.);
        float s = clamp(dot(r, sunD), 0., 1.);
        vec3 c = mix(deep * (.7 + h * .35), mix(sky, up, smoothstep(.05, .6, r.y)), clamp(f, 0., 1.));
        c += sunC * (pow(s, 260.) * 7. + pow(s, 24.) * .35);
        c = mix(c, vec3(.75, .62, .5), smoothstep(1.62, 1.8, h) * .35 * k);
        gl_FragColor = vec4(dusty(c, v, fogC, den), 1.);${TAIL}`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), mat);
  m.frustumCulled = false; m.renderOrder = -60;
  return m;
}

/** Poças: espelho de verdade, só onde a mancha de água está. @param {THREE.BufferGeometry} flat geometria no plano XY @param {{ value: number }} time @param {{ value: number }} den */
export function puddles(flat, time, den) {
  const m = new Reflector(flat, {
    textureWidth: 512, textureHeight: 512, multisample: 0, clipBias: 0.01,
    shader: {
      name: 'Poça', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 }, den: { value: 0 }, fogC: { value: new THREE.Color(LOOK.fog) } },
      vertexShader: 'uniform mat4 textureMatrix; varying vec4 u; varying vec3 w; void main(){ u = textureMatrix * vec4(position, 1.); vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float time, den; uniform vec3 fogC; varying vec4 u; varying vec3 w; ${NOISE} ${DUST}
        void main(){
          float a = smoothstep(.5, .58, fbm(w.xz * .16)); if (a < .02) discard;
          float n = vn(w.xz * 3. + time * 1.5) - .5; vec3 v = w - cameraPosition;
          vec3 c = texture2D(tDiffuse, u.xy / u.w + n * .006).rgb; float f = pow(1. - clamp(-normalize(v).y, 0., 1.), 2.2);
          gl_FragColor = vec4(dusty(c * .92, v, fogC, den), a * mix(.3, .94, f));${TAIL}`,
    },
  });
  const mat = /** @type {THREE.ShaderMaterial} */ (m.material);
  mat.transparent = true; mat.depthWrite = false; mat.polygonOffset = true; mat.polygonOffsetFactor = mat.polygonOffsetUnits = -4;
  mat.uniforms.time = time; mat.uniforms.den = den;
  m.rotation.x = -Math.PI / 2; m.frustumCulled = false; m.renderOrder = 1;
  return m;
}

/** A tempestade: uma muralha de areia em arco, atrás e à esquerda. @param {THREE.Vector3} sun @param {{ value: number }} time */
export function stormWall(sun, time) {
  const g = new THREE.CylinderGeometry(1, 1, 1, 60, 1, true).translate(0, 0.5, 0), group = new THREE.Group(), mats = [];
  for (const [k, seed] of [[1.22, 3], [1, 0]]) {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { time, seed: { value: seed }, near: { value: 0 }, dark: { value: new THREE.Color(LOOK.dark) }, lit: { value: new THREE.Color(LOOK.lit) }, fogC: { value: new THREE.Color(LOOK.fog) }, sunD: { value: sun } },
      vertexShader: 'varying vec3 l, w; void main(){ l = position; vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `varying vec3 l, w; uniform float time, seed, near; uniform vec3 dark, lit, fogC, sunD; ${NOISE}
        void main(){
          float a = atan(l.z, l.x) - 3.69; a = atan(sin(a), cos(a)); // 0 = bem atrás; a emenda cai na parte aberta
          float turn = a * 4.; vec2 p = vec2(turn + seed, l.y * 2.2 - time * .06);
          vec2 q = vec2(fbm(p * .9 + time * .04), fbm(p * .9 + 5. - time * .05)) * .7;
          vec2 g = p * 1.5 + q + vec2(time * .09, 0.);
          float n = fbm(g), n2 = fbm(g + vec2(.16, .2));
          float top = .62 + .34 * fbm(vec2(turn * .7 + seed, time * .05)), cov = smoothstep(top, top - .3, l.y - (n - .5) * .5);
          // a frente e a direita ficam abertas: é por lá que se foge
          float open = 1. - smoothstep(1.35, 2.15, abs(a));
          vec3 c = mix(dark, lit, clamp(.26 + (n - n2) * 1.9 + (n - .45) * 1.2 + l.y * .3, 0., 1.));
          c = mix(c, fogC * .8, .3 * smoothstep(.25, 0., l.y));
          gl_FragColor = vec4(c, cov * open * .98);${TAIL}`,
    });
    const m = new THREE.Mesh(g, mat);
    m.scale.set(k, k, k); m.frustumCulled = false; m.renderOrder = 3; group.add(m); mats.push(mat);
  }
  return group;
}

/** Areia riscando o ar. power: 0 a 1. @param {number} n */
export function sandblow(n) {
  const a = new Float32Array(n * 6), e = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); a.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('end', new THREE.BufferAttribute(e, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, power: { value: 0 }, wind: { value: new THREE.Vector3(1, 0, 0) } },
    vertexShader: `attribute float end; uniform float t, power; uniform vec3 wind; varying float a; void main(){ vec3 b = vec3(36., 9., 36.);
      vec3 p = position * b + wind * t * (15. + position.y * 14.) + vec3(0., sin(t * 2. + position.x * 40.) * .5, 0.);
      p = mod(p - cameraPosition, b) - b * .5; a = smoothstep(18., 9., length(p)) * smoothstep(1., 3., length(p)) * step(position.z, .25 + power * .75) * (.12 + power * .4);
      p += wind * end * (.35 + power * .9); gl_Position = projectionMatrix * viewMatrix * vec4(p + cameraPosition, 1.); }`,
    fragmentShader: `varying float a; void main(){ gl_FragColor = vec4(1., .78, .52, a);${TAIL}`,
  });
  const m = new THREE.LineSegments(g, mat);
  m.frustumCulled = false; m.renderOrder = 6;
  return { mesh: m, u: mat.uniforms };
}

/** Coluna de luz que marca onde pegar ou entregar. @param {{ value: number }} time */
export function marker(time) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { time, c: { value: new THREE.Color(0x59e0ff) } },
    vertexShader: 'varying vec3 l; void main(){ l = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 l; uniform float time; uniform vec3 c; void main(){ float y = l.y; float b = pow(1. - y, 2.4) * (.35 + .25 * sin(y * 40. - time * 5.)) + smoothstep(.02, 0., y) * 1.4; gl_FragColor = vec4(c * b, 1.);${TAIL}`,
  });
  return new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0), mat);
}
