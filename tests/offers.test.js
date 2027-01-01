import { readFileSync } from 'node:fs';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { native } from '../src/native.js';
import { game } from '../src/state.js';
import { startGame } from '../src/setup.js';
import { serialize, deserialize } from '../src/save.js';
import { thrift } from '../src/thrift.js';
import { setMapSize } from '../src/config.js';
import { ensureDaily } from '../src/daily.js';
import { saveSlot, exportSlot, importSlot, deleteSlot, slotKind } from '../src/slots.js';
import { AD_GAP, HELP, MAX_RESCUE, adShown, breakDue, full, giveHelp, helpsLeft, locked, modeOf, rescue, rescued, rescuesLeft, setFull } from '../src/offers.js';

describe('ajudas, cadeado e anúncios', () => {
  beforeEach(() => { setFull(false); localStorage.clear(); native.store = false; });
  it('no site tudo fica aberto e sem anúncio', () => {
    for (const m of ['world', 'campaign', 'daily', 'career', 'creative', 'scenarios']) expect(locked(m)).toBe(false);
    adShown(0); expect(full()).toBe(true); expect(breakDue(AD_GAP * 9)).toBe(false);
  });
  it('no aplicativo, só campanha e desafio do dia são grátis; a compra abre tudo', () => {
    native.store = true;
    expect(['world', 'campaign', 'daily', 'career', 'creative', 'scenarios'].filter(locked)).toEqual(['world', 'career', 'creative', 'scenarios']);
    setFull(true); expect(locked('world')).toBe(false); expect(breakDue(Date.now() + AD_GAP * 9)).toBe(false);
    setFull(false); localStorage.setItem('traffic-architect-full', '{quebrado'); expect(full()).toBe(false);
  });
  it('cidade salva pertence ao modo certo', () => {
    expect(modeOf({ mode: 'career' })).toBe('career'); expect(modeOf({ mode: 'scenarios', scenarioId: 'w_blumenau' })).toBe('world');
    expect(modeOf({ mode: 'scenarios', scenarioId: 'd_20270105d' })).toBe('daily'); expect(modeOf({ mode: 'scenarios', scenarioId: 'c_first' })).toBe('campaign');
  });
  it('anúncio entre fases: nunca antes de 5 minutos, nem com o relógio atrasado', () => {
    native.store = true; adShown(1e9);
    expect(breakDue(1e9 + AD_GAP - 1)).toBe(false); expect(breakDue(1e9 + AD_GAP)).toBe(true);
    expect(breakDue(1e9 - 5000)).toBe(false); expect(breakDue(1e9 - 5000 + AD_GAP)).toBe(true);
  });
  it('duas ajudas por partida, guardadas com a cidade, e sem a estrela de economia', () => {
    startGame({ mode: 'scenarios', scenarioId: 'c_river', campaign: true }); const { road, bridge } = game.inventory;
    expect(thrift().ok).toBe(true); expect(giveHelp('road')).toBe(true); expect(game.inventory.road).toBe(road + HELP.road); expect(thrift().ok).toBe(false);
    deserialize(JSON.parse(JSON.stringify(serialize()))); expect(helpsLeft()).toBe(1);
    expect(giveHelp('bridge')).toBe(true); expect(game.inventory.bridge).toBe(bridge + 1); expect(giveHelp('road')).toBe(false); expect(helpsLeft()).toBe(0);
    startGame({ mode: 'scenarios', scenarioId: 'c_river', campaign: true }); expect(helpsLeft()).toBe(2);
    startGame({ mode: 'career', map: 'valley' }); expect(helpsLeft()).toBe(0); setMapSize(34, 22);
  });
  it('recuperar dias: limite por mês, e repetir o mesmo dia não gasta', () => {
    for (let i = 1; i <= MAX_RESCUE; i++) { const id = `d_2027010${i}`; ensureDaily(id); expect(rescue(id)).toBe(true); }
    expect(rescue('d_20270106')).toBe(false); expect(rescue('d_20270103d')).toBe(true); expect(rescued('d_20270103f')).toBe(true); expect(rescuesLeft('d_20270109')).toBe(0);
    expect(rescue('d_20270201')).toBe(true); expect(rescue('b_rio')).toBe(false);
  });
  it('cidade grátis levada para outro aparelho continua grátis; a lista não engana o cadeado', () => {
    native.store = true; startGame({ mode: 'scenarios', scenarioId: 'c_river', campaign: true });
    const a = /** @type {any} */ (saveSlot()), file = JSON.parse(/** @type {string} */ (exportSlot(a.id))); deleteSlot(a.id);
    const b = /** @type {any} */ (importSlot(JSON.stringify(file))); expect(locked(modeOf(/** @type {any} */ (slotKind(b.id))))).toBe(false);
    file.data.mode = 'career'; file.data.scenarioId = ''; const c = /** @type {any} */ (importSlot(JSON.stringify(file))); expect(locked(modeOf(/** @type {any} */ (slotKind(c.id))))).toBe(true);
  });
  it('toque duplo: anúncio lento não congela nem conta duas vezes, e a compra só acontece uma vez', async () => {
    document.body.innerHTML = readFileSync('trafego/index.html', 'utf8').replace(/[\s\S]*<body>/, '').replace(/<script[\s\S]*?<\/script>/g, '');
    const ui = await import('../src/offers-ui.js'); native.store = true; let ads = 0, buys = 0, free = (/** @type {boolean} */ _v) => {};
    native.showAd = () => { ads++; return new Promise((d) => { free = d; }); };
    startGame({ mode: 'scenarios', scenarioId: 'c_river', campaign: true }); game.running = true; adShown(0);
    const one = ui.pause(); expect(await ui.pause()).toBe(false); startGame({ mode: 'scenarios', scenarioId: 'c_river', campaign: true }); free(true); expect(await one).toBe(true); expect(game.running).toBe(true); expect(ads).toBe(1);
    ui.openHelp(); ui.openHelp(); expect(game.running).toBe(false); ui.closeHelp(); expect(game.running).toBe(true);
    let pay = (/** @type {boolean} */ _v) => {}; native.buy = () => { buys++; return new Promise((d) => { pay = d; }); };
    ui.bindOffers(() => {}); const b = /** @type {HTMLElement} */ (document.getElementById('buyPrice')); b.click(); b.click(); expect(buys).toBe(1); pay(true); await new Promise((d) => setTimeout(d)); expect(full()).toBe(true);
    native.showAd = native.buy = null; setFull(false);
  });
  it('anúncio que nunca abre não prende o jogador; o que abriu não tem limite', async () => {
    const ui = await import('../src/offers-ui.js'); native.store = true; vi.useFakeTimers(); document.body.innerHTML = '';
    startGame({ mode: 'scenarios', scenarioId: 'c_river', campaign: true });
    native.showAd = () => new Promise(() => {}); adShown(0); let went = false; ui.pause().then(() => { went = true; });
    await vi.advanceTimersByTimeAsync(ui.LOAD - 10); expect(went).toBe(false); await vi.advanceTimersByTimeAsync(20); expect(went).toBe(true);
    let end = (/** @type {boolean} */ _v) => {}; native.showAd = (_k, opened) => { opened(); return new Promise((d) => { end = d; }); };
    let won = null; ui.earn().then((v) => { won = v; }); await vi.advanceTimersByTimeAsync(ui.LOAD * 4); expect(won).toBe(null); end(true); await vi.advanceTimersByTimeAsync(1); expect(won).toBe(true);
    native.showAd = null; vi.useRealTimers();
  });
});
