import { describe, it, expect } from 'vitest';
import { LEVELS } from '../src/levels.js';
import { parse, path, solid, canSee } from '../src/world.js';
import { newGame, step, sees, check, solve, context, stars, HERO, KINDS } from '../src/sim.js';

const idle = { x: 0, y: 0 };
/** @param {any} g @param {number} s @param {(g:any)=>any} [inp] */
function run(g, s, inp = () => idle) { for (let t = 0; t < s; t += 1 / 60) step(g, inp(g), 1 / 60); }

describe('fases', () => {
  for (const L of LEVELS) {
    describe(L.name, () => {
      const W = parse(L.map);
      it('mapa retangular, fechado por paredes, com começo e porta', () => {
        for (const row of L.map) expect(row.length).toBe(L.map[0].length);
        for (let x = 0; x < W.w; x++) { expect('#E').toContain(L.map[0][x]); expect('#E').toContain(L.map[W.h - 1][x]); }
        for (let y = 0; y < W.h; y++) { expect('#E').toContain(L.map[y][0]); expect('#E').toContain(L.map[y][W.w - 1]); }
        expect(L.map.join('').split('S').length - 1).toBe(1);
        expect(L.map.join('').split('E').length - 1).toBe(1);
      });
      it('tem um bilhete para cada pista e uma ronda para cada monstro', () => {
        expect(W.notes.length).toBe(L.notes.length);
        expect(W.spawns.length).toBe(L.monsters.length);
        for (const mo of L.monsters) for (const c of mo.route) expect(W.points[c], `ponto ${c}`).toBeTruthy();
      });
      it('dá para pegar tudo e chegar na porta (o cartão antes da porta trancada)', () => {
        const noDoors = (tx, ty) => solid(W, tx, ty) || L.map[ty][tx] === 'D';
        const exitSide = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: W.exit.x + dx + 0.5, y: W.exit.y + dy + 0.5 }))
          .filter((p) => p.x > 0 && p.y > 0 && p.x < W.w && p.y < W.h && !solid(W, Math.floor(p.x), Math.floor(p.y)))[0];
        expect(exitSide).toBeTruthy();
        const reach = (to, blk) => (Math.floor(to.x) === Math.floor(W.start.x) && Math.floor(to.y) === Math.floor(W.start.y)) || path(W, W.start, to, blk).length > 0;
        for (const k of W.keys) expect(reach(k, noDoors)).toBe(true);
        const withKey = (tx, ty) => L.map[ty][tx] !== 'D' && solid(W, tx, ty);
        const blk = W.keys.length ? withKey : noDoors;
        for (const t of [...W.notes, ...W.gears, ...W.lockers, ...W.checkpoints, exitSide]) expect(reach(t, blk), JSON.stringify(t)).toBe(true);
        // monstros conseguem fazer a ronda sem passar por porta trancada
        W.spawns.forEach((s, i) => {
          for (const c of L.monsters[i].route) {
            const p = W.points[c];
            if (Math.floor(p.x) !== Math.floor(s.x) || Math.floor(p.y) !== Math.floor(s.y)) expect(path(W, s, p).length, `monstro ${i} até ${c}`).toBeGreaterThan(0);
          }
        });
      });
      it('começo e bandeirinhas longe de onde os monstros nascem', () => {
        for (const c of [W.start, ...W.checkpoints]) for (const m of W.spawns) expect(Math.hypot(c.x - m.x, c.y - m.y)).toBeGreaterThanOrEqual(6);
      });
      it('a resposta certa abre e a errada não', () => {
        expect(check(L.puzzle, L.puzzle.answer)).toBe(true);
        const wrong = L.puzzle.type === 'codigo' ? '0' : L.puzzle.type === 'escolha' ? L.puzzle.options.find((o) => o !== L.puzzle.answer)
          : L.puzzle.type === 'alavancas' ? L.puzzle.answer.map((v) => !v) : [...L.puzzle.answer].reverse();
        expect(check(L.puzzle, wrong)).toBe(false);
      });
    });
  }
  it('a senha da Sala das Engrenagens é mesmo o número de engrenagens', () => {
    const L = LEVELS.find((l) => l.id === 'engrenagens');
    expect(String(parse(L.map).gears.length)).toBe(L.puzzle.answer);
  });
});

describe('Heitor', () => {
  it('não atravessa parede, nem correndo contra ela', () => {
    const g = newGame(0);
    run(g, 3, () => ({ x: -1, y: 0, run: true }));
    expect(g.hero.x).toBeGreaterThanOrEqual(1 + HERO.r - 0.01);
  });
  it('correr gasta fôlego; cansado, só anda até recuperar', () => {
    const g = newGame(0);
    g.monsters.length = 0;
    run(g, HERO.stamina + 0.2, () => ({ x: 0, y: 1, run: true }));
    expect(g.hero.tired).toBe(true);
    expect(g.hero.running).toBe(false);
    run(g, 2.5);
    expect(g.hero.tired).toBe(false);
  });
  it('pega bilhete passando por cima', () => {
    const g = newGame(0);
    g.monsters.length = 0;
    Object.assign(g.hero, { x: g.W.notes[0].x, y: g.W.notes[0].y });
    step(g, idle, 1 / 60);
    expect(g.notes[0]).toBe(true);
  });
  it('porta trancada só abre com o cartão', () => {
    const g = newGame(2);
    g.monsters.length = 0;
    const d = { x: 18.5, y: 6.5 }; // em frente à porta D da linha 7
    Object.assign(g.hero, d);
    run(g, 0.5, () => ({ x: 0, y: 1 }));
    expect(g.W.tiles[7][18]).toBe('D');
    g.hasKey = true;
    Object.assign(g.hero, d);
    run(g, 0.5, () => ({ x: 0, y: 1 }));
    expect(g.W.tiles[7][18]).toBe('.');
  });
});

describe('monstros', () => {
  /** Uma sala vazia com um monstro e o Heitor. */
  function room(kind, hx, hy) {
    const g = newGame(0);
    g.hero.grace = 0;
    const m = g.monsters[0];
    Object.assign(m, { kind, x: 10.5, y: 9.5, a: 0, home: { x: 10.5, y: 9.5 }, route: [], state: 'patrol' });
    Object.assign(g.hero, { x: hx, y: hy });
    return { g, m };
  }
  it('enxerga o Heitor perto, mas não através da parede', () => {
    const { g, m } = room('gosma', 12.5, 9.5);
    expect(sees(g, m)).toBe(true);
    Object.assign(g.hero, { x: 10.5, y: 7.5 }); // atrás da parede da linha 8
    expect(canSee(g.W, m.x, m.y, g.hero.x, g.hero.y)).toBe(false);
    expect(sees(g, m)).toBe(false);
  });
  it('o robô não vê pelas costas enquanto faz a ronda', () => {
    const { g, m } = room('robo', 6.5, 9.5);
    m.a = 0; // olhando para a direita, Heitor à esquerda
    expect(sees(g, m)).toBe(false);
    m.a = Math.PI;
    expect(sees(g, m)).toBe(true);
  });
  it('ninguém vê o Heitor dentro do armário', () => {
    const { g, m } = room('gosma', 11.5, 9.5);
    g.hero.hidden = true;
    expect(sees(g, m)).toBe(false);
  });
  it('quem fica parado é pego e volta ao ponto salvo', () => {
    const { g } = room('robo', 8.5, 9.5);
    g.monsters[0].a = Math.PI;
    run(g, 3);
    expect(g.caught).toBe(1);
    expect(g.hero.x).toBeCloseTo(g.checkpoint.x);
  });
  it('correndo dá para fugir do robô; andando, da gosma', () => {
    expect(HERO.run).toBeGreaterThan(KINDS.robo.chase);
    expect(HERO.walk).toBeLessThan(KINDS.robo.chase);
    expect(HERO.walk).toBeGreaterThan(KINDS.gosma.chase);
  });
  it('perde o Heitor de vista, procura e volta para a ronda', () => {
    const { g, m } = room('gosma', 12.5, 9.5);
    step(g, idle, 1 / 60);
    expect(m.state).toBe('chase');
    g.hero.hidden = true;
    run(g, 8);
    expect(g.caught).toBe(0);
    expect(['return', 'patrol']).toContain(m.state);
  });
});

describe('fim da fase', () => {
  it('perto da porta o botão abre o enigma; resolver termina a fase', () => {
    const g = newGame(0);
    g.monsters.length = 0;
    Object.assign(g.hero, { x: g.W.exit.x - 0.5, y: g.W.exit.y + 0.5 });
    expect(context(g)).toBe('porta');
    step(g, { x: 0, y: 0, use: true }, 1 / 60);
    expect(g.events.some((e) => e.e === 'puzzle')).toBe(true);
    solve(g);
    expect(g.won).toBe(true);
    expect(stars(g)).toBe(3);
  });
  it('no armário o botão esconde e depois tira de lá', () => {
    const g = newGame(0);
    g.monsters.length = 0;
    Object.assign(g.hero, { x: g.W.lockers[0].x + 0.3, y: g.W.lockers[0].y });
    expect(context(g)).toBe('esconder');
    step(g, { x: 0, y: 0, use: true }, 1 / 60);
    expect(g.hero.hidden).toBe(true);
    run(g, 0.5, () => ({ x: 1, y: 0 }));
    expect(g.hero.x).toBeCloseTo(g.W.lockers[0].x); // escondido não anda
    step(g, { x: 0, y: 0, use: true }, 1 / 60);
    expect(g.hero.hidden).toBe(false);
  });
});
