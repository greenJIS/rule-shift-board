import { describe, expect, it } from 'vitest';
import {
  DAILY_EPOCH_UTC,
  generateDailyBoard,
  generateEndlessBoard,
  getCuratedFallbackBoard,
  getDailyNumber,
  getDailyTier,
  getDateFromDailyNumber,
} from '../generator';
import { verifyLevel } from '../solver';

describe('daily & endless generator', () => {
  it('computes daily numbering from 2026-12-20 UTC epoch', () => {
    expect(DAILY_EPOCH_UTC).toBe('2026-12-20');
    expect(getDailyNumber('2026-12-20')).toBe(1);
    expect(getDailyNumber('2026-12-21')).toBe(2);
    expect(getDateFromDailyNumber(1)).toBe('2026-12-20');
    expect(getDateFromDailyNumber(2)).toBe('2026-12-21');
  });

  it('maps weekly difficulty curve across Mon-Sun', () => {
    // 2026-12-20 is Sunday -> 3R
    expect(getDailyTier('2026-12-20')).toBe('3R');
    // 2026-12-21 Monday -> 1R
    expect(getDailyTier('2026-12-21')).toBe('1R');
    // 2026-12-23 Wednesday -> 2R
    expect(getDailyTier('2026-12-23')).toBe('2R');
  });

  it('generates deterministic, BFS-verified daily boards', () => {
    const a = generateDailyBoard('2026-12-20');
    const b = generateDailyBoard('2026-12-20');
    expect(a).toEqual(b);
    const v = verifyLevel(a);
    expect(v.valid, v.reason).toBe(true);
    expect(v.par).toBe(a.par);
  });

  it('generates BFS-verified endless boards for 1R, 2R, and 3R tiers', () => {
    for (const tier of ['1R', '2R', '3R'] as const) {
      const board = generateEndlessBoard(tier, `seed-${tier}-1`);
      const v = verifyLevel(board);
      expect(v.valid, `${tier}: ${v.reason}`).toBe(true);
      expect(v.par).toBe(board.par);
    }
  });

  it('provides an instant curated fallback board without running procedural search', () => {
    const start = performance.now();
    const board = getCuratedFallbackBoard('3R', 'slow-device', 'fb-1', 'Fallback 3R');
    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(25);
    const v = verifyLevel(board);
    expect(v.valid, v.reason).toBe(true);
    expect(v.par).toBe(board.par);
  });

  it('generates valid verified daily boards for 14 consecutive UTC days', () => {
    for (let day = 0; day < 14; day++) {
      const dateStr = getDateFromDailyNumber(1 + day);
      const board = generateDailyBoard(dateStr);
      const v = verifyLevel(board);
      expect(v.valid, `${dateStr}: ${v.reason}`).toBe(true);
      expect(v.par).toBe(board.par);
    }
  });

  it('stress-tests 30 endless seeds across 1R/2R/3R with zero entity overlaps', () => {
    for (const tier of ['1R', '2R', '3R'] as const) {
      for (let i = 0; i < 10; i++) {
        const board = generateEndlessBoard(tier, `stress-${i}`);
        const v = verifyLevel(board);
        expect(v.valid, `${tier}-${i}: ${v.reason}`).toBe(true);
        expect(v.par).toBe(board.par);
        const wallSet = new Set(board.walls);
        const gateSet = new Set(board.gates);
        const heroKey = `${board.hero.x},${board.hero.y}`;
        const goalKey = `${board.goal.x},${board.goal.y}`;
        expect(wallSet.has(heroKey)).toBe(false);
        expect(wallSet.has(goalKey)).toBe(false);
        expect(gateSet.has(heroKey)).toBe(false);
        for (const b of board.blocks) {
          const bk = `${b.x},${b.y}`;
          expect(wallSet.has(bk)).toBe(false);
          expect(gateSet.has(bk)).toBe(false);
        }
      }
    }
  });
});
