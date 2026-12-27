// sound.js — cavada, chupão, moeda e avisos, tudo gerado na hora.
export function createSound() {
  /** @type {AudioContext | null} */ let ctx = null;
  /** @type {GainNode | null} */ let dig = null;
  /** @type {BiquadFilterNode | null} */ let tone = null;
  /** @type {{ wind: GainNode, hum: GainNode, a: OscillatorNode, b: OscillatorNode, low: BiquadFilterNode, fall: GainNode } | null} */ let air = null;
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
        // vento ao fundo, motor da máquina e areia deslizando
        const c = ctx, band = (/** @type {BiquadFilterType} */ type, /** @type {number} */ f) => { const b = c.createBiquadFilter(), g = c.createGain(); b.type = type; b.frequency.value = f; g.gain.value = 0; src.connect(b).connect(g).connect(c.destination); return g; };
        const low = c.createBiquadFilter(), hum = c.createGain(), a = c.createOscillator(), b = c.createOscillator();
        low.type = 'lowpass'; low.frequency.value = 260; hum.gain.value = 0; a.type = 'sawtooth'; b.type = 'square'; a.frequency.value = 42; b.frequency.value = 21;
        a.connect(low); b.connect(low); low.connect(hum).connect(c.destination); a.start(); b.start();
        air = { wind: band('lowpass', 320), fall: band('lowpass', 620), hum, a, b, low };
      } catch { /* sem áudio */ }
    },
    /** Ruído de cavar (seco) ou de sugar (na água). @param {boolean} active @param {boolean} wet */
    dig(active, wet) {
      if (!ctx || !dig || !tone) return;
      const t = ctx.currentTime;
      tone.frequency.value = wet ? 420 + Math.sin(t * 9) * 160 : 1500 + Math.sin(t * 22) * 700;
      dig.gain.setTargetAtTime(active && on ? (wet ? 0.12 : 0.05) : 0, t, 0.04);
    },
    /** Motor (0 parado, 1 a toda) e vento. @param {number} engine @param {number} size @param {number} wind */
    air(engine, size, wind) {
      if (!ctx || !air) return;
      const t = ctx.currentTime, f = (62 - Math.min(30, size * 4)) * (0.75 + engine * 0.5);
      air.a.frequency.setTargetAtTime(f, t, 0.15); air.b.frequency.setTargetAtTime(f / 2, t, 0.15); air.low.frequency.setTargetAtTime(160 + engine * 260, t, 0.15);
      air.hum.gain.setTargetAtTime(on && engine > 0 ? 0.025 + engine * 0.035 : 0, t, 0.15);
      air.wind.gain.setTargetAtTime(on ? wind * (0.8 + Math.sin(t * 0.6) * 0.25) : 0, t, 0.5);
    },
    coin() { if (ctx && ctx.currentTime - last > 0.25) { last = ctx.currentTime; beep(988, 0.08, 0, 'triangle', 0.04); beep(1319, 0.14, 0.06, 'triangle', 0.04); } },
    /** Barranco caindo. @param {number} v m³ */
    slump(v) { const vol = Math.min(0.09, 0.02 + v * 0.006); beep(52, 0.7, 0.05, 'triangle', vol); if (ctx && air && on) { const t = ctx.currentTime; air.fall.gain.cancelScheduledValues(t); air.fall.gain.setTargetAtTime(vol * 1.6, t, 0.05); air.fall.gain.setTargetAtTime(0, t + 0.35, 0.3); } },
    buy() { beep(523, 0.1); beep(784, 0.18, 0.09); },
    find() { [659, 784, 988, 1319].forEach((f, i) => beep(f, 0.2, i * 0.09)); },
    alert() { beep(880, 0.12, 0, 'square', 0.04); beep(660, 0.16, 0.14, 'square', 0.04); },
    end() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => beep(f, 0.35, i * 0.16)); },
    toggle() { on = !on; if (!on && dig) dig.gain.value = 0; return on; },
  };
}
