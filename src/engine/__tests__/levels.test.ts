import { describe, expect, it } from 'vitest';
import { CAMPAIGN_CHAPTERS, CAMPAIGN_LEVELS, TUTORIAL_LESSONS } from '../levels';
import { verifyLevel } from '../solver';

describe('curated lessons & 24 campaign levels', () => {
  it('provides 4 interactive lesson boards passing BFS & anti-bypass', () => {
    expect(TUTORIAL_LESSONS).toHaveLength(4);
    for (const lesson of TUTORIAL_LESSONS) {
      const res = verifyLevel(lesson);
      expect(res.valid, `${lesson.id}: ${res.reason}`).toBe(true);
      expect(res.par, `${lesson.id} par mismatch`).toBe(lesson.par);
    }
  });

  it('provides 4 chapters x 6 levels = 24 unique campaign levels', () => {
    expect(CAMPAIGN_CHAPTERS).toHaveLength(4);
    expect(CAMPAIGN_LEVELS).toHaveLength(24);
    const ids = new Set(CAMPAIGN_LEVELS.map((l) => l.id));
    expect(ids.size).toBe(24);
  });

  it('verifies every campaign level is solvable with exact par and no rule bypass', () => {
    for (const level of CAMPAIGN_LEVELS) {
      const res = verifyLevel(level);
      expect(res.valid, `${level.id} (${level.name}): ${res.reason}`).toBe(true);
      expect(res.par, `${level.id} (${level.name}) par mismatch`).toBe(level.par);
    }
  });

  it('has zero overlapping walls, gates, hero, goal, or blocks on all 28 boards', () => {
    for (const lv of [...TUTORIAL_LESSONS, ...CAMPAIGN_LEVELS]) {
      const wallSet = new Set(lv.walls);
      const gateSet = new Set(lv.gates);
      const heroKey = `${lv.hero.x},${lv.hero.y}`;
      const goalKey = `${lv.goal.x},${lv.goal.y}`;
      expect(heroKey).not.toBe(goalKey);
      expect(wallSet.has(heroKey)).toBe(false);
      expect(wallSet.has(goalKey)).toBe(false);
      expect(gateSet.has(heroKey)).toBe(false);
      expect(gateSet.has(goalKey)).toBe(false);
      for (const w of lv.walls) expect(gateSet.has(w), `${lv.id} wall+gate ${w}`).toBe(false);
      for (const s of lv.sockets) {
        const sk = `${s.x},${s.y}`;
        expect(wallSet.has(sk), `${lv.id} socket on wall ${sk}`).toBe(false);
        expect(gateSet.has(sk), `${lv.id} socket on gate ${sk}`).toBe(false);
      }
      const blockKeys = new Set<string>();
      for (const b of lv.blocks) {
        const bk = `${b.x},${b.y}`;
        expect(blockKeys.has(bk), `${lv.id} duplicate block ${bk}`).toBe(false);
        blockKeys.add(bk);
        expect(bk).not.toBe(heroKey);
        expect(bk).not.toBe(goalKey);
        expect(wallSet.has(bk), `${lv.id} block on wall ${bk}`).toBe(false);
        expect(gateSet.has(bk), `${lv.id} block on gate ${bk}`).toBe(false);
      }
    }
  });
});
