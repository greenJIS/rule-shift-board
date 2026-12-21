import { generateDailyBoard, generateEndlessBoard, type EndlessTier } from './generator';
import type { LevelDef } from './types';

export interface WorkerRequest {
  reqId: number;
  kind: 'daily' | 'endless';
  dateStr?: string;
  tier?: EndlessTier;
  seed?: string;
}

export interface WorkerResponse {
  reqId: number;
  board: LevelDef;
}

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const { reqId, kind, dateStr, tier, seed } = e.data;
  const board =
    kind === 'daily'
      ? generateDailyBoard(dateStr!)
      : generateEndlessBoard(tier ?? '2R', seed ?? String(Date.now()));
  const res: WorkerResponse = { reqId, board };
  self.postMessage(res);
};
