import { describe, expect, it } from 'vitest';
import { requestBoardAsync } from '../workerClient';

describe('workerClient resilience', () => {
  it('resolves cleanly via fallback when Worker errors out immediately', async () => {
    const origWorker = globalThis.Worker;
    class FailingWorker {
      onmessage: ((e: MessageEvent) => void) | null = null;
      onerror: ((e: Event) => void) | null = null;
      postMessage() {
        setTimeout(() => this.onerror?.({} as Event), 10);
      }
    }
    globalThis.Worker = FailingWorker as unknown as typeof Worker;
    try {
      const start = performance.now();
      const board = await requestBoardAsync('endless', { tier: '2R', seed: 'err-test' });
      const elapsed = performance.now() - start;
      expect(elapsed).toBeLessThan(200);
      expect(board.id).toContain('endless-2R');
      expect(board.par).toBeGreaterThan(0);
    } finally {
      globalThis.Worker = origWorker;
    }
  });
});
