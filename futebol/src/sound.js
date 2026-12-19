// sound.js — sons sintetizados (sem arquivos). Mesmo cuidado do iPhone:
// sessão de reprodução e desbloqueio no primeiro toque.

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
  kick: () => tone(180, 0.12, 0.25, 'triangle', 0, 0.5),
  firekick: () => { tone(140, 0.3, 0.3, 'sawtooth', 0, 0.4); tone(600, 0.25, 0.1, 'square', 0.02, 0.3); },
  wall: () => tone(120, 0.06, 0.08, 'triangle'),
  whistle: () => { tone(2100, 0.12, 0.08, 'square'); tone(2300, 0.18, 0.08, 'square', 0.13); },
  power: () => { tone(500, 0.12, 0.12, 'sine', 0, 2); tone(900, 0.15, 0.1, 'sine', 0.08, 1.5); },
  goal: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 0.14, 'triangle', i * 0.1)); },
  end: () => { [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, 0.14, 'triangle', i * 0.12)); },
  golden: () => { tone(880, 0.2, 0.12, 'square'); tone(1175, 0.3, 0.12, 'square', 0.2); },
};

/** @param {string} name */
export function play(name) {
  const f = SFX[name];
  if (f) f();
}
