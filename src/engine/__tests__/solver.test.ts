import { describe, expect, it } from 'vitest';
import { createPrng } from '../prng';
import { solveLevel, verifyLevel } from '../solver';
import type { LevelDef } from '../types';

describe('solver & verifier', () => {
  it('produces deterministic PRNG streams from string seeds', () => {
    const a = createPrng('2026-12-20');
    const b = createPrng('2026-12-20');
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it('finds exact par and passes anti-bypass when WRAP chip is required', () => {
    const validWrap: LevelDef = {
      id: 'd1',
      name: 'Wrap Test',
      par: 5,
      walls: ['3,0', '3,1', '3,2', '3,3', '3,4'],
      gates: [],
      sockets: [{ x: 1, y: 1 }],
      hero: { x: 0, y: 2 },
      goal: { x: 4, y: 2 },
      blocks: [{ x: 1, y: 2, rule: 'WRAP' }],
    };
    const res = verifyLevel(validWrap);
    expect(res.valid).toBe(true);
    expect(res.par).toBe(5);
  });

  it('rejects bypassable levels where a placed chip is not needed', () => {
    const bypassable: LevelDef = {
      id: 'bad',
      name: 'Bypassable',
      par: 4,
      walls: ['3,0', '3,1', '3,3', '3,4'],
      gates: [],
      sockets: [{ x: 1, y: 1 }],
      hero: { x: 0, y: 2 },
      goal: { x: 4, y: 2 },
      blocks: [{ x: 1, y: 2, rule: 'WRAP' }],
    };
    const res = verifyLevel(bypassable);
    expect(res.valid).toBe(false);
  });

  it('detects when one chip in a 2-chip puzzle is redundant', () => {
    const extraChip: LevelDef = {
      id: 'extra',
      name: 'Extra Chip',
      par: 5,
      walls: ['3,0', '3,1', '3,2', '3,3', '3,4'],
      gates: [],
      sockets: [
        { x: 1, y: 1 },
        { x: 0, y: 4 },
      ],
      hero: { x: 0, y: 2 },
      goal: { x: 4, y: 2 },
      blocks: [
        { x: 1, y: 2, rule: 'WRAP' },
        { x: 1, y: 4, rule: 'SLIDE' },
      ],
    };
    const solveAll = solveLevel(extraChip);
    expect(solveAll.solvable).toBe(true);
    const res = verifyLevel(extraChip);
    expect(res.valid).toBe(false);
  });
});
