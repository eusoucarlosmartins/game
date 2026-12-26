// sound.js — ronco do motor, pneu cantando e os bipes da largada (sem arquivos).
export function createSound() {
  /** @type {AudioContext | null} */
  let ctx = null;
  /** @type {OscillatorNode | null} */
  let engine = null;
  /** @type {GainNode | null} */
  let gain = null;
  let on = true;
  /** @type {GainNode | null} */
  let squeal = null;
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
          // pneu cantando: chiado contínuo, com o volume ligado ao escorregão
          const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), data = buf.getChannelData(0);
          for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
          const noise = ctx.createBufferSource(), band = ctx.createBiquadFilter();
          noise.buffer = buf; noise.loop = true;
          band.type = 'bandpass'; band.frequency.value = 1500; band.Q.value = 5;
          squeal = ctx.createGain(); squeal.gain.value = 0;
          noise.connect(band).connect(squeal).connect(ctx.destination);
          noise.start();
        }
      } catch { ctx = null; }
    },
    /** @param {number} rpm giro de 0 a 1 @param {number} throttle 0 a 1 @param {number} [slide] 0 a 1 */
    motor(rpm, throttle, slide = 0) {
      if (!ctx || !engine || !gain) return;
      engine.frequency.setTargetAtTime(42 + rpm * 150, ctx.currentTime, 0.03);
      gain.gain.setTargetAtTime(on ? 0.022 + throttle * 0.045 : 0, ctx.currentTime, 0.06);
      squeal?.gain.setTargetAtTime(on ? Math.min(0.1, slide * 0.1) : 0, ctx.currentTime, 0.05);
    },
    stop() { if (ctx && gain) { gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05); squeal?.gain.setTargetAtTime(0, ctx.currentTime, 0.05); } },
    light: () => beep(440, 0.18),
    go: () => beep(880, 0.5),
    skid: () => beep(1400, 0.6, 'sawtooth', 0.09),
    toggle() { on = !on; if (!on) this.stop(); return on; },
  };
}
