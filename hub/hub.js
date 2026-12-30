// hub.js — tela inicial: mostra um resumo de cada jogo e registra o service worker.

if (/** @type {any} */ (window).__limpando) throw new Error('limpando o cache');

/** @param {string} k */
function read(k) {
  try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; }
}

/** @param {string} id @param {string} text */
const meta = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };

const slots = read('traffic-architect-slots');
const stars = read('traffic-architect-stars') || {};
const starTotal = Object.values(stars).reduce((s, v) => s + (/** @type {any} */ (v).stars || 0), 0);
const parts = [];
if (Array.isArray(slots) && slots.length) parts.push(`${slots.length} cidade${slots.length > 1 ? 's' : ''} salva${slots.length > 1 ? 's' : ''}`);
if (starTotal) parts.push(`${starTotal} ★`);
meta('trafficMeta', parts.length ? parts.join(' · ') : 'Comece pela campanha!');

const fut = read('bikebola-prefs');
meta('futMeta', fut && fut.name ? `Jogando como ${fut.name}` : 'Escolha seu monstrinho e crie uma sala.');

const fab = read('fabrica-heitor');
const fabStars = fab ? Object.values(fab.stars || {}).reduce((s, v) => s + (/** @type {number} */ (v) || 0), 0) : 0;
meta('fabMeta', fab && fab.unlocked > 1 ? `Fase ${Math.min(5, fab.unlocked)} de 5 · ${fabStars} ★` : '5 fases. Comece pela primeira!');

const tam = read('tampinha-prefs');
meta('tamMeta', tam ? 'Pista e jogadores guardados. Bora correr!' : '4 pistas: asfalto, barro, lama e grama.');

const taco = read('taco-progresso');
meta('tacoMeta', taco && taco.stars && Object.keys(taco.stars).length ? `Campanha: ${Object.keys(taco.stars).length} de 30 jogos · 🪙 ${taco.coins || 0}` : 'Quintal, rua, praça e praia.');

const temp = read('tempestade-save'), tempStars = temp && temp.camp ? Object.values(temp.camp).reduce((s, v) => s + (Number(/** @type {any} */ (v)?.stars) || 0), 0) : 0;
meta('tempMeta', tempStars ? `Campanha: ${tempStars} de 480 ★` : '80 fases, 5 veículos e desafio do dia.');

const env = /** @type {any} */ (import.meta).env || {};
if ('serviceWorker' in navigator && !env.DEV && !['localhost', '127.0.0.1'].includes(location.hostname)) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
