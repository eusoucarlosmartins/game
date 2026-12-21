import { describe, it, expect } from 'vitest';
import { stage, STAGES, UPGRADES, MAX_LEVEL, upgradeCost, upgradeEffects, reward, stars, totalUpgradeCost, valid, parShots } from '../src/campaign.js';
import { buildTrack, nearest, onTrack } from '../src/track.js';
import { newRace, flick, step, CAP } from '../src/race.js';
import { newMeter, METER } from '../src/meter.js';

describe('as 40 fases', () => {
  it('todas existem, com pista válida, largada dentro e a mesma pista sempre', () => {
    for (let n = 1; n <= STAGES; n++) {
      const st = stage(n);
      const T = buildTrack(st.def);
      expect(valid(T, st.def.width), `fase ${n}`).toBe(true);
      const R = newRace(st.def, [{ name: 'eu', color: '#f00', emblem: '⭐' }, ...st.rivals]);
      for (const c of R.caps) expect(onTrack(R.T, c.x, c.y, CAP.r), `fase ${n}`).toBe(true);
      for (const s of st.def.stones || []) expect(nearest(T, s.x, s.y).dist).toBeLessThan(T.half);
      for (const p of st.def.patches || []) expect(nearest(T, p.x, p.y).dist).toBeLessThan(T.half);
      expect(st.par).toBeGreaterThan(3);
    }
    expect(JSON.stringify(stage(7).def)).toBe(JSON.stringify(stage(7).def));
  });
  it('fica mais difícil: pista mais estreita, mais rivais e rivais mais certeiros', () => {
    expect(stage(40).def.width).toBeLessThan(stage(1).def.width);
    expect(stage(36).rivals.length).toBeGreaterThan(stage(2).rivals.length);
    expect(stage(39).skill.aim).toBeLessThan(stage(1).skill.aim);
    expect(stage(10).kind).toBe('chefe');
    expect(stage(5).kind).toBe('relogio');
    expect(stage(5).rivals.length).toBe(0);
  });
  it('cada bairro tem o seu piso (asfalto, barro com pedras, lama, grama)', () => {
    expect(stage(3).def.surface).toBe('asfalto');
    expect((stage(15).def.stones || []).length).toBeGreaterThan(0);
    expect((stage(25).def.patches || []).some((p) => p.surface === 'lama')).toBe(true);
    expect(stage(33).def.surface).toBe('grama');
  });
});

describe('oficina', () => {
  it('preço sobe a cada nível', () => {
    for (let l = 1; l < MAX_LEVEL; l++) expect(upgradeCost(l)).toBeGreaterThan(upgradeCost(l - 1));
  });
  it('cada melhoria muda algo de verdade', () => {
    const z = upgradeEffects({}), m = upgradeEffects(Object.fromEntries(UPGRADES.map((u) => [u.id, MAX_LEVEL])));
    expect(m.green).toBeGreaterThan(z.green);
    expect(m.needle).toBeLessThan(z.needle);
    expect(m.mass).toBeGreaterThan(z.mass);
    expect(m.grip).toBeLessThan(z.grip);
    expect(m.vmul).toBeGreaterThan(z.vmul);
    expect(newMeter(false, m).green).toBeGreaterThan(METER.green);
  });
  it('peso: a tampinha pesada empurra a leve, e não o contrário', () => {
    const def = { ...stage(1).def, width: 400, patches: [], stones: [] };
    const push = (heavy) => {
      const R = newRace(def, [{ name: 'a', color: '#f00', emblem: '⭐', mass: heavy ? 1.75 : 1 }, { name: 'b', color: '#00f', emblem: '⭐' }]);
      Object.assign(R.caps[0], { x: 0, y: 0, progress: 10 }); Object.assign(R.caps[1], { x: 3, y: 0, progress: 13 });
      flick(R, 0, 0.5);
      for (let k = 0; k < 900 && R.phase === 'moving'; k++) step(R, 1 / 60);
      return R.caps[1].x - 3;
    };
    expect(push(true)).toBeGreaterThan(push(false));
  });
  it('força: mesma barra, tampinha vai mais longe', () => {
    const def = { ...stage(31).def, width: 400, patches: [], stones: [] };
    const far = (vmul) => {
      const R = newRace(def, [{ name: 'a', color: '#f00', emblem: '⭐', vmul }]);
      const x0 = R.caps[0].x;
      flick(R, 0, 0.8);
      for (let k = 0; k < 900 && R.phase === 'moving'; k++) step(R, 1 / 60);
      return Math.abs(R.caps[0].x - x0);
    };
    expect(far(1.2)).toBeGreaterThan(far(1) * 1.3);
  });
});

describe('economia equilibrada', () => {
  /** Joga a campanha toda com um resultado "típico" e vê quanto juntou. */
  function earn(starsPerStage, winEvery = 1) {
    let coins = 0;
    for (let n = 1; n <= STAGES; n++) {
      const st = stage(n);
      // perde e repete a fase algumas vezes (fica em 2º), depois vence
      for (let lose = 0; lose < winEvery - 1; lose++) coins += reward(st, { won: false, place: 2, shots: 99, outs: 3 }, 0).total;
      const shots = starsPerStage >= 2 ? st.par : st.par + 5;
      coins += reward(st, { won: true, place: 1, shots, outs: starsPerStage >= 3 ? 0 : 1 }, 0).total;
    }
    return coins;
  }
  it('jogando bem (3 estrelas) dá para comprar tudo; jogando médio, quase tudo', () => {
    const all = totalUpgradeCost();
    expect(earn(3)).toBeGreaterThanOrEqual(all);
    expect(earn(1)).toBeGreaterThan(all * 0.6);
    expect(earn(1)).toBeLessThan(all); // não sobra: tem que escolher o que melhorar
  });
  it('no fim do 1º bairro dá para comprar uns 5 níveis baratos', () => {
    let coins = 0;
    for (let n = 1; n <= 10; n++) coins += reward(stage(n), { won: true, place: 1, shots: stage(n).par + 3, outs: 1 }, 0).total;
    let bought = 0;
    const lvl = [0, 0, 0, 0, 0];
    while (true) {
      const i = lvl.indexOf(Math.min(...lvl));
      const c = upgradeCost(lvl[i]);
      if (c > coins) break;
      coins -= c; lvl[i]++; bought++;
    }
    expect(bought).toBeGreaterThanOrEqual(4);
    expect(bought).toBeLessThanOrEqual(9);
  });
  it('repetir fase vencida paga menos, mas paga', () => {
    const st = stage(12);
    const first = reward(st, { won: true, place: 1, shots: st.par, outs: 0 }, 0);
    const again = reward(st, { won: true, place: 1, shots: st.par, outs: 0 }, 3);
    expect(again.total).toBeLessThan(first.total);
    expect(again.total).toBeGreaterThan(0);
    expect(again.bonus).toBe(0);
  });
  it('estrelas: vencer = 1; dentro do par = 2; sem sair = 3', () => {
    const st = stage(4);
    expect(stars(st, { won: false, place: 2, shots: 1, outs: 0 })).toBe(0);
    expect(stars(st, { won: true, place: 1, shots: st.par + 4, outs: 0 })).toBe(1);
    expect(stars(st, { won: true, place: 1, shots: st.par, outs: 2 })).toBe(2);
    expect(stars(st, { won: true, place: 1, shots: st.par, outs: 0 })).toBe(3);
    expect(parShots(st.def)).toBe(st.par);
  });
});
