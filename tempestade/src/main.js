// main.js — liga física, cena, som, controles e telas.
import { createScene } from './scene.js';
import { createSound } from './sound.js';
import { LEVELS, DT, newGame, step, speed, lead, target, progress, result, retry, pilot, zoneAt } from './sim.js';
import { JOBS, PIECES, CLASSIC, COURSE, LENGTH, half, loadCourse } from './world.js';
import { REGIONS, stage, daily, marathon, ease } from './courses.js';
import { STYLES, tune, vehicle } from './garage.js';
import { KEY, read, reward, next, starsOf, regionsDone, isOpen } from './progress.js';
import { recorder, load as loadGhost, keep as keepGhost, clear as clearGhosts, where, gapAt } from './ghost.js';
import { stagesScreen, garageScreen, brief } from './screens.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
/** @typedef {import('./sim.js').Level} Level */
/** @typedef {import('./courses.js').Stage} Stage */
let save = read(null);
try { save = read(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { /* sem jogo salvo */ }
const store = () => { const put = () => localStorage.setItem(KEY, JSON.stringify(save)); try { put(); } catch { clearGhosts(); try { put(); } catch { /* sem espaço nem assim */ } } };
const clock = (/** @type {number} */ t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

const canvas = /** @type {HTMLCanvasElement} */ ($('view'));
/** fase em jogo; vazio = corrida clássica @type {Stage | null} */
let S = null;
/** maratona: farol atual, sorteio e peças juntadas */
const mara = { on: false, n: 0, seed: 1 };

const start = next(save), opening = stage(start.n, start.forte); loadCourse(opening.course);
let lastQ = save.q < 0 ? 2 : save.q;
const make = () => createScene(canvas, { quality: lastQ, auto: save.q < 0, onQuality: (q) => { lastQ = q; } });
let scene = make();
const color = (/** @type {import('./garage.js').Slot} */ k) => STYLES[k].items.find((i) => i.id === save.garage.wear[k])?.color ?? 0;
const dress = () => scene.dress(save.garage.car, { paint: color('cor'), rim: color('roda'), scarf: color('roupa'), extra: save.garage.wear.enfeite }, color('rastro'));
dress();
/** nome da fase que está montada */
let here = opening.id;
/** Monta a pista (se for outra) e segue. @param {import('./world.js').Course} course @param {() => void} then */
function travel(course, then) {
  if (course === COURSE) { then(); return; }
  here = '';
  $('load').hidden = false;
  // dois quadros: dá tempo do aviso aparecer antes da conta pesada
  requestAnimationFrame(() => requestAnimationFrame(() => {
    scene.dispose(); loadCourse(course); scene = make(); dress(); fit(); $('load').hidden = true; then();
  }));
}
const fit = () => scene.resize(innerWidth, innerHeight);
const sound = createSound(save.sound);
let R = newGame(save.level), mode = /** @type {'menu' | 'jogo' | 'pausa' | 'fim' | 'fases' | 'garagem' | 'resumo'} */ ('menu'), acc = 0, last = 0, wait = 0, tally = 0, toastT = 0, count = '';

// ---- controles ----
const keys = new Set(), touch = { steer: 0, gas: false, brake: false, id: -1, x: 0 };
addEventListener('keydown', (e) => {
  if (mode === 'jogo' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (!e.repeat && e.code === 'Escape' && ['fases', 'garagem', 'resumo'].includes(mode)) menu();
  else if (!e.repeat && e.code === 'Enter' && mode === 'resumo' && document.activeElement === $('panelTitle')) $('go').click();
  else if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyP')) { if (mode === 'jogo') pause(); else if (mode === 'pausa') resume(); }
  keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
const letGo = () => { keys.clear(); Object.assign(touch, { steer: 0, gas: false, brake: false, id: -1 }); $('stick').classList.remove('on'); $('gas').classList.remove('on'); $('brake').classList.remove('on'); };
addEventListener('blur', letGo);
canvas.addEventListener('pointerdown', (e) => {
  if (mode !== 'jogo' || touch.id >= 0 || e.clientX > innerWidth * 0.62) return;
  touch.id = e.pointerId; touch.x = e.clientX; touch.steer = 0;
  canvas.setPointerCapture(e.pointerId);
  Object.assign($('stick').style, { left: `${e.clientX}px`, top: `${e.clientY}px` }); $('stick').classList.add('on'); knob();
});
const knob = () => { /** @type {HTMLElement} */ ($('stick').firstElementChild).style.transform = `translateX(${touch.steer * 40}px)`; };
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== touch.id) return;
  const d = e.clientX - touch.x, max = 52;
  if (Math.abs(d) > max) touch.x = e.clientX - Math.sign(d) * max; // o centro acompanha o dedo: voltar responde na hora
  const v = Math.max(-1, Math.min(1, d / max)), dead = 0.06;
  touch.steer = Math.abs(v) < dead ? 0 : Math.sign(v) * ((Math.abs(v) - dead) / (1 - dead)) ** 1.25; knob();
});
for (const ev of /** @type {const} */ (['pointerup', 'pointercancel'])) canvas.addEventListener(ev, (e) => { if (e.pointerId !== touch.id) return; touch.id = -1; touch.steer = 0; $('stick').classList.remove('on'); });
for (const k of /** @type {const} */ (['gas', 'brake'])) {
  const b = $(k), set = (/** @type {boolean} */ v) => { touch[k] = v; b.classList.toggle('on', v); };
  b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); set(true); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => set(false));
}
// sem lupa nem seleção no iPhone
for (const el of [canvas, $('pads')]) el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
document.addEventListener('contextmenu', (e) => { if (mode === 'jogo') e.preventDefault(); });
/** @returns {import('./sim.js').Input} */
function input() {
  const k = (/** @type {string[]} */ ...c) => c.some((x) => keys.has(x)), dir = (k('ArrowRight', 'KeyD') ? 1 : 0) - (k('ArrowLeft', 'KeyA') ? 1 : 0), brake = touch.brake || k('Space', 'ArrowDown', 'KeyS');
  return { steer: dir || touch.steer, gas: touch.gas || k('ArrowUp', 'KeyW') || (save.auto && !brake) ? 1 : 0, brake };
}

// ---- telas ----
/** @param {string} text @param {number} [t] */
function toast(text, t = 1.8) { $('toast').textContent = text; $('toast').classList.add('on'); toastT = t; }
function show() {
  $('menu').hidden = mode !== 'menu'; $('hud').hidden = mode !== 'jogo'; $('panel').hidden = !['pausa', 'fim', 'resumo'].includes(mode); $('sheet').hidden = mode !== 'fases' && mode !== 'garagem';
  // o foco vai para o título, não para o botão: soltar o Espaço (freio) não pode apertar nada
  if (mode !== 'jogo' && mode !== 'menu') $(mode === 'fases' || mode === 'garagem' ? 'sheetTitle' : 'panelTitle').focus({ preventScroll: true });
  $('sheet').classList.toggle('half', mode === 'garagem'); if (mode !== 'jogo') { letGo(); sound.quiet(); }
}
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function menu() {
  bank(); mode = 'menu'; mara.on = false; S = null; R = newGame(save.level); R.wait = 0; scene.cut();
  $('levels').replaceChildren(.../** @type {Level[]} */ (Object.keys(LEVELS)).map((k) => { const b = document.createElement('button'); b.textContent = LEVELS[k].name; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(k === save.level)); b.onclick = () => { save.level = k; store(); menu(); /** @type {HTMLElement | null} */ ($('levels').querySelector('[aria-checked=true]'))?.focus({ preventScroll: true }); }; return b; }));
  const go = next(save), total = starsOf(save), first = !Object.keys(save.camp).length;
  $('play').textContent = first ? 'Começar a campanha' : 'Continuar'; $('nextUp').textContent = `${go.forte ? 'Segunda volta, ' : ''}Região ${Math.floor(go.n / 10) + 1}, fase ${(go.n % 10) + 1}: ${REGIONS[Math.floor(go.n / 10)].names[go.n % 10]}`;
  $('best').textContent = first ? '' : `${total} de 480 ★ · ${regionsDone(save)} de 8 regiões · ${save.garage.coins.toLocaleString('pt-BR')} peças`;
  $('toDay').textContent = save.day.date === today() ? `Desafio do dia ${'★'.repeat(save.day.stars)}` : 'Desafio do dia'; $('toRun').textContent = save.run ? `Maratona · ${save.run} ${save.run > 1 ? 'faróis' : 'farol'}` : 'Maratona';
  const b = save.best[save.level]; $('toClassic').textContent = b ? `Clássica ${'★'.repeat(b.stars)}` : 'Clássica';
  labels(); show();
}
/** Paga o que foi juntado numa corrida que não terminou. */
function bank() { if (S && !R.over2 && R.coins) { save.garage.coins += Math.round(R.coins / 2); R.over2 = true; store(); } }
const seen = { region: Math.floor(next(save).n / 10), forte: next(save).forte }, shop = { tab: 'carros' };
function stages() { const go = next(save); seen.region = Math.floor(go.n / 10); seen.forte = go.forte; mode = 'fases'; $('sheetTitle').textContent = 'Fases'; stagesScreen($('sheetBody'), save, seen, (n, forte) => intro(stage(n, forte))); show(); $('sheetBody').scrollTop = 0; $('sheetBody').querySelector('.chips [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }
function garage() { mode = 'garagem'; $('sheetTitle').textContent = 'Garagem'; garageScreen($('sheetBody'), save, shop, (what) => { store(); dress(); sound.start(); sound.cue(what === 'compra' ? 'entrega' : 'pega'); }); show(); $('sheetBody').scrollTop = 0; }
/** Resumo antes da largada. @param {Stage} T */
function intro(T) {
  if (T.id === here) T.course = COURSE;
  travel(T.course, () => { S = T; here = T.id; R = newGame(save.level); R.wait = 0; R.over2 = true; scene.cut(); mode = 'resumo'; const b = brief(T, save, T.rules.par); panel(b.title, b.text, 'Largar', begin, b.items); $('over').hidden = true; show(); });
}
function labels() {
  $('mute').textContent = sound.on ? '🔊 Som ligado' : '🔇 Som desligado';
  $('qual').textContent = `Imagem: ${save.q < 0 ? 'automática' : ['leve', 'média', 'completa'][save.q]}`;
  /** @type {HTMLInputElement} */ ($('autogas')).checked = save.auto;
}
$('autogas').onchange = () => { save.auto = /** @type {HTMLInputElement} */ ($('autogas')).checked; store(); };
$('mute').onclick = () => { save.sound = sound.toggle(); store(); labels(); };
$('qual').onclick = () => { save.q = save.q >= 2 ? -1 : save.q + 1; store(); if (save.q >= 0) lastQ = save.q; scene.quality(lastQ, save.q < 0); labels(); };
/** melhor corrida desta fase, e a que está sendo gravada @type {import('./ghost.js').Ghost | null} */
let ghost = null;
let tape = recorder();
const trackId = () => (mara.on ? '' : S ? S.id : 'classica');
function begin() {
  bank(); won = null; coach = S?.id === '1-1' && !save.camp['1-1'] ? 0 : -1; warnedStorm = false;
  R = S ? newGame(save.level, { rules: ease(S.rules, save.level), tuned: tune(save.garage.tree, vehicle(save.garage.car)), goal: S.mission }) : newGame(save.level);
  ghost = trackId() ? loadGhost(trackId()) : null; tape = recorder(); sound.mood(COURSE.look);
  mode = 'jogo'; acc = 0; tally = 0; count = ''; toastT = 0; wait = 0; $('toast').classList.remove('on'); scene.cut(); sound.start(); show();
}
$('play').onclick = () => { const go = next(save); intro(stage(go.n, go.forte)); };
$('over').onclick = () => { if (mara.on) race(0); else begin(); };
$('toMenu').onclick = menu; $('pause').onclick = () => pause(); $('back').onclick = menu;
$('toStages').onclick = stages; $('toGarage').onclick = garage; $('toGarage2').onclick = () => { bank(); S = null; R = newGame(save.level); R.wait = 0; scene.cut(); garage(); };
$('toDay').onclick = () => intro(daily(today()));
$('toClassic').onclick = () => travel(CLASSIC, () => { S = null; begin(); });
/** Corre o farol n da maratona. @param {number} n */
function race(n) {
  if (!n) mara.seed = 1 + Math.floor(Math.random() * 1e6);
  bank(); mara.on = true; mara.n = n; const T = marathon(n, mara.seed);
  travel(T.course, () => { S = T; R.over2 = true; begin(); if (n) toast(`Farol ${n + 1}. A tempestade acelerou!`, 2.4); });
}
$('toRun').onclick = () => { mode = 'resumo'; panel('Maratona', 'Um farol atrás do outro, e a tempestade acelera a cada um. Quando ela te pegar, acabou.', 'Largar', () => race(0), save.run ? [`Seu recorde: ${save.run}`] : []); $('over').hidden = true; show(); };
// cópia do progresso: um arquivo para guardar ou levar para outro aparelho
$('copy').onclick = () => { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([JSON.stringify({ jogo: 'tempestade', save })], { type: 'application/json' })); a.href = u; a.download = `fuga-da-tempestade-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); };
$('load2').onclick = () => $('file').click();
$('file').onchange = async () => {
  const f = /** @type {HTMLInputElement} */ ($('file')), file = f.files?.[0]; if (!file) return;
  let ok = false; try { const d = file.size < 200000 ? JSON.parse(await file.text()) : null; if (d?.jogo === 'tempestade' && d.save && (!(starsOf(save) || save.garage.coins || save.garage.tree.length || save.run || Object.keys(save.best).length) || confirm('Trocar o progresso deste aparelho pelo do arquivo?'))) { save = read(d.save); clearGhosts(); store(); location.reload(); return; } else if (d?.jogo === 'tempestade') ok = true; } catch { /* arquivo estranho */ }
  f.value = ''; menu(); if (!ok) $('best').textContent = 'Esse arquivo não é uma cópia da Fuga da Tempestade.';
};
/** @param {string} title @param {string} text @param {string} go @param {() => void} act @param {string[]} [items] */
function panel(title, text, go, act, items = []) {
  $('panelTitle').textContent = title; $('panelText').textContent = text; $('go').textContent = go; $('go').onclick = act; $('stars').hidden = true;
  $('list').replaceChildren(...items.map((t) => { const l = document.createElement('li'); l.textContent = t; return l; })); $('over').hidden = go === 'Jogar de novo'; $('toGarage2').hidden = true;
}
function pause() { if (mode !== 'jogo' || R.phase === 'pego' || R.phase === 'chegou') return; mode = 'pausa'; panel('Pausa', 'A tempestade também parou. Por enquanto.', 'Continuar', resume); $('over').textContent = 'Começar de novo'; $('over').hidden = false; show(); }
function resume() { mode = 'jogo'; sound.start(); show(); }
// o iPhone pode derrubar o 3D com o jogo em segundo plano: pausa, e monta a cena de novo quando voltar
let lost = 0;
$('reload').onclick = () => location.reload();
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); pause(); $('load').hidden = false; clearTimeout(lost); lost = window.setTimeout(() => { $('reload').hidden = false; }, 5000); });
canvas.addEventListener('webglcontextrestored', () => { try { scene.dispose(); } catch { /* já se foi com a placa */ } scene = make(); dress(); fit(); scene.cut(); scene.render(R, 0, {}); clearTimeout(lost); $('load').hidden = $('reload').hidden = true; });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
/** o que a vitória rendeu @type {{ pay: number, region: boolean, record: boolean } | null} */
let won = null;
/** Guarda a vitória na hora em que o farol acende: fechar o jogo durante a cena não perde nada. */
function settle() {
  const r = result(R); won = { pay: 0, region: false, record: false };
  if (S) {
    const was = regionsDone(save); won.pay = reward(save, S, { coins: R.coins, time: R.time, stars: r.stars }, save.level); R.over2 = true; won.region = regionsDone(save) > was;
    if (mara.on) save.run = Math.max(save.run, mara.n + 1);
  } else { const old = save.best[save.level]; won.record = !!old && R.time < old.time; save.best[save.level] = { time: Math.min(R.time, old?.time ?? Infinity), stars: Math.max(r.stars, old?.stars ?? 0) }; }
  store(); // o progresso vem antes: o fantasma só usa o espaço que sobrar
  if (trackId() && !R.tries) { if (S?.id.startsWith('dia-')) for (const k of Object.keys(localStorage)) if (k.startsWith('tempestade-fantasma:dia-') && !k.endsWith(S.id)) localStorage.removeItem(k); keepGhost(trackId(), R.time, tape.p); }
}
const PEOPLE = ['ze', 'nina', 'caco', 'lia', 'tonho'];
function finish() {
  const r = result(R), T = S; mode = 'fim'; if (r.won && !won) settle(); const pay = won?.pay || 0;
  const items = JOBS.map((j) => { const d = R.done.find((x) => x.id === j.id); return `${j.emoji} ${j.name}: ${d ? (PEOPLE.includes(j.id) ? 'chegou a salvo' : `${d.cargo}% inteira`) : R.phase === 'chegou' || R.lost.includes(j.id) ? 'ficou para trás' : 'não chegou'}`; });
  const starRow = () => { $('stars').hidden = false; $('stars').textContent = '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars); $('stars').setAttribute('aria-label', `${r.stars} de 3 estrelas`); };
  if (T && r.won) {
    if (mara.on) { panel(`${mara.n + 1} ${mara.n ? 'faróis acesos' : 'farol aceso'}!`, `+${pay} peças. O próximo é mais apertado.`, 'Próximo farol', () => race(mara.n + 1), items); $('over').hidden = true; show(); return; }
    const b = brief(T, save, T.rules.par), go = next(save), n = T.id[0] === 'd' ? -1 : (Number(T.id.replace('f', '').split('-')[0]) - 1) * 10 + Number(T.id.split('-')[1]), forte = T.id[0] === 'f', more = n > 0 && n < 80 && isOpen(save, n, forte);
    const list = [`${r.won ? '★' : '☆'} Chegar ao farol`, `${r.task ? '★' : '☆'}${b.items[1].slice(1)}`, `${r.fast ? '★' : '☆'}${b.items[2].slice(1)} (você: ${clock(R.time)})`, `Peças: ${R.coins} de ${PIECES.length} na pista`];
    panel(n === 80 ? (forte ? 'A costa inteira está acesa!' : 'Os oitenta faróis acenderam!') : 'O farol acendeu!', `+${pay} peças para a garagem.${won?.region ? ' Região completa! A segunda volta dela abriu.' : ''}`, T.id[0] === 'd' ? 'Correr de novo' : more ? 'Próxima fase' : 'Continuar', T.id[0] === 'd' ? begin : () => intro(more ? stage(n, forte) : stage(go.n, go.forte)), list);
    $('over').textContent = 'Correr de novo'; $('over').hidden = T.id[0] === 'd'; $('toGarage2').hidden = false; starRow();
  } else if (r.won) {
    panel('O farol acendeu!', `Tempo: ${clock(R.time)}${won?.record ? ', seu novo recorde' : ''}. ${r.stars === 3 ? 'Fuga perfeita.' : !r.task ? 'Leve as três cargas com 70% ou mais para ganhar outra estrela.' : `Chegue em até ${clock(R.L.par)} para ganhar outra estrela.`}`, 'Jogar de novo', begin, items); starRow();
  } else if (mara.on) {
    const half2 = Math.round(R.coins / 2); bank(); panel('A areia te alcançou', `Você acendeu ${mara.n} ${mara.n === 1 ? 'farol' : 'faróis'}. Seu recorde: ${save.run}. +${half2} peças.`, 'Nova maratona', () => race(0), items); $('over').hidden = true; $('toGarage2').hidden = false;
  } else { panel('A areia te alcançou', `Você parou no trecho ${zoneAt(R.t.s).name}. Dá para continuar do último ponto de entrega, com a tempestade um pouco mais lenta.`, 'Continuar', () => { retry(R); mode = 'jogo'; count = ''; tally = 0; scene.cut(); sound.start(); show(); }, items); $('over').textContent = 'Começar de novo'; $('toGarage2').hidden = !T; }
  show();
}

/** Primeira corrida: cada comando é ensinado na hora em que serve. -1 = já sabe jogar */
let coach = -1, warnedStorm = false;
const finger = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
function teach() {
  const t = R.t, say = (/** @type {string} */ m) => { toast(m, 3.2); coach++; };
  if (R.phase !== 'corre' || toastT > 0) return;
  if (!warnedStorm && lead(R) < 60 && R.time > 4) { warnedStorm = true; toast('A tempestade está perto. Não pare!', 3); return; }
  if (coach === 0) { if (t.gas > 0.5) coach++; else if (R.time > 0.6) say(finger ? 'Segure ACELERA' : 'Segure a seta para cima'); } else if (coach === 1) { if (R.time > 3) say(finger ? 'Arraste o dedo à esquerda para virar' : 'Vire com as setas dos lados'); } else if (coach === 2) { if (t.s > 170) say('Peças douradas compram melhorias'); } else if (coach === 3) { if (t.s > 330 && Math.abs(t.steer) > 0.4) say(finger ? 'Virando, segure FREIO: derrapa e ganha turbo' : 'Virando, segure Espaço: derrapa e ganha turbo'); } else if (warnedStorm) coach = -1;
}
/** @param {import('./sim.js').Ev} e */
function tell(e) {
  const j = JOBS[e.id || 0];
  if (e.e === 'pega') toast(`${j.emoji} ${j.name} a bordo! Leve até: ${j.place}`, 2.4);
  else if (e.e === 'entrega') toast(`${j.emoji} Entregue! ${Math.round(e.v || 0)}% inteira`);
  else if (e.e === 'perdeu') toast(`${j.emoji} ${j.name}: ficou para trás`);
  else if (e.e === 'vento') toast((e.v || 0) > 0 ? 'Vento! Segure para a esquerda' : 'Vento! Segure para a direita', 1.8);
  else if (e.e === 'turbo') toast('Turbo!', 0.8);
  else if (e.e === 'agua') toast('Na água! Correndo, a rampa salva o pulo.', 2);
  sound.cue(e.e, e.v);
}
let hudT = 0;
/** @param {{ x: number, y: number, show: boolean }} p @param {number} dt */
function hud(p, dt) {
  $('pin').hidden = !p.show; $('pin').style.transform = `translate(${p.x * innerWidth}px, ${p.y * innerHeight}px)`;
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('on');
  const c = R.phase === 'larga' ? String(Math.ceil(R.wait)) : '';
  if (c !== count) { count = c; $('count').textContent = c; if (c) sound.cue('conta'); }
  if ((hudT += dt) < 0.08) return;
  hudT = 0;
  const j = JOBS[R.job] || JOBS[JOBS.length - 1], g = target(R), m = Math.max(0, Math.round(lead(R))), v = Math.abs(speed(R));
  $('goal').style.visibility = $('storm').style.visibility = R.phase === 'chegou' ? 'hidden' : 'visible';
  $('coins').textContent = String(R.coins); $('coins').hidden = !PIECES.length;
  $('goalKind').textContent = R.carrying ? `Leve até: ${j.place}` : 'Pegue a carga'; $('goalName').textContent = `${j.emoji} ${j.name}`;
  $('cargo').style.visibility = R.carrying ? 'visible' : 'hidden'; $('cargoBar').style.width = `${R.cargo}%`;
  $('pinM').textContent = `${Math.max(0, Math.round(g.s - R.t.s))} m`; $('pin').classList.toggle('gold', R.carrying);
  const w = progress(R), mark = (/** @type {string} */ id, /** @type {string} */ t, /** @type {boolean} */ ok, got = false) => { $(id).textContent = `${ok ? '★' : '☆'} ${t}`; $(id).className = got ? 'got' : ok ? '' : 'out'; };
  mark('markTask', w.task.text, w.task.ok, w.task.got); mark('markTime', `até ${Math.floor(R.L.par / 60)}:${String(Math.round(R.L.par % 60)).padStart(2, '0')}`, w.time.ok); $('markTime').classList.toggle('soon', w.time.ok && w.time.left < 15);
  $('farM').textContent = w.left >= 1000 ? `${(w.left / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(w.left / 10) * 10} m`;
  $('marks').hidden = mara.on; const lag = ghost && !R.tries && R.time > 2 ? gapAt(ghost, R.t.s, R.time) : null; $('markGhost').hidden = lag === null;
  if (lag !== null) { $('markGhost').textContent = `${lag <= 0 ? '−' : '+'}${Math.abs(lag).toFixed(1)} s do fantasma`; $('markGhost').className = lag <= 0 ? 'got' : 'soon'; }
  if (coach >= 0) teach();
  $('time').textContent = clock(R.time); $('kmh').textContent = String(Math.round(v * 3.6));
  $('stormM').textContent = `${m} m`; $('stormBar').style.transform = `scaleX(${1 - Math.min(1, m / R.L.max)})`; $('storm').classList.toggle('near', m < 45);
}

let shot = -1;
/** @param {number} now */
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  if (mode === 'pausa') return;
  if (['menu', 'fases', 'garagem', 'resumo'].includes(mode)) { scene.render(R, dt, { menu: true, shop: mode === 'garagem' }); return; }
  if (mode === 'jogo') {
    acc += dt;
    const bot = shot >= 0;
    while (acc >= DT) { step(R, bot ? pilot(R, shot) : input()); acc -= DT; if (R.phase === 'corre' || R.phase === 'resgate') tape.note(R); }
    for (const e of R.events) tell(e);
    if (R.phase === 'chegou' && !won) settle();
    if (R.phase === 'chegou' || R.phase === 'pego') { wait += dt; if (wait > (R.phase === 'chegou' ? 3.6 : 1.3)) { wait = 0; scene.render(R, dt, {}); R.events = []; finish(); return; } } else wait = 0;
  }
  const close = 1 - Math.min(1, Math.max(0, (lead(R) - 5) / 110));
  if (mode === 'jogo') sound.drive(Math.abs(speed(R)), R.t.gas, Math.min(1, Math.abs(R.t.slip) / 6), close, R.t.air);
  const first = R.phase === 'larga' && R.time === 0, k = Math.max(0, (R.wait - 0.7) / 2.3);
  const p = scene.render(R, dt, { ahead: mode === 'jogo' && R.phase === 'corre' ? acc : 0, intro: first ? k * k * (3 - 2 * k) : 0, ghost: ghost && !R.tries && R.phase !== 'chegou' ? where(ghost, R.time) : null });
  R.events = [];
  if (mode === 'jogo') hud(p, dt);
  tally++;
}
addEventListener('resize', fit); fit(); menu();
requestAnimationFrame((t) => { last = t; frame(t); });
if (['localhost', '127.0.0.1'].includes(location.hostname)) /** @type {any} */ (window).__t = { get R() { return R; }, set bot(/** @type {number} */ v) { shot = v; }, get scene() { return scene; }, get length() { return LENGTH; }, get save() { return save; }, travel, intro, begin, stage, step, pilot, DT, half, get frames() { return tally; }, get mode() { return mode; } };
