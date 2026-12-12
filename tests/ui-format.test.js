import { describe, it, expect } from 'vitest';
import { short } from '../src/ui.js';

describe('placar', () => {
  it('abrevia números grandes', () => {
    expect(short(999)).toBe('999');
    expect(short(1500)).toBe('1,5k');
    expect(short(2826)).toBe('2,8k');
    expect(short(12400)).toBe('12k');
    expect(short(2_350_000)).toBe('2,3M');
  });
});
