import { describe, expect, it } from 'vitest';
import { createInitialState, stepMove } from '../../engine/sim';
import type { LevelDef } from '../../engine/types';
import { CanvasRenderer } from '../canvasRenderer';

function createStubCanvas(width = 400, height = 300) {
  const ops: string[] = [];
  const ctx = {
    clearRect: () => ops.push('clearRect'),
    fillRect: () => ops.push('fillRect'),
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    arcTo: () => {},
    arc: () => {},
    closePath: () => {},
    fill: () => {},
    stroke: () => {},
    save: () => {},
    restore: () => {},
    translate: () => {},
    clip: () => {},
    setLineDash: () => {},
    fillText: () => {},
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineDashOffset: 0,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    shadowColor: '',
    shadowBlur: 0,
  };
  const canvas = {
    width,
    height,
    getContext: () => ctx,
    getBoundingClientRect: () => ({ width, height, left: 0, top: 0, right: width, bottom: height }),
  };
  return { canvas: canvas as unknown as HTMLCanvasElement, ops };
}

describe('CanvasRenderer', () => {
  it('handles negative rAF elapsed timestamp without throwing during animateMove', () => {
    let rafCb: ((t: number) => void) | null = null;
    const origRaf = globalThis.requestAnimationFrame;
    const origCancel = globalThis.cancelAnimationFrame;
    const origPerf = globalThis.performance;
    globalThis.requestAnimationFrame = ((cb: (t: number) => void) => {
      rafCb = cb;
      return 1;
    }) as typeof requestAnimationFrame;
    globalThis.cancelAnimationFrame = (() => {}) as typeof cancelAnimationFrame;
    globalThis.performance = { now: () => 1000 } as Performance;

    try {
      const { canvas, ops } = createStubCanvas(400, 300);
      const renderer = new CanvasRenderer(canvas);
      const lv: LevelDef = {
        id: 't',
        name: 'T',
        par: 3,
        walls: [],
        gates: [],
        sockets: [],
        hero: { x: 0, y: 2 },
        goal: { x: 4, y: 2 },
        blocks: [],
      };
      const prev = createInitialState(lv);
      const res = stepMove(lv, prev, 'RIGHT');

      renderer.animateMove(lv, prev, res);
      expect(rafCb).not.toBeNull();
      // Simulate rAF timestamp slightly earlier than performance.now()
      expect(() => rafCb!(995)).not.toThrow();
      expect(ops).toContain('clearRect');
      renderer.destroy();
    } finally {
      globalThis.requestAnimationFrame = origRaf;
      globalThis.cancelAnimationFrame = origCancel;
      globalThis.performance = origPerf;
    }
  });

  it('does not draw newly spawned SPLIT twin before move tween finishes', () => {
    let rafCb: ((t: number) => void) | null = null;
    const origRaf = globalThis.requestAnimationFrame;
    const origCancel = globalThis.cancelAnimationFrame;
    const origPerf = globalThis.performance;
    globalThis.requestAnimationFrame = ((cb: (t: number) => void) => {
      rafCb = cb;
      return 1;
    }) as typeof requestAnimationFrame;
    globalThis.cancelAnimationFrame = (() => {}) as typeof cancelAnimationFrame;
    globalThis.performance = { now: () => 1000 } as Performance;

    try {
      const { canvas } = createStubCanvas(300, 300);
      const rawCtx = canvas.getContext('2d') as unknown as {
        setLineDash: (d: number[]) => void;
      };
      const dashCalls: number[][] = [];
      rawCtx.setLineDash = (d: number[]) => dashCalls.push([...d]);

      const renderer = new CanvasRenderer(canvas);
      const lv: LevelDef = {
        id: 'split-tween',
        name: 'Split Tween',
        par: 3,
        walls: [],
        gates: [],
        sockets: [{ x: 2, y: 2 }],
        hero: { x: 0, y: 2 },
        goal: { x: 4, y: 4 },
        blocks: [{ x: 1, y: 2, rule: 'SPLIT' }],
      };
      const prev = createInitialState(lv);
      const res = stepMove(lv, prev, 'RIGHT');
      expect(res.state.twin).not.toBeNull();

      renderer.animateMove(lv, prev, res);
      dashCalls.length = 0;
      // Mid-tween at t=55ms: Twin uses setLineDash([4, 3]), should NOT draw yet
      rafCb!(1055);
      const drewTwinMidTween = dashCalls.some((d) => d.length === 2 && d[0] === 4 && d[1] === 3);
      expect(drewTwinMidTween).toBe(false);

      // Post-tween at t=150ms: Twin SHOULD draw
      dashCalls.length = 0;
      rafCb!(1150);
      const drewTwinAfterTween = dashCalls.some((d) => d.length === 2 && d[0] === 4 && d[1] === 3);
      expect(drewTwinAfterTween).toBe(true);

      renderer.destroy();
    } finally {
      globalThis.requestAnimationFrame = origRaf;
      globalThis.cancelAnimationFrame = origCancel;
      globalThis.performance = origPerf;
    }
  });
});
