// sound.js — cavada, chupão, moeda e avisos, tudo gerado na hora.
export function createSound() {
  /** @type {AudioContext | null} */ let ctx = null;
  /** @type {GainNode | null} */ let dig = null;
  /** @type {BiquadFilterNode | null} */ let tone = null;
  let on = true, last = 0;
  const beep = (/** @type {number} */ f, /** @type {number} */ d, /** @type {number} */ at = 0, /** @type {OscillatorType} */ type = 'triangle', vol = 0.08) => {
    if (!ctx || !on) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
    o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + d);
  };
  return {
    start() {
      try {
        ctx = ctx || new AudioContext(); void ctx.resume();
        if (dig) return;
        const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
        tone = ctx.createBiquadFilter(); tone.type = 'bandpass'; dig = ctx.createGain(); dig.gain.value = 0;
        src.connect(tone).connect(dig).connect(ctx.destination); src.start();
      } catch { /* sem áudio */ }
    },
    /** Ruído de cavar (seco) ou de sugar (na água). @param {boolean} active @param {boolean} wet */
    dig(active, wet) {
      if (!ctx || !dig || !tone) return;
      const t = ctx.currentTime;
      tone.frequency.value = wet ? 420 + Math.sin(t * 9) * 160 : 1500 + Math.sin(t * 22) * 700;
      dig.gain.setTargetAtTime(active && on ? (wet ? 0.12 : 0.05) : 0, t, 0.04);
    },
    coin() { if (ctx && ctx.currentTime - last > 0.25) { last = ctx.currentTime; beep(988, 0.08, 0, 'triangle', 0.04); beep(1319, 0.14, 0.06, 'triangle', 0.04); } },
    /** Barranco caindo. @param {number} v m³ */
    slump(v) { const vol = Math.min(0.09, 0.02 + v * 0.006); beep(70, 0.5, 0, 'triangle', vol); beep(52, 0.7, 0.08, 'triangle', vol); },
    buy() { beep(523, 0.1); beep(784, 0.18, 0.09); },
    find() { [659, 784, 988, 1319].forEach((f, i) => beep(f, 0.2, i * 0.09)); },
    alert() { beep(880, 0.12, 0, 'square', 0.04); beep(660, 0.16, 0.14, 'square', 0.04); },
    end() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => beep(f, 0.35, i * 0.16)); },
    toggle() { on = !on; if (!on && dig) dig.gain.value = 0; return on; },
  };
}
