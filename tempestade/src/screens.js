// screens.js — listas de fases e garagem.
import { REGIONS, GOAL, stage, lengthOf } from './courses.js';
import { BRANCH, TREE, VEHICLES, STYLES, SLOTS, blocked, buyNode, useCar, useStyle } from './garage.js';
import { idOf, isOpen, regionDone, regionsDone, next } from './progress.js';

/** @typedef {import('./progress.js').Save} Save */
/** @param {string} tag @param {string} [cls] @param {string} [text] */
export const el = (tag, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const stars = (/** @type {number} */ n) => '★'.repeat(n) + '☆'.repeat(3 - n);
/** @param {string} text @param {boolean} on @param {() => void} act @param {string} [cls] */
const tab = (text, on, act, cls = 'chip') => { const b = /** @type {HTMLButtonElement} */ (el('button', cls, text)); b.setAttribute('aria-pressed', String(on)); b.onclick = act; return b; };

/** Mapa da costa. @param {HTMLElement} box @param {Save} s @param {{ region: number, forte: boolean }} view @param {(n: number, forte: boolean) => void} play */
export function stagesScreen(box, s, view, play) {
  const redraw = () => stagesScreen(box, s, view, play), R = REGIONS[view.region], open2 = regionDone(s, view.region);
  if (!open2) view.forte = false;
  const tabs = el('div', 'chips'); tabs.append(...REGIONS.map((r, i) => { const b = tab(`${regionDone(s, i) ? '✓ ' : ''}${i + 1}. ${r.name}`, i === view.region, () => { view.region = i; redraw(); }); return b; }));
  const laps = el('div', 'chips'), second = /** @type {HTMLButtonElement} */ (tab(open2 ? 'Segunda volta' : 'Segunda volta: complete a região', view.forte, () => { view.forte = true; redraw(); }));
  second.disabled = !open2; laps.append(tab('Primeira volta', !view.forte, () => { view.forte = false; redraw(); }), second);
  const list = el('div', 'stages'), go = next(s);
  for (let i = 0; i < 10; i++) {
    const n = view.region * 10 + i, id = idOf(n, view.forte), had = s.camp[id], can = isOpen(s, n, view.forte), b = /** @type {HTMLButtonElement} */ (el('button', 'stage')), m = GOAL[stage(n).mission];
    if (go.n === n && go.forte === view.forte) b.classList.add('now');
    b.disabled = !can; b.append(el('b', '', String(i + 1)), el('span', '', R.names[i]), el('small', '', can ? m.name : 'Fechada'), el('i', '', had ? stars(had.stars) : can ? '☆☆☆' : '🔒'));
    b.onclick = () => play(n, view.forte); list.append(b);
  }
  box.replaceChildren(tabs, el('p', 'note', view.forte ? 'Pistas espelhadas, tempestade mais rápida e 50% mais peças.' : R.text), laps, list);
  tabs.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}
/** O que mostrar antes de largar. @param {import('./courses.js').Stage} S @param {Save} s @param {number} par */
export function brief(S, s, par) {
  const g = GOAL[S.mission], w = S.course.wind || 0, had = s.camp[S.id], clock = `${Math.floor(par / 60)}:${String(par % 60).padStart(2, '0')}`;
  return {
    title: S.title, text: `${g.name}, ${(lengthOf(S.course) / 1000).toFixed(1).replace('.', ',')} km${w > 0.6 ? ', vento forte' : w > 0.05 ? ', com vento' : ''}. ${g.tip}`,
    items: ['★ Chegar ao farol', `★ ${g.star}`, `★ Chegar em até ${clock}`, ...(had ? [`Seu melhor: ${Math.floor(had.time / 60)}:${(had.time % 60).toFixed(1).padStart(4, '0')} ${stars(had.stars)}`] : [])],
  };
}

/** Garagem: veículos, árvore e visual. @param {HTMLElement} box @param {Save} s @param {{ tab: string }} view @param {(what: 'usa' | 'compra') => void} changed */
export function garageScreen(box, s, view, changed) {
  const g = s.garage, redraw = () => garageScreen(box, s, view, changed), done = (/** @type {boolean} */ ok, /** @type {number} */ was) => { if (!ok) return; changed(g.coins < was ? 'compra' : 'usa'); const y = box.scrollTop; redraw(); box.scrollTop = y; };
  const top = el('div', 'chips'); for (const [k, t] of [['carros', 'Veículos'], ['arvore', 'Árvore'], ['visual', 'Visual']]) top.append(tab(t, view.tab === k, () => { view.tab = k; redraw(); box.scrollTop = 0; }));
  const purse = el('p', 'purse', `⚙ ${g.coins.toLocaleString('pt-BR')}`); purse.setAttribute('aria-label', `${g.coins} peças`); top.append(purse);
  const kids = [top];
  if (view.tab === 'carros') {
    const have = regionsDone(s);
    for (const v of VEHICLES) {
      const own = g.cars.includes(v.id), use = g.car === v.id, lock = !own && have < v.region, b = /** @type {HTMLButtonElement} */ (el('button', 'plate', use ? 'Em uso' : own ? 'Usar' : lock ? `Complete ${v.region} ${v.region > 1 ? 'regiões' : 'região'}` : g.coins < v.cost ? `Faltam ${(v.cost - g.coins).toLocaleString('pt-BR')}` : `Comprar por ${v.cost.toLocaleString('pt-BR')}`));
      b.disabled = use || lock || (!own && g.coins < v.cost); b.onclick = () => { const was = g.coins; done(useCar(g, v.id, have), was); };
      const row = el('div', use ? 'car on' : 'car'), info = el('div'); info.append(el('b', '', v.name), el('small', '', v.text));
      const bars = el('div', 'bars'); for (const [t, k] of /** @type {[string, number][]} */ ([['Velocidade', (v.top + 3) / 7], ['Aderência', (v.grip - 0.85) / 0.35], ['Areia', (1.15 - v.drag) / 0.6], ['Proteção', (1.4 - v.soft) / 0.95]])) { const r = el('span', '', t), i = el('i'), f = el('u'); f.style.width = `${Math.round(Math.max(0.08, Math.min(1, k)) * 100)}%`; i.append(f); r.append(i); bars.append(r); }
      info.append(bars); row.append(info, b); kids.push(row);
    }
  } else if (view.tab === 'arvore') {
    const tree = el('div', 'tree');
    for (const [k, br] of Object.entries(BRANCH)) {
      const col = el('div', 'branch'); col.append(el('h3', '', `${br.emoji} ${br.name}`));
      const node = (/** @type {string} */ id) => {
        const n = TREE[id], why = blocked(g, id), own = g.tree.includes(id), b = /** @type {HTMLButtonElement} */ (el('button', `node ${own ? 'own' : why.startsWith('Precisa') ? 'far' : why ? 'poor' : 'can'}`));
        b.append(el('b', '', n.name), el('small', '', n.text), el('i', '', own ? '✓' : `${n.cost} peças`)); b.disabled = !!why; b.title = why; b.onclick = () => { const was = g.coins; done(buyNode(g, id), was); };
        return b;
      };
      for (let i = 1; i < 5; i++) col.append(node(`${k}${i}`));
      const ends = el('div', 'ends'); ends.append(...br.end.map((e) => node(e[0]))); col.append(ends); tree.append(col);
    }
    kids.push(tree);
  } else for (const slot of SLOTS) {
    const row = el('div', 'swatches'); kids.push(el('h3', '', STYLES[slot].name), row);
    for (const i of STYLES[slot].items) {
      const own = !i.cost || g.styles.includes(i.id), b = /** @type {HTMLButtonElement} */ (tab(own ? i.name : `${i.name} · ${i.cost}`, g.wear[slot] === i.id, () => { const was = g.coins; done(useStyle(g, slot, i.id), was); }, 'swatch'));
      if (i.color !== undefined) { const c = el('i'); c.style.background = `#${i.color.toString(16).padStart(6, '0')}`; b.prepend(c); }
      b.disabled = !own && g.coins < i.cost; row.append(b);
    }
  }
  box.replaceChildren(...kids);
}
