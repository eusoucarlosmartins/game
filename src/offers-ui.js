// offers-ui.js — telas de ajuda, anúncio e compra. Enquanto o aplicativo não tiver anúncio e
// cobrança de verdade (native.showAd, native.buy), aparecem versões de teste, sem cobrar nada.
import { native } from './native.js';
import { game } from './state.js';
import { $, modal, toast, toolOpen } from './ui.js';
import { full, setFull, adShown, breakDue, helpsLeft, giveHelp, HELP, MAX_HELP, PRICE } from './offers.js';

const WAIT = 5;
/** Quanto esperar um anúncio carregar, em ms. Depois de aberto, não há limite. */
export const LOAD = 8000;
let busy = false;

/** Anúncio de mentira: 5 segundos e um botão de fechar. @param {boolean} prize @returns {Promise<boolean>} viu até o fim? */
function fakeAd(prize) {
  return new Promise((done) => {
    const close = /** @type {HTMLButtonElement} */ ($('btnAdClose')), quit = $('btnAdQuit');
    let left = WAIT;
    const show = () => { close.disabled = left > 0; close.textContent = left > 0 ? `Fechar em ${left}…` : prize ? 'Receber' : 'Fechar'; };
    const end = (/** @type {boolean} */ ok) => { clearInterval(timer); modal('adModal', false); done(ok); };
    const timer = setInterval(() => { left--; show(); if (left <= 0) { clearInterval(timer); close.focus(); } }, 1000);
    $('adText').textContent = prize ? 'Espere terminar para receber o prêmio.' : 'O jogo continua em seguida.';
    quit.classList.toggle('hidden', !prize);
    close.onclick = () => end(true);
    quit.onclick = () => end(false);
    show();
    modal('adModal', true);
    quit.focus();
  });
}
/** Anúncio de verdade: se não abrir a tempo, desiste e o jogo segue. @param {'prize' | 'break'} kind @returns {Promise<boolean>} */
function realAd(kind) {
  return new Promise((done, fail) => {
    const timer = setTimeout(() => done(false), LOAD);
    native.showAd?.(kind, () => clearTimeout(timer)).then(done, fail).finally(() => clearTimeout(timer));
  });
}
/** @param {'prize' | 'break'} kind */
async function runAd(kind) {
  if (busy) return false;
  busy = true;
  const was = game.running, mine = game;
  game.running = false;
  /** @type {HTMLElement | null} */ (document.activeElement)?.blur(); // Enter repetido não aperta o botão de trás
  let ok = false;
  try { ok = await (native.showAd ? realAd(kind) : fakeAd(kind === 'prize')); } catch { ok = false; }
  if (mine === game) game.running = was && !game.over;
  busy = false;
  return ok;
}
/** Libera um prêmio: quem tem a versão completa não vê anúncio. @returns {Promise<boolean>} */
export async function earn() {
  if (full()) return true;
  if (busy) return false;
  const ok = await runAd('prize');
  if (ok) adShown(); else toast('Sem o anúncio completo, não há prêmio. Você pode tentar de novo.');
  return ok;
}
/** Entre uma fase e outra, se já passou tempo bastante. Falha de anúncio nunca segura o jogador. @returns {Promise<boolean>} falso: toque repetido, ignore */
export async function pause() {
  if (busy) return false;
  if (breakDue()) { await runAd('break'); adShown(); }
  return true;
}

// ---------- compra ----------
/** @param {() => void} changed */
export function bindOffers(changed) {
  $('buyPrice').textContent = native.buy ? `Desbloquear por ${PRICE}` : `Desbloquear por ${PRICE} (teste, não cobra)`;
  $('buyPrice').addEventListener('click', async () => {
    const b = /** @type {HTMLButtonElement} */ ($('buyPrice'));
    if (b.disabled) return;
    b.disabled = true;
    const ok = native.buy ? await native.buy().catch(() => false) : true;
    b.disabled = false;
    if (!ok) { toast('A compra não foi concluída.'); return; }
    const kept = setFull(true);
    modal('buyModal', false); toast(kept ? '🔓 Jogo completo liberado. Obrigado!' : '🔓 Liberado! O aparelho está sem espaço para guardar; a compra volta sozinha ao abrir de novo.'); changed();
  });
  native.owned?.().then((ok) => { if (ok && !full()) { setFull(true); changed(); } }).catch(() => {}); // sem internet: vale o que está guardado
  $('btnBuyClose').addEventListener('click', () => modal('buyModal', false));
  $('btnBuyUndo').addEventListener('click', () => { setFull(false); modal('buyModal', false); toast('Compra de teste desfeita.'); changed(); });
  $('btnBuy').addEventListener('click', openBuy);

  $('btnHelp').addEventListener('click', openHelp);
  $('btnHelpClose').addEventListener('click', closeHelp);
  for (const kind of /** @type {('road' | 'bridge')[]} */ (['road', 'bridge'])) $(`help_${kind}`).addEventListener('click', async () => {
    modal('helpModal', false);
    const mine = game;
    if (await earn() && mine === game && giveHelp(kind)) toast(kind === 'road' ? `🛣️ +${HELP.road} asfaltos!` : `🌉 +${HELP.bridge} ponte!`);
    if (mine === game) closeHelp();
  });
}
export function openBuy() {
  $('btnBuyUndo').classList.toggle('hidden', Boolean(native.buy) || !full());
  $('buyPrice').classList.toggle('hidden', full());
  modal('buyModal', true);
}
/** O botão do menu só existe no aplicativo. */
export function updateBuyButton() {
  $('btnBuy').classList.toggle('hidden', !native.store || (full() && Boolean(native.buy)));
  $('btnBuy').textContent = full() ? '✅ Jogo completo' : `🔓 Jogo completo, sem anúncios · ${PRICE}`;
}

// ---------- ajuda ----------
let resume = false;
export function openHelp() {
  const n = helpsLeft();
  if (n <= 0 || busy || !$('helpModal').classList.contains('hidden')) return;
  resume = game.running; game.running = false;
  const how = full() ? 'Pegar' : '▶ Ver anúncio';
  $('helpLeft').textContent = `${n === 1 ? 'Resta 1 ajuda' : `Restam ${n} ajudas`} nesta partida, de ${MAX_HELP}. Quem usa ajuda vence igual, mas fica sem a estrela de economia nesta partida.`;
  $('help_road').innerHTML = `<b>🛣️ +${HELP.road} asfaltos</b><span>${how}</span>`;
  $('help_bridge').innerHTML = `<b>🌉 +${HELP.bridge} ponte</b><span>${how}</span>`;
  $('help_bridge').classList.toggle('hidden', !toolOpen('bridge'));
  modal('helpModal', true);
  $('btnHelpClose').focus();
}
export function closeHelp() { modal('helpModal', false); game.running = resume && !game.over; }
