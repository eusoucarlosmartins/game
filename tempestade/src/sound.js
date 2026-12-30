// sound.js — motor, pneu, vento, tempestade e música, tudo gerado na hora.
export function createSound(on = true) {
  /** @type {AudioContext | null} */
  let ctx = null;
  /** @type {{ out: GainNode, e1: OscillatorNode, e2: OscillatorNode, eg: GainNode, ef: BiquadFilterNode, wind: GainNode, wf: BiquadFilterNode, rum: GainNode, skid: GainNode } | null} */
  let N = null;
  let next = 0, beat = 0, tension = 0, playing = false;
  /** @param {AudioContext} c */
  function build(c) {
    const out = c.createGain(); out.gain.value = on ? 1 : 0; out.connect(c.destination);
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const hiss = (/** @type {BiquadFilterType} */ type, /** @type {number} */ f, /** @type {number} */ Q) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = buf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = Q; g.gain.value = 0; s.connect(b).connect(g).connect(out); s.start(0, Math.random()); return { b, g }; };
    const e1 = c.createOscillator(), e2 = c.createOscillator(), ef = c.createBiquadFilter(), eg = c.createGain();
    e1.type = 'sawtooth'; e2.type = 'square'; ef.type = 'lowpass'; ef.frequency.value = 400; eg.gain.value = 0;
    e1.connect(ef); e2.connect(ef); ef.connect(eg).connect(out); e1.start(); e2.start();
    const w = hiss('bandpass', 500, 0.7), r = hiss('lowpass', 110, 0.4), k = hiss('bandpass', 1300, 4);
    N = { out, e1, e2, eg, ef, wind: w.g, wf: w.b, rum: r.g, skid: k.g };
  }
  /** @param {number} f @param {number} at @param {number} d @param {number} v @param {OscillatorType} type @param {number} [to] */
  const note = (f, at, d, v, type, to = f) => {
    if (!ctx || !N) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(to, at + d);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(v, at + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, at + d);
    o.connect(g).connect(N.out); o.start(at); o.stop(at + d + 0.02);
  };
  /** Uma música por clima: baixo, notas, passo da melodia, timbre e andamento. */
  const SONGS = {
    tarde: { bass: [55, 55, 65.4, 49], tune: [220, 261.6, 293.7, 329.6, 392, 440], step: 5, tone: 'triangle', beat: 0.15 },
    manha: { bass: [65.4, 49, 55, 43.7], tune: [261.6, 293.7, 329.6, 392, 440, 523.3], step: 1, tone: 'sine', beat: 0.158 },
    nublado: { bass: [49, 58.3, 43.7, 65.4], tune: [196, 233.1, 261.6, 293.7, 349.2, 392], step: 5, tone: 'triangle', beat: 0.162 },
    aurora: { bass: [58.3, 43.7, 49, 65.4], tune: [233.1, 293.7, 349.2, 392, 466.2, 587.3], step: 1, tone: 'sine', beat: 0.155 },
    noite: { bass: [41.2, 41.2, 49, 36.7], tune: [164.8, 196, 220, 246.9, 293.7, 329.6], step: 7, tone: 'sine', beat: 0.17 },
    rubro: { bass: [55, 58.3, 55, 51.9], tune: [220, 233.1, 277.2, 293.7, 329.6, 440], step: 7, tone: 'square', beat: 0.136 },
  };
  let song = SONGS.tarde;
  /** música: tambor e baixo sempre, mais notas quando a tempestade chega perto */
  function music() {
    if (!ctx || !playing) return;
    if (next < ctx.currentTime - 0.3) next = ctx.currentTime + 0.05;
    while (next < ctx.currentTime + 0.2) {
      const b = beat % 16, bar = Math.floor(beat / 16) % 4;
      if (b % 8 === 0 || (tension > 0.5 && b % 4 === 0)) note(110, next, 0.22, 0.16, 'sine', 42);
      if (b % 4 === 2) note(song.bass[bar], next, 0.28, 0.075, 'triangle');
      if (b % 2 === 0 && tension > 0.25) note(song.bass[bar] * 2, next, 0.1, 0.02 + tension * 0.025, 'sawtooth');
      // a melodia respira: a cada oito compassos, dois ficam só com o baixo
      if (Math.floor(beat / 16) % 8 < 6 && (beat * 7) % 11 < 3 + tension * 3) note(song.tune[(beat * song.step + bar * 2 + Math.floor(beat / 64) % 3) % 6], next, 0.32, song.tone === 'square' ? 0.007 : 0.018, /** @type {OscillatorType} */ (song.tone));
      next += song.beat - tension * 0.022; beat++;
    }
  }
  return {
    get on() { return on; },
    start() { try { if (!ctx) { ctx = new AudioContext(); build(ctx); } void ctx.resume(); playing = true; } catch { ctx = null; } },
    /** @param {number} v m/s @param {number} gas @param {number} slip 0 a 1 @param {number} close 0 a 1 @param {boolean} air */
    drive(v, gas, slip, close, air) {
      if (!ctx || !N) return;
      const T = ctx.currentTime, gear = Math.min(3, Math.floor(v / 9)), rpm = air ? 0.95 : 0.25 + ((v - gear * 9) / 9) * 0.55 + gear * 0.07, f = 38 + rpm * 78;
      N.e1.frequency.setTargetAtTime(f, T, 0.05); N.e2.frequency.setTargetAtTime(f * 0.5, T, 0.05); N.ef.frequency.setTargetAtTime(260 + gas * 620 + rpm * 300, T, 0.06);
      N.eg.gain.setTargetAtTime(0.03 + gas * 0.04, T, 0.07); N.skid.gain.setTargetAtTime(air ? 0 : Math.min(0.09, slip * 0.1), T, 0.06);
      N.wind.gain.setTargetAtTime(Math.min(0.14, (v / 36) ** 2 * 0.09 + close * 0.05), T, 0.1); N.wf.frequency.setTargetAtTime(380 + v * 22, T, 0.1); N.rum.gain.setTargetAtTime(0.05 + close * 0.4, T, 0.2);
      tension = close; music();
    },
    /** @param {string} [look] clima da fase */
    mood(look = 'tarde') { song = SONGS[/** @type {keyof typeof SONGS} */ (look)] || SONGS.tarde; },
    quiet() { playing = false; if (ctx && N) for (const g of [N.eg, N.wind, N.rum, N.skid]) g.gain.setTargetAtTime(0, ctx.currentTime, 0.08); },
    /** @param {string} k @param {number} [v] */
    cue(k, v = 5) {
      if (!ctx || !N) return;
      const T = ctx.currentTime, run = (/** @type {number[]} */ fs, step = 0.09, vol = 0.09) => fs.forEach((f, i) => note(f, T + i * step, 0.28, vol, 'triangle'));
      if (k === 'peca') note(1320, T, 0.1, 0.045, 'triangle', 1760); else if (k === 'vento') note(300, T, 0.9, 0.06, 'sine', 620); else if (k === 'pega') run([440, 659]); else if (k === 'entrega') run([523, 659, 784, 1047]); else if (k === 'fim') run([392, 523, 659, 784, 1047, 1319], 0.14, 0.11);
      else if (k === 'turbo') note(180, T, 0.5, 0.08, 'sawtooth', 900); else if (k === 'conta') note(440, T, 0.16, 0.08, 'square'); else if (k === 'vai') note(880, T, 0.4, 0.09, 'square');
      else if (k === 'perdeu') run([330, 247], 0.16); else if (k === 'pego') note(160, T, 1.4, 0.2, 'sawtooth', 35);
      else if (k === 'quebra') { note(300, T, 0.12, 0.12, 'square', 70); note(900, T, 0.06, 0.05, 'sawtooth', 200); } else if (k === 'bate') note(140, T, 0.25, Math.min(0.28, 0.08 + v * 0.015), 'square', 40); else if (k === 'pousa') note(95, T, 0.2, Math.min(0.25, v * 0.025), 'sine', 38); else if (k === 'agua') { note(500, T, 0.5, 0.1, 'sine', 90); note(240, T + 0.05, 0.7, 0.1, 'triangle', 60); }
    },
    toggle() { on = !on; if (ctx && N) N.out.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.03); return on; },
  };
}
