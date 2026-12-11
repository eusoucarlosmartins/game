// audio.js — sons sintetizados com Web Audio (nenhum arquivo para baixar).

/** @type {AudioContext | null} */
let ctx = null;
export const audio = { muted: false };

export function unlockAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  } catch { /* sem áudio */ }
}

/** @param {number} freq @param {number} dur @param {number} vol @param {OscillatorType} [type] @param {number} [delay] */
function tone(freq, dur, vol, type = 'sine', delay = 0) {
  if (audio.muted) return;
  unlockAudio();
  if (!ctx) return;
  try {
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (type === 'sine') osc.frequency.exponentialRampToValueAtTime(freq * 1.32, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur);
  } catch { /* contexto fechado */ }
}

/** @type {Record<string, () => void>} */
const SOUNDS = {
  road: () => tone(580, 0.06, 0.06),
  bridge: () => tone(460, 0.06, 0.06),
  avenue: () => tone(700, 0.07, 0.06),
  junction: () => tone(680, 0.1, 0.07),
  motorway: () => tone(780, 0.14, 0.08),
  erase: () => tone(270, 0.08, 0.06),
  click: () => tone(620, 0.06, 0.06),
  spawn: () => tone(400, 0.12, 0.05),
  work: () => tone(540, 0.06, 0.03),
  sale: () => { tone(660, 0.07, 0.04); tone(880, 0.09, 0.04, 'sine', 0.05); },
  cargo: () => { tone(320, 0.09, 0.05); tone(480, 0.11, 0.05, 'sine', 0.065); },
  levelup: () => { tone(523, 0.1, 0.07); tone(659, 0.1, 0.07, 'sine', 0.08); tone(1046, 0.18, 0.08, 'sine', 0.16); },
  horn: () => tone(145, 0.22, 0.03, 'sawtooth'),
  week: () => { tone(440, 0.12, 0.06); tone(554, 0.12, 0.06, 'sine', 0.1); tone(659, 0.2, 0.08, 'sine', 0.2); },
  alert: () => tone(210, 0.22, 0.07),
};

/** @param {string} name */
export function play(name) {
  const fn = SOUNDS[name];
  if (fn) fn();
}
