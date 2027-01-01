import { describe, it, expect, beforeEach } from 'vitest';
import { blankGame, run } from './helpers.js';
import { game } from '../src/state.js';
import { research, techStatus, techMod, addRp, TECHS, BRANCHES, BASE } from '../src/tech.js';
import { addFactory, addShop, addHome, nextXp, population } from '../src/zones.js';
import { layPath } from '../src/roads.js';
import { startEvent, speedFactor } from '../src/events.js';
import { step } from '../src/sim.js';
import { weekPackages, choosePackage } from '../src/setup.js';
import { serialize, deserialize } from '../src/save.js';

describe('árvore tecnológica', () => {
  beforeEach(() => blankGame());

  it('seis ramos de seis níveis, cada um exigindo o anterior', () => {
    expect(BRANCHES.length).toBe(6); expect(TECHS.length).toBe(36); expect(new Set(TECHS.map((t) => t.id)).size).toBe(36);
    for (const b of BRANCHES) {
      const ts = TECHS.filter((t) => t.branch === b.id).sort((x, y) => x.tier - y.tier);
      expect(ts.map((t) => t.tier)).toEqual([1, 2, 3, 4, 5, 6]);
      for (let i = 1; i < 6; i++) expect(ts[i].req).toBe(ts[i - 1].id);
    }
  });

  it('pesquisar custa pontos e respeita a ordem do ramo', () => {
    expect(techStatus('galpao')).toBe('locked');
    expect(techStatus('esteira')).toBe('short');
    game.rp = 100;
    expect(research('esteira')).toBe(true);
    expect(game.rp).toBe(70);
    expect(techStatus('esteira')).toBe('owned');
    expect(research('esteira')).toBe(false);
    expect(techStatus('galpao')).toBe('ok');
  });

  it('capacidades valem para prédios existentes e novos', () => {
    const f = addFactory(10, 10);
    game.rp = 1000;
    research('esteira');
    research('galpao');
    expect(f.maxGoods).toBe(BASE.factoryCap + 3);
    expect(addFactory(20, 10).maxGoods).toBe(BASE.factoryCap + 3);
    research('gondolas');
    expect(addShop('mall', 5, 15).maxGoods).toBe(15);
  });

  it('Usina de Asfalto dá asfalto agora e na verba semanal', () => {
    game.rp = 1000;
    const road = game.inventory.road;
    research('usina');
    expect(game.inventory.road).toBe(road + 10);
    const [pkg] = weekPackages();
    choosePackage(pkg);
    expect(game.inventory.road).toBe(road + 10 + pkg.road + 4);
  });

  it('Plano Diretor: bairros evoluem com menos viagens e 3 pacotes semanais', () => {
    game.rp = 1000;
    for (const id of ['usina', 'premoldado', 'urbanismo']) research(id);
    expect(nextXp(1)).toBe(3);
    expect(weekPackages().length).toBe(3);
    const h = addHome(4, 4);
    h.xp = 0;
  });

  it('ramo Cidade: mais pesquisa, contratempos curtos, sem alagamento e mais moradores', () => {
    game.tech = ['laboratorio']; for (let i = 0; i < 5; i++) addRp(1);
    expect(game.rp).toBe(6);
    addFactory(10, 10); addHome(4, 4); const before = population();
    game.tech = ['laboratorio', 'defesacivil', 'escola', 'drenagem', 'universidade', 'metropole'];
    expect(startEvent('greve', 50)?.left).toBeCloseTo(30); expect(population()).toBe(Math.floor(before * 1.2)); game.event = null;
    game.water[9][8] = true; layPath([[8, 8], [12, 8]]); startEvent('chuva');
    expect([...game.edges.values()].some((e) => e.flooded)).toBe(false); expect(speedFactor()).toBeGreaterThan(0.9);
  });

  it('viagens e entregas geram pontos de pesquisa', () => {
    game.mode = 'creative';
    addFactory(20, 8);
    addShop('supermarket', 6, 8);
    addHome(12, 4);
    layPath([[12, 4], [12, 9], [20, 9]]);
    layPath([[12, 9], [6, 9]]);
    run(step, 90);
    expect(game.rp).toBeGreaterThan(5);
  });

  it('a pesquisa fica salva', () => {
    game.rp = 500;
    research('motores');
    const d = JSON.parse(JSON.stringify(serialize()));
    deserialize(d);
    expect(game.tech).toEqual(['motores']);
    expect(game.rp).toBe(470);
    expect(techMod('carSpeed')).toBeCloseTo(0.12);
  });
});

describe('loja de pesquisa', () => {
  beforeEach(() => blankGame());

  it('troca pontos por material e encarece a próxima compra', async () => {
    const { buyWithRp, shopCost } = await import('../src/tech.js');
    game.rp = 100;
    const road = game.inventory.road;
    expect(shopCost('road')).toBe(25);
    expect(buyWithRp('road')).toBe(true);
    expect(game.inventory.road).toBe(road + 10);
    expect(game.rp).toBe(75);
    expect(shopCost('road')).toBe(29);
    game.rp = 10;
    expect(buyWithRp('road')).toBe(false);
  });
});
