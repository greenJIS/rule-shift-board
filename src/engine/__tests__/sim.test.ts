import { describe, expect, it } from 'vitest';
import { computeActiveRules, createInitialState, stepMove, undoMove } from '../sim';
import type { LevelDef } from '../types';

const baseLevel = (overrides: Partial<LevelDef> = {}): LevelDef => ({
  id: 'test',
  name: 'Test',
  par: 5,
  walls: [],
  gates: [],
  sockets: [{ x: 1, y: 1 }],
  hero: { x: 0, y: 2 },
  goal: { x: 4, y: 2 },
  blocks: [{ x: 1, y: 2, rule: 'WRAP' }],
  ...overrides,
});

describe('sim rule engine', () => {
  it('wraps hero and pushed chip across board boundaries when WRAP active', () => {
    const lv = baseLevel({
      sockets: [{ x: 0, y: 0 }],
      blocks: [
        { x: 0, y: 0, rule: 'WRAP' },
        { x: 4, y: 2, rule: 'PHASE' },
      ],
      hero: { x: 3, y: 2 },
    });
    const res = stepMove(lv, createInitialState(lv), 'RIGHT');
    expect(res.moved).toBe(true);
    expect(res.state.hero).toEqual({ x: 4, y: 2 });
    expect(res.state.blocks[1]).toEqual({ x: 0, y: 2, rule: 'PHASE' });
  });

  it('allows stepping off a closed gate if PHASE turned off while standing on it, but blocks re-entry', () => {
    const lv = baseLevel({
      sockets: [{ x: 2, y: 2 }],
      gates: ['1,2'],
      hero: { x: 1, y: 2 },
      blocks: [{ x: 2, y: 2, rule: 'PHASE' }],
    });
    const s0 = createInitialState(lv);
    const s1 = stepMove(lv, s0, 'RIGHT');
    expect(s1.moved).toBe(true);
    expect(s1.state.hero).toEqual({ x: 2, y: 2 });
    expect(computeActiveRules(s1.state.blocks, lv.sockets).has('PHASE')).toBe(false);
    const s2 = stepMove(lv, s1.state, 'LEFT');
    expect(s2.moved).toBe(false);
  });

  it('caps WRAP + SLIDE unobstructed loop at 5 steps without infinite loop', () => {
    const lv = baseLevel({
      sockets: [
        { x: 0, y: 0 },
        { x: 0, y: 1 },
      ],
      blocks: [
        { x: 0, y: 0, rule: 'WRAP' },
        { x: 0, y: 1, rule: 'SLIDE' },
      ],
      hero: { x: 2, y: 3 },
      goal: { x: 4, y: 4 },
    });
    const res = stepMove(lv, createInitialState(lv), 'RIGHT');
    expect(res.moved).toBe(true);
    expect(res.stepsTaken).toBe(5);
    expect(res.state.hero).toEqual({ x: 2, y: 3 });
  });

  it('carry-pushes 1 chip across ice on SLIDE and stops at obstacle or second chip', () => {
    const lv = baseLevel({
      sockets: [{ x: 0, y: 0 }],
      blocks: [
        { x: 0, y: 0, rule: 'SLIDE' },
        { x: 2, y: 2, rule: 'WRAP' },
        { x: 4, y: 2, rule: 'PHASE' },
      ],
      hero: { x: 0, y: 2 },
      goal: { x: 4, y: 4 },
    });
    const res = stepMove(lv, createInitialState(lv), 'RIGHT');
    expect(res.moved).toBe(true);
    expect(res.state.hero).toEqual({ x: 2, y: 2 });
    expect(res.state.blocks[1]).toEqual({ x: 3, y: 2, rule: 'WRAP' });
  });

  it('spawns Ghost Twin on SPLIT activation at mirrored coord after slide, moves with Hero precedence, and despawns when SPLIT turns off', () => {
    const lv = baseLevel({
      sockets: [{ x: 2, y: 2 }],
      blocks: [{ x: 2, y: 1, rule: 'SPLIT' }],
      hero: { x: 2, y: 0 },
      goal: { x: 4, y: 4 },
    });
    const s1 = stepMove(lv, createInitialState(lv), 'DOWN');
    expect(s1.state.hero).toEqual({ x: 2, y: 1 });
    expect(s1.state.twin).toEqual({ x: 2, y: 3 });
    const s2 = stepMove(lv, s1.state, 'RIGHT');
    expect(s2.state.hero).toEqual({ x: 3, y: 1 });
    expect(s2.state.twin).toEqual({ x: 3, y: 3 });
    const reverted = undoMove(s2.state);
    expect(reverted.moves).toBe(1);
    expect(reverted.hero).toEqual({ x: 2, y: 1 });
    expect(reverted.twin).toEqual({ x: 2, y: 3 });
    // Move left, then up to push SPLIT off socket 2,2? Wait: chip is at 2,2, hero at 3,1; go left to 2,1 then down to push SPLIT to 2,3
    const s3 = stepMove(lv, s2.state, 'LEFT');
    const s4 = stepMove(lv, s3.state, 'DOWN');
    expect(s4.state.twin).toBeNull();
  });

  it('allows chips on EXIT without winning and wins when Hero steps onto EXIT even pushing a chip off EXIT', () => {
    const lv = baseLevel({
      sockets: [],
      blocks: [{ x: 3, y: 2, rule: 'WRAP' }],
      hero: { x: 2, y: 2 },
      goal: { x: 3, y: 2 },
    });
    const res = stepMove(lv, createInitialState(lv), 'RIGHT');
    expect(res.moved).toBe(true);
    expect(res.state.hero).toEqual({ x: 3, y: 2 });
    expect(res.state.blocks[0]).toEqual({ x: 4, y: 2, rule: 'WRAP' });
    expect(res.state.won).toBe(true);
  });

  it('resolves SPLIT mid-slide spawn cleanly at end of move without sliding the newly spawned twin', () => {
    const lv = baseLevel({
      sockets: [
        { x: 0, y: 0 },
        { x: 3, y: 2 },
      ],
      blocks: [
        { x: 0, y: 0, rule: 'SLIDE' },
        { x: 2, y: 2, rule: 'SPLIT' },
      ],
      walls: ['4,2'],
      hero: { x: 0, y: 2 },
      goal: { x: 4, y: 4 },
    });
    const res = stepMove(lv, createInitialState(lv), 'RIGHT');
    expect(res.moved).toBe(true);
    expect(res.state.hero).toEqual({ x: 2, y: 2 });
    expect(res.state.blocks[1]).toEqual({ x: 3, y: 2, rule: 'SPLIT' });
    // Twin spawns at mirror of (2,2) -> (2,2) occupied by hero, so BFS fallback picks nearest open neighbor (e.g. 2,1 or 1,2) without having slid right
    expect(res.state.twin).not.toBeNull();
    expect(res.state.twin).not.toEqual(res.state.hero);
  });

  it('allows SPLIT twin to step into cell vacated by Hero and holds twin on shared target conflict', () => {
    const lv = baseLevel({
      sockets: [{ x: 0, y: 0 }],
      blocks: [{ x: 0, y: 0, rule: 'SPLIT' }],
      hero: { x: 2, y: 2 },
      goal: { x: 4, y: 4 },
    });
    const s0 = createInitialState(lv);
    expect(s0.twin).toEqual({ x: 2, y: 1 });
    const s1 = stepMove(lv, s0, 'DOWN');
    expect(s1.state.hero).toEqual({ x: 2, y: 3 });
    expect(s1.state.twin).toEqual({ x: 2, y: 2 });

    const lvConflict = baseLevel({
      sockets: [{ x: 0, y: 0 }],
      walls: ['2,3'],
      blocks: [{ x: 0, y: 0, rule: 'SPLIT' }],
      hero: { x: 2, y: 2 },
      goal: { x: 4, y: 4 },
    });
    const sc0 = createInitialState(lvConflict);
    const sc1 = stepMove(lvConflict, sc0, 'DOWN');
    expect(sc1.moved).toBe(false);
    expect(sc1.state.hero).toEqual({ x: 2, y: 2 });
    expect(sc1.state.twin).toEqual({ x: 2, y: 1 });
  });

  it('handles SPLIT + SLIDE when one actor hits a wall immediately and the other glides across board', () => {
    const lv = baseLevel({
      sockets: [
        { x: 0, y: 0 },
        { x: 0, y: 1 },
      ],
      walls: ['3,0'],
      blocks: [
        { x: 0, y: 0, rule: 'SPLIT' },
        { x: 0, y: 1, rule: 'SLIDE' },
      ],
      hero: { x: 2, y: 4 },
      goal: { x: 4, y: 4 },
    });
    const s0 = createInitialState(lv);
    expect(s0.twin).toEqual({ x: 2, y: 0 });
    const res = stepMove(lv, s0, 'RIGHT');
    expect(res.moved).toBe(true);
    expect(res.state.twin).toEqual({ x: 2, y: 0 });
    expect(res.state.hero).toEqual({ x: 4, y: 4 });
    expect(res.won).toBe(true);
  });

  it('restores exact pre-move state on undo after win and ignores moves after won', () => {
    const lv = baseLevel({
      sockets: [],
      blocks: [],
      hero: { x: 3, y: 2 },
      goal: { x: 4, y: 2 },
    });
    const s0 = createInitialState(lv);
    const r1 = stepMove(lv, s0, 'RIGHT');
    expect(r1.won).toBe(true);
    const blocked = stepMove(lv, r1.state, 'LEFT');
    expect(blocked.moved).toBe(false);
    const undone = undoMove(r1.state);
    expect(undone.won).toBe(false);
    expect(undone.moves).toBe(0);
    expect(undone.hero).toEqual({ x: 3, y: 2 });
    expect(undone.ruleTimeline).toEqual([]);
  });
});
