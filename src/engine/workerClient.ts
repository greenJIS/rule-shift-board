import {
  generateDailyBoard,
  generateEndlessBoard,
  getCuratedFallbackBoard,
  getDailyNumber,
  getDailyTier,
  type EndlessTier,
} from './generator';
import type { LevelDef } from './types';
import type { WorkerRequest, WorkerResponse } from './worker';

let workerInstance: Worker | null = null;
let nextReqId = 1;
const pending = new Map<
  number,
  { resolve: (board: LevelDef) => void; fallback: () => LevelDef; timer: ReturnType<typeof setTimeout> }
>();

function makeInstantFallback(
  kind: 'daily' | 'endless',
  params: { dateStr?: string; tier?: EndlessTier; seed?: string },
): LevelDef {
  if (kind === 'daily') {
    const dateStr = params.dateStr!;
    const num = getDailyNumber(dateStr);
    const tier = getDailyTier(dateStr);
    return getCuratedFallbackBoard(
      tier,
      `daily:${dateStr}`,
      `daily-${dateStr}`,
      `Daily #${String(num).padStart(3, '0')}`,
    );
  }
  const tier = params.tier ?? '2R';
  const seed = params.seed ?? String(Date.now());
  const label =
    tier === '1R' ? 'Endless · 1-Rule' : tier === '2R' ? 'Endless · 2-Rule' : 'Endless · 3-Rule';
  return getCuratedFallbackBoard(tier, `endless:${tier}:${seed}`, `endless-${tier}-${seed}`, label);
}

function flushAllPendingWithFallback(): void {
  for (const [id, entry] of pending) {
    clearTimeout(entry.timer);
    pending.delete(id);
    entry.resolve(entry.fallback());
  }
}

function getWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (!workerInstance) {
    try {
      workerInstance = new Worker(new URL('./worker.ts', import.meta.url), {
        type: 'module',
      });
      workerInstance.onmessage = (e: MessageEvent<WorkerResponse>) => {
        const entry = pending.get(e.data.reqId);
        if (entry) {
          clearTimeout(entry.timer);
          pending.delete(e.data.reqId);
          entry.resolve(e.data.board);
        }
      };
      workerInstance.onerror = () => {
        workerInstance = null;
        flushAllPendingWithFallback();
      };
    } catch {
      return null;
    }
  }
  return workerInstance;
}

export async function requestBoardAsync(
  kind: 'daily' | 'endless',
  params: { dateStr?: string; tier?: EndlessTier; seed?: string },
): Promise<LevelDef> {
  const worker = getWorker();
  if (!worker) {
    return kind === 'daily'
      ? generateDailyBoard(params.dateStr!)
      : generateEndlessBoard(params.tier ?? '2R', params.seed ?? String(Date.now()));
  }

  const reqId = nextReqId++;
  return new Promise<LevelDef>((resolve) => {
    const fallback = () => makeInstantFallback(kind, params);
    const timer = setTimeout(() => {
      const entry = pending.get(reqId);
      if (entry) {
        pending.delete(reqId);
        entry.resolve(entry.fallback());
      }
    }, 1500);

    pending.set(reqId, { resolve, fallback, timer });
    const msg: WorkerRequest = { reqId, kind, ...params };
    worker.postMessage(msg);
  });
}
