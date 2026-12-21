import { describe, expect, it } from 'vitest';
import {
  renderShareCardCanvas,
  SHARE_CARD_HEIGHT,
  SHARE_CARD_WIDTH,
  type ShareImagePayload,
} from '../shareImageCards';

function createStubCanvas() {
  const texts: string[] = [];
  const gradient = { addColorStop: () => {} };
  const ctx = {
    clearRect: () => {},
    fillRect: () => {},
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    arcTo: () => {},
    arc: () => {},
    closePath: () => {},
    fill: () => {},
    stroke: () => {},
    measureText: (txt: string) => ({ width: txt.length * 10 }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    fillText: (txt: string) => texts.push(txt),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
  };
  return { canvas: canvas as unknown as HTMLCanvasElement, texts };
}

describe('shareImageCards', () => {
  it('renders telemetry card canvas at 900x1100 with board title, moves, time, and rule chips in dark and light mode', () => {
    const payload: ShareImagePayload = {
      mode: 'daily',
      modeLabel: 'DAILY #007',
      boardName: 'Daily Rule Shift',
      moves: 6,
      par: 6,
      timeMs: 14300,
      stars: 3,
      timeline: [[], ['WRAP'], ['WRAP', 'PHASE'], ['SLIDE']],
    };

    for (const theme of ['dark', 'light'] as const) {
      const { canvas, texts } = createStubCanvas();
      renderShareCardCanvas(canvas, payload, theme);
      expect(canvas.width).toBe(SHARE_CARD_WIDTH);
      expect(canvas.height).toBe(SHARE_CARD_HEIGHT);
      expect(texts).toContain('DAILY #007');
      expect(texts).toContain('DAILY RULE SHIFT');
      expect(texts).toContain('6 / 6');
      expect(texts).toContain('00:14.3');
      expect(texts).toContain('RULE SHIFT SEQUENCE');
      expect(texts).toContain('✓');
    }
  });
});
