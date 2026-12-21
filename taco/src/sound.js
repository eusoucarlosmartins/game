// sound.js — sons sintetizados (sem arquivos), com o desbloqueio do iPhone.
// Taco na bola, casinha caindo, vidro quebrando…

/** @type {AudioContext | null} */
let ctx = null;
export const sound = { muted: false };

export function unlock() {
  try {
    const nav = /** @type {any} */ (navigator);
    if (nav.audioSession && nav.audioSession.type !== 'playback') nav.audioSession.type = 'playback';
    if (!ctx) {
      const AC = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    const src = ctx.createBufferSource();
    src.buffer = ctx.createBuffer(1, 1, 22050);
    src.connect(ctx.destination);
    src.start(0);
  } catch { /* sem áudio */ }
}

/** @param {number} f @param {number} dur @param {number} vol @param {OscillatorType} [type] @param {number} [delay] @param {number} [slide] */
function tone(f, dur, vol, type = 'sine', delay = 0, slide = 1) {
  if (sound.muted || !ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (slide !== 1) o.frequency.exponentialRampToValueAtTime(f * slide, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur);
}

/** @type {Record<string, () => void>} */
const SFX = {
  throw: () => tone(500, 0.12, 0.06, 'sine', 0, 1.8),
  hit: () => { tone(900, 0.05, 0.25, 'square'); tone(300, 0.12, 0.15, 'triangle', 0.01, 0.6); },
  perfect: () => { tone(1100, 0.05, 0.25, 'square'); tone(1500, 0.2, 0.12, 'triangle', 0.03); },
  miss: () => tone(200, 0.12, 0.06, 'sine', 0, 0.7),
  bowled: () => { tone(700, 0.05, 0.2, 'square'); tone(400, 0.08, 0.2, 'square', 0.05); tone(250, 0.15, 0.15, 'triangle', 0.1); },
  cross: () => { tone(880, 0.06, 0.14, 'square'); tone(1320, 0.08, 0.1, 'square', 0.05); },
  catch: () => { tone(300, 0.08, 0.2, 'triangle'); tone(500, 0.12, 0.12, 'triangle', 0.06); },
  glass: () => { for (let i = 0; i < 6; i++) tone(2000 + i * 400, 0.08, 0.08, 'square', i * 0.025); },
  splash: () => { tone(200, 0.3, 0.12, 'sawtooth', 0, 0.3); },
  bonus: () => { [660, 880, 1100].forEach((f, i) => tone(f, 0.12, 0.12, 'triangle', i * 0.07)); },
  thud: () => tone(140, 0.06, 0.12, 'triangle'),
  swap: () => { tone(523, 0.15, 0.1, 'triangle'); tone(392, 0.2, 0.1, 'triangle', 0.12); },
  tick: () => tone(1200, 0.02, 0.05, 'square'),
  win: () => { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.3, 0.13, 'triangle', i * 0.11)); },
  click: () => tone(880, 0.04, 0.06, 'square'),
};

/** @param {string} name */
export function play(name) {
  const f = SFX[name];
  if (f) f();
}
