// sound.js — sons sintetizados (sem arquivos), com o desbloqueio do iPhone.
// Plástico e metal da tampinha no chão.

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
  flick: () => { tone(1400, 0.03, 0.2, 'square'); tone(500, 0.06, 0.12, 'triangle', 0.01, 0.6); },
  hit: () => { tone(1800, 0.03, 0.18, 'square'); tone(900, 0.05, 0.1, 'square', 0.02); },
  stone: () => tone(300, 0.08, 0.15, 'triangle', 0, 0.7),
  out: () => { tone(220, 0.15, 0.15, 'sawtooth', 0, 0.6); tone(160, 0.2, 0.1, 'square', 0.12); },
  back: () => tone(600, 0.1, 0.08, 'sine', 0, 0.5),
  tick: () => tone(1200, 0.02, 0.05, 'square'),
  power: () => tone(700, 0.06, 0.1, 'triangle'),
  perfect: () => { tone(880, 0.1, 0.12, 'triangle'); tone(1320, 0.15, 0.1, 'triangle', 0.08); },
  turn: () => tone(520, 0.08, 0.06, 'triangle'),
  finish: () => { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.3, 0.13, 'triangle', i * 0.11)); },
  click: () => tone(880, 0.04, 0.06, 'square'),
};

/** @param {string} name */
export function play(name) {
  const f = SFX[name];
  if (f) f();
}
