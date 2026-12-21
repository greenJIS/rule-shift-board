import { describe, expect, it } from 'vitest';
import { StageBackdrop } from '../background';

function createStubBgCanvas() {
  const ops: string[] = [];
  const grad = { addColorStop: () => {} };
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
    stroke: () => ops.push('stroke'),
    save: () => {},
    restore: () => {},
    translate: () => {},
    rotate: () => {},
    setLineDash: () => {},
    createRadialGradient: () => grad,
    createLinearGradient: () => grad,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
  };
  const canvas = {
    width: 1280,
    height: 800,
    className: '',
    setAttribute: () => {},
    getContext: () => ctx,
    getBoundingClientRect: () => ({ width: 1280, height: 800 }),
  };
  return { canvas: canvas as unknown as HTMLCanvasElement, ops };
}

describe('StageBackdrop', () => {
  it('renders H3 Quantum Hex Lattice for home screen and G4 Blueprint Dots for game screen', () => {
    const { canvas, ops } = createStubBgCanvas();
    const bg = new StageBackdrop(canvas);
    bg.setTheme('dark');
    bg.setReducedMotion(true);

    bg.setScreen('home');
    bg.drawFrame(0);
    expect(ops).toContain('fillRect');
    expect(ops).toContain('stroke');

    ops.length = 0;
    bg.setTheme('light');
    bg.setScreen('game');
    bg.setActiveRules(new Set(['WRAP', 'PHASE']));
    bg.drawFrame(1200);
    expect(ops).toContain('fillRect');
    expect(ops).toContain('stroke');
    bg.destroy();
  });
});
