// meter.js — a "tacada" em 3 toques, como nos jogos de golfe:
// 1º toque começa, a barra sobe e desce; 2º toque escolhe a FORÇA;
// a agulha volta rápido e o 3º toque tem que cair no VERDE para sair na mira.
// Dentro do verde: no meio sai reto; no lado esquerdo, faz uma curva para a
// esquerda; no direito, para a direita (o "efeito" da tampinha).
// Força alta deixa a agulha mais rápida (mais difícil acertar o verde).

export const METER = { period: 2.1, back: 0.7, green: 0.09, easyGreen: 0.15, miss: -0.25, maxDev: 0.6 };

/**
 * @param {boolean} [easy] verde maior @param {{ green?: number, needle?: number }} [up] melhorias da oficina
 */
export function newMeter(easy = false, up = {}) {
  const green = Math.max(easy ? METER.easyGreen : METER.green, up.green || 0);
  return { phase: /** @type {'idle' | 'power' | 'accuracy' | 'done'} */ ('idle'), t: 0, power: 0, needle: 0, green, slow: up.needle || 1, dev: 0, curl: 0, hit: '' };
}
/** @typedef {ReturnType<typeof newMeter>} Meter */

/** @param {Meter} m @param {number} dt */
export function updateMeter(m, dt) {
  if (m.phase === 'power') {
    m.t += dt;
    // sobe de 0 a 1 e desce, sem parar, até o toque
    const u = (m.t / METER.period) % 2;
    m.needle = u <= 1 ? u : 2 - u;
  } else if (m.phase === 'accuracy') {
    // força alta ainda deixa a agulha um pouco mais rápida (mais difícil acertar)
    m.needle -= dt * METER.back * (0.65 + m.power * 0.6) * m.slow;
    if (m.needle <= METER.miss) finish(m, METER.miss); // passou do ponto: sai torto
  }
}

/** @param {Meter} m @param {number} at */
function finish(m, at) {
  m.phase = 'done';
  const miss = Math.abs(at) <= m.green ? 0 : Math.sign(at) * (Math.abs(at) - m.green);
  m.dev = Math.max(-METER.maxDev, Math.min(METER.maxDev, miss * 2.6));
  // efeito: posição dentro do verde (−1 = canto esquerdo, +1 = canto direito);
  // o terço do meio sai reto
  const u = miss === 0 ? at / m.green : 0;
  m.curl = Math.sign(u) * Math.max(0, (Math.abs(u) - 1 / 3) / (2 / 3));
  m.hit = miss !== 0 ? (Math.abs(miss) < 0.07 ? 'quase' : 'torto') : m.curl < -0.05 ? 'curva-esq' : m.curl > 0.05 ? 'curva-dir' : 'perfeito';
}

/** Um toque no botão. Devolve true quando o peteleco está pronto. @param {Meter} m */
export function tapMeter(m) {
  if (m.phase === 'idle') { m.phase = 'power'; m.t = 0; m.needle = 0; return false; }
  if (m.phase === 'power') { m.power = Math.max(0.05, m.needle); m.phase = 'accuracy'; return false; }
  if (m.phase === 'accuracy') { finish(m, m.needle); return true; }
  return m.phase === 'done';
}
