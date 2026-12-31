import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { game } from '../src/state.js';
import { addFactory, addShop, addHome, addFarm, addDepot, farmTrucks } from '../src/zones.js';
import { openInspector } from '../src/ui.js';
import { blankGame } from './helpers.js';

const text = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id)).textContent;

describe('painel de cada coisa do mapa', () => {
  beforeEach(() => {
    document.body.innerHTML = readFileSync('trafego/index.html', 'utf8').replace(/^[\s\S]*<body[^>]*>|<\/body>[\s\S]*$/g, '').replace(/<script[\s\S]*?<\/script>/g, '');
    blankGame(); game.economy = true;
  });
  it('abre em todo prédio, nos três estágios, com nome, barra e botão', () => {
    const list = /** @type {[string, any, string[]][]} */ ([
      ['factory', addFactory(6, 6), ['Oficina', 'Fábrica', 'Indústria']], ['farm', addFarm(12, 6), ['Sítio', 'Fazenda', 'Agroindústria']], ['depot', addDepot(18, 6), ['Garagem', 'Transportadora', 'Central de cargas']],
      ['shop', addShop('mall', 6, 12), ['Lojinha', 'Galeria', 'Shopping']], ['shop', addShop('supermarket', 12, 12), ['Mercadinho', 'Mercado', 'Supermercado']]]);
    farmTrucks();
    for (const [kind, ref, names] of list) names.forEach((name, lvl) => {
      ref.lvl = lvl; openInspector({ kind, ref });
      expect(text('inspTitle')).toBe(`${name} ${ref.id}`); expect(text('inspectorCard')).toContain(`ESTÁGIO ${lvl + 1} DE 3`); expect(text('btnUpgrade')).toContain(lvl === 2 ? 'máximo' : 'Ampliar');
      expect(document.getElementById('inspectorCard')?.classList.contains('hidden')).toBe(false);
    });
  });
  it('abre em casa e em cada caminhão', () => {
    const h = addHome(6, 6, 1, 1); addFactory(10, 6); addFarm(16, 6); addDepot(22, 6); farmTrucks();
    openInspector({ kind: 'home', ref: h }); expect(text('inspTitle')).toContain('Residência');
    for (const t of game.trucks) { openInspector({ kind: 'truck', ref: t }); expect(text('inspTitle')).toContain('Caminhão'); }
    expect(game.trucks.length).toBeGreaterThan(1);
  });
});
