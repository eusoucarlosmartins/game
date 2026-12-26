// sound.js — ronco do motor, pneu cantando e os bipes da largada (sem arquivos).
export function createSound() {
  /** @type {AudioContext | null} */
  let ctx = null;
  /** @type {OscillatorNode | null} */
  let engine = null;
  /** @type {GainNode | null} */
  let gain = null;
  let on = true;
  const beep = (/** @type {number} */ f, /** @type {number} */ d, type = /** @type {OscillatorType} */ ('square'), vol = 0.07) => {
    if (!ctx || !on) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + d);
    o.connect(g).connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + d);
  };
  return {
    start() {
      try {
        ctx = ctx || new AudioContext();
        void ctx.resume();
        if (!engine) {
          engine = ctx.createOscillator(); gain = ctx.createGain();
          const low = ctx.createBiquadFilter();
          low.type = 'lowpass'; low.frequency.value = 600;
          engine.type = 'sawtooth'; gain.gain.value = 0;
          engine.connect(low).connect(gain).connect(ctx.destination);
          engine.start();
        }
      } catch { ctx = null; }
    },
    /** @param {number} kmh @param {boolean} gas */
    motor(kmh, gas) {
      if (!ctx || !engine || !gain) return;
      const gear = [0, 45, 80, 115, 150, 185, 230];
      let g = 1;
      while (g < 6 && kmh > gear[g]) g++;
      const rev = 0.35 + 0.65 * (kmh - gear[g - 1]) / (gear[g] - gear[g - 1]);
      engine.frequency.setTargetAtTime(45 + rev * 120, ctx.currentTime, 0.04);
      gain.gain.setTargetAtTime(on ? (gas ? 0.06 : 0.025) : 0, ctx.currentTime, 0.08);
    },
    stop() { if (ctx && gain) gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05); },
    light: () => beep(440, 0.18),
    go: () => beep(880, 0.5),
    skid: () => beep(1400, 0.6, 'sawtooth', 0.09),
    toggle() { on = !on; if (!on) this.stop(); return on; },
  };
}
