// audio.js — sons sintetizados com Web Audio (nenhum arquivo para baixar).
//
// iPhone/iPad: o Safari trata Web Audio como som "ambiente" — com a chave do
// modo silencioso ligada, fica mudo — e suspende o áudio quando o app vai para
// segundo plano. Por isso: pedimos a sessão de áudio de "reprodução", tocamos um
// silêncio no primeiro toque (o desbloqueio) e retomamos o áudio a cada toque se
// ele tiver sido interrompido.

/** @type {AudioContext | null} */
let ctx = null;
/** @type {GainNode | null} */
let master = null;
export const audio = { muted: false };

const VOLUME = 1.6; // os tons são baixinhos; no alto-falante do celular precisam de reforço

export function unlockAudio() {
  try {
    const nav = /** @type {any} */ (navigator);
    // Safari 16.4+: toca mesmo com o iPhone no silencioso, como um app de música/jogo
    if (nav.audioSession && nav.audioSession.type !== 'playback') nav.audioSession.type = 'playback';
    if (!ctx) {
      const AC = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = VOLUME;
      master.connect(ctx.destination);
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    // um sample de silêncio dentro do gesto destrava o áudio no iOS
    const buf = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0);
  } catch { /* sem áudio */ }
}

/** Retoma o áudio no próximo toque/tecla sempre que ele não estiver tocando. */
export function keepAudioAlive() {
  const wake = () => {
    if (!ctx || ctx.state !== 'running') unlockAudio();
  };
  for (const t of ['pointerdown', 'touchend', 'keydown']) document.addEventListener(t, wake, { capture: true, passive: true });
}

/** @param {number} freq @param {number} dur @param {number} vol @param {OscillatorType} [type] @param {number} [delay] */
function tone(freq, dur, vol, type = 'sine', delay = 0) {
  if (audio.muted || !ctx || !master || ctx.state !== 'running') return;
  try {
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (type === 'sine') osc.frequency.exponentialRampToValueAtTime(freq * 1.32, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(master);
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

// Cidade grande toca venda o tempo todo: no máximo um som do mesmo tipo a cada 90 ms.
/** @type {Record<string, number>} */
const lastAt = {};

/** @param {string} name */
export function play(name) {
  const fn = SOUNDS[name];
  if (!fn) return;
  const now = performance.now();
  if (now - (lastAt[name] || 0) < 90) return;
  lastAt[name] = now;
  fn();
}
