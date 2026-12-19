// sound.js — sons sintetizados (sem arquivos), com o desbloqueio do iPhone.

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
  step: () => tone(90, 0.05, 0.05, 'triangle'),
  note: () => { tone(660, 0.12, 0.12, 'triangle'); tone(990, 0.2, 0.1, 'triangle', 0.1); },
  gear: () => { tone(1200, 0.08, 0.08, 'square'); tone(1600, 0.1, 0.06, 'square', 0.06); },
  key: () => { [700, 900, 1200].forEach((f, i) => tone(f, 0.12, 0.1, 'triangle', i * 0.07)); },
  unlock: () => { tone(300, 0.1, 0.15, 'square'); tone(600, 0.2, 0.1, 'square', 0.1); },
  locked: () => tone(150, 0.15, 0.12, 'square'),
  alert: () => { tone(180, 0.35, 0.18, 'sawtooth', 0, 0.6); tone(240, 0.3, 0.1, 'square', 0.05, 0.7); },
  caught: () => { tone(400, 0.4, 0.2, 'sine', 0, 0.3); tone(200, 0.4, 0.12, 'triangle', 0.15, 0.5); },
  hide: () => tone(220, 0.12, 0.1, 'triangle', 0, 0.7),
  unhide: () => tone(160, 0.12, 0.1, 'triangle', 0, 1.4),
  checkpoint: () => { tone(523, 0.12, 0.1, 'triangle'); tone(784, 0.2, 0.1, 'triangle', 0.1); },
  right: () => { [523, 659, 784].forEach((f, i) => tone(f, 0.2, 0.12, 'triangle', i * 0.08)); },
  wrong: () => { tone(200, 0.18, 0.15, 'square'); tone(150, 0.25, 0.12, 'square', 0.15); },
  click: () => tone(880, 0.04, 0.06, 'square'),
  win: () => { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.3, 0.13, 'triangle', i * 0.11)); },
};

/** @param {string} name */
export function play(name) {
  const f = SFX[name];
  if (f) f();
}
