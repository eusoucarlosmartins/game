import { describe, it, expect } from 'vitest';
import { blankGame } from './helpers.js';
import { layPath, eraseAt } from '../src/roads.js';
import { addBusLine, lineRuns } from '../src/transit.js';

describe('desenho da linha de ônibus', () => {
  it('segue as ruas, e some se a rua for cortada', () => {
    blankGame(); layPath([[4, 4], [10, 4], [10, 9]]);
    const line = addBusLine({ x: 4, y: 4 }, { x: 10, y: 9 });
    const runs = lineRuns(/** @type {any} */ (line));
    expect(runs.length).toBe(1); expect(runs[0].length).toBe(12); expect(runs[0]).toContainEqual([10.5, 4.5]);
    eraseAt(7, 4); expect(lineRuns(/** @type {any} */ (line))).toEqual([]);
  });
});
