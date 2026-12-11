import { describe, it, expect, beforeEach } from 'vitest';
import { game, setRandom, mulberry32 } from '../src/state.js';
import { startGame } from '../src/setup.js';
import { buildEdge } from '../src/roads.js';
import { SAVE_KEY, serialize } from '../src/save.js';
import { listSlots, saveSlot, loadSlot, deleteSlot, renameSlot, duplicateSlot, exportSlot, importSlot, current, MAX_SLOTS } from '../src/slots.js';

describe('vários saves', () => {
  beforeEach(() => {
    localStorage.clear();
    current.id = null;
    setRandom(mulberry32(9));
    startGame({ mode: 'career', map: 'valley' });
  });

  it('salvar cria a cidade e salvar de novo atualiza a mesma', () => {
    const a = saveSlot();
    expect(a.ok).toBe(true);
    game.sales = 42;
    const b = saveSlot();
    expect(b.ok && a.ok && b.id === a.id).toBe(true);
    const list = listSlots();
    expect(list.length).toBe(1);
    expect(list[0].sales).toBe(42);
    expect(list[0].name).toMatch(/Vale Industrial/);
  });

  it('duas cidades diferentes ficam separadas e carregam certo', () => {
    buildEdge(3, 5, 4, 5);
    const a = /** @type {any} */ (saveSlot());
    startGame({ mode: 'creative', map: 'bay' });
    current.id = null;
    const b = /** @type {any} */ (saveSlot());
    expect(listSlots().length).toBe(2);
    expect(loadSlot(a.id)).toBe(true);
    expect(game.map).toBe('valley');
    expect(game.edges.size).toBe(1);
    expect(current.id).toBe(a.id);
    expect(loadSlot(b.id)).toBe(true);
    expect(game.mode).toBe('creative');
  });

  it('limite de espaços, renomear, duplicar e excluir', () => {
    for (let i = 0; i < MAX_SLOTS; i++) expect(saveSlot({ asNew: true }).ok).toBe(true);
    expect(saveSlot({ asNew: true })).toEqual({ ok: false, reason: 'full' });
    const id = listSlots()[0].id;
    expect(duplicateSlot(id)).toBeNull(); // cheio
    deleteSlot(id);
    expect(listSlots().length).toBe(MAX_SLOTS - 1);
    const other = listSlots()[0].id;
    expect(renameSlot(other, '  Floripa  ')).toBe(true);
    expect(listSlots().find((s) => s.id === other)?.name).toBe('Floripa');
    const dup = duplicateSlot(other);
    expect(dup).not.toBeNull();
    expect(listSlots().find((s) => s.id === dup)?.name).toBe('Floripa (cópia)');
  });

  it('exportar e importar como arquivo', () => {
    buildEdge(3, 5, 4, 5);
    const a = /** @type {any} */ (saveSlot({ name: 'Joinville' }));
    const file = /** @type {string} */ (exportSlot(a.id));
    deleteSlot(a.id);
    const r = /** @type {any} */ (importSlot(file));
    expect(r.ok).toBe(true);
    expect(listSlots()[0].name).toBe('Joinville');
    expect(loadSlot(r.id)).toBe(true);
    expect(game.edges.size).toBe(1);
    expect(importSlot('{"nada":1}')).toEqual({ ok: false, reason: 'invalid' });
    expect(importSlot('não é json')).toEqual({ ok: false, reason: 'invalid' });
  });

  it('o save único antigo vira a primeira cidade da lista', () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify(serialize()));
    const list = listSlots();
    expect(list.length).toBe(1);
    expect(list[0].name).toBe('Minha cidade');
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();
    expect(loadSlot(list[0].id)).toBe(true);
  });

  it('não salva cidade que já perdeu', () => {
    game.over = true;
    expect(saveSlot().ok).toBe(false);
  });
});
