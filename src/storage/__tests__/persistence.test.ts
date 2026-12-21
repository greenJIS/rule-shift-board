import { describe, expect, it } from 'vitest';
import {
  computeCampaignStars,
  createDefaultSaveData,
  loadSaveData,
  recordCampaignWin,
  recordDailyWin,
  recordLeaderboardRun,
  resetProgress,
  saveSaveData,
  sortLeaderboardEntries,
} from '../persistence';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(k: string) {
      return map.get(k) ?? null;
    },
    key(i: number) {
      return [...map.keys()][i] ?? null;
    },
    removeItem(k: string) {
      map.delete(k);
    },
    setItem(k: string, v: string) {
      map.set(k, v);
    },
  };
}

describe('persistence', () => {
  it('recovers cleanly from corrupted JSON in storage and defaults to light theme', () => {
    const storage = createMemoryStorage();
    storage.setItem('rsb_save_v1', '{broken json!!!');
    const data = loadSaveData(storage);
    expect(data).toEqual(createDefaultSaveData());
    expect(data.settings.theme).toBe('light');
  });

  it('locks official score on first live daily win while allowing practice replay without overwriting official or streak', () => {
    let data = createDefaultSaveData();
    data = recordDailyWin(data, '2026-12-20', 1, 9, 7, [['WRAP'], ['WRAP']], true);
    expect(data.daily.streak).toBe(1);
    expect(data.daily.records['2026-12-20'].officialMoves).toBe(9);
    expect(data.daily.records['2026-12-20'].practiceBestMoves).toBeNull();

    // Practice replay improves moves to 7, but officialMoves and streak stay locked
    data = recordDailyWin(data, '2026-12-20', 1, 7, 7, [['PHASE']], true);
    expect(data.daily.streak).toBe(1);
    expect(data.daily.records['2026-12-20'].officialMoves).toBe(9);
    expect(data.daily.records['2026-12-20'].practiceBestMoves).toBe(7);
    expect(data.daily.records['2026-12-20'].timeline).toEqual([['WRAP'], ['WRAP']]);
  });

  it('increments streak on consecutive live UTC days and ignores past archive clears for streak', () => {
    let data = createDefaultSaveData();
    data = recordDailyWin(data, '2026-12-20', 1, 7, 7, [['WRAP']], true);
    expect(data.daily.streak).toBe(1);

    // Solving an archive day does not touch streak
    data = recordDailyWin(data, '2026-12-19', 1, 6, 6, [['PHASE']], false);
    expect(data.daily.streak).toBe(1);

    // Consecutive next live day increments streak
    data = recordDailyWin(data, '2026-12-21', 2, 5, 5, [['WRAP']], true);
    expect(data.daily.streak).toBe(2);

    // Skipped day resets streak to 1
    data = recordDailyWin(data, '2026-12-23', 4, 6, 6, [['SLIDE']], true);
    expect(data.daily.streak).toBe(1);
  });

  it('tracks campaign stars, unlock progression, and resetProgress preserves settings if desired or resets cleanly', () => {
    const storage = createMemoryStorage();
    expect(computeCampaignStars(5, 5)).toBe(3);
    expect(computeCampaignStars(7, 5)).toBe(2);
    expect(computeCampaignStars(9, 5)).toBe(1);

    let data = createDefaultSaveData();
    data.settings.theme = 'light';
    data = recordCampaignWin(data, 'c1-1', 0, 5, 5);
    expect(data.campaign.unlockedIndex).toBe(1);
    expect(data.campaign.stars['c1-1']).toBe(3);
    saveSaveData(data, storage);

    const cleared = resetProgress(storage);
    expect(cleared.campaign.unlockedIndex).toBe(0);
    expect(cleared.settings.theme).toBe('light');
  });

  it('clamps out-of-bounds unlockedIndex, rejects array fields in corrupted JSON, and never downgrades stars/bestMoves', () => {
    const storage = createMemoryStorage();
    storage.setItem(
      'rsb_save_v1',
      JSON.stringify({
        campaign: { unlockedIndex: 999, stars: ['bad'], bestMoves: null },
        daily: { streak: -3, records: [] },
      }),
    );
    const loaded = loadSaveData(storage);
    expect(loaded.campaign.unlockedIndex).toBe(23);
    expect(loaded.campaign.stars).toEqual({});
    expect(loaded.campaign.bestMoves).toEqual({});
    expect(loaded.daily.streak).toBe(0);
    expect(loaded.daily.records).toEqual({});
    expect(loaded.tutorialSeen).toBe(false);
    expect(loaded.tutorialDone).toBe(false);

    let data = createDefaultSaveData();
    data = recordCampaignWin(data, 'c1-1', 0, 9, 5); // 1 star
    expect(data.campaign.stars['c1-1']).toBe(1);
    data = recordCampaignWin(data, 'c1-1', 0, 5, 5); // upgrade to 3 stars
    expect(data.campaign.stars['c1-1']).toBe(3);
    expect(data.campaign.bestMoves['c1-1']).toBe(5);
    data = recordCampaignWin(data, 'c1-1', 0, 8, 5); // worse replay must not downgrade
    expect(data.campaign.stars['c1-1']).toBe(3);
    expect(data.campaign.bestMoves['c1-1']).toBe(5);
  });

  it('tracks bestTimes, daily officialTimeMs/practiceBestTimeMs, and ranks + caps leaderboard entries', () => {
    let data = createDefaultSaveData();
    data = recordCampaignWin(data, 'c1-1', 0, 6, 5, 14500);
    expect(data.campaign.bestTimes['c1-1']).toBe(14500);
    data = recordCampaignWin(data, 'c1-1', 0, 5, 5, 9200);
    expect(data.campaign.bestTimes['c1-1']).toBe(9200);
    data = recordCampaignWin(data, 'c1-1', 0, 5, 5, 18000);
    expect(data.campaign.bestTimes['c1-1']).toBe(9200);

    data = recordDailyWin(data, '2026-12-21', 2, 7, 6, [['WRAP']], true, 22400);
    expect(data.daily.records['2026-12-21'].officialTimeMs).toBe(22400);
    expect(data.daily.records['2026-12-21'].practiceBestTimeMs).toBeNull();
    data = recordDailyWin(data, '2026-12-21', 2, 6, 6, [['PHASE']], true, 12100);
    expect(data.daily.records['2026-12-21'].officialTimeMs).toBe(22400);
    expect(data.daily.records['2026-12-21'].practiceBestTimeMs).toBe(12100);

    data = recordLeaderboardRun(
      data,
      { mode: 'campaign', levelId: 'c1-1', levelName: 'Edge Wrap', moves: 6, par: 5, timeMs: 8000, stars: 2 },
      '2026-12-21T10:00:00Z',
    );
    data = recordLeaderboardRun(
      data,
      { mode: 'campaign', levelId: 'c1-1', levelName: 'Edge Wrap', moves: 5, par: 5, timeMs: 12000, stars: 3 },
      '2026-12-21T10:01:00Z',
    );
    data = recordLeaderboardRun(
      data,
      { mode: 'campaign', levelId: 'c1-2', levelName: 'Phase Gate', moves: 5, par: 5, timeMs: 9500, stars: 3 },
      '2026-12-21T10:02:00Z',
    );

    const byMoves = sortLeaderboardEntries(data.leaderboard, 'moves-time');
    expect(byMoves.map((e) => [e.levelId, e.moves, e.timeMs])).toEqual([
      ['c1-2', 5, 9500],
      ['c1-1', 5, 12000],
      ['c1-1', 6, 8000],
    ]);

    const byTime = sortLeaderboardEntries(data.leaderboard, 'time');
    expect(byTime.map((e) => e.timeMs)).toEqual([8000, 9500, 12000]);
  });

  it('migrates legacy v1 save data without bestTimes, officialTimeMs, or leaderboard', () => {
    const storage = createMemoryStorage();
    storage.setItem(
      'rsb_save_v1',
      JSON.stringify({
        campaign: { unlockedIndex: 2, stars: { 'c1-1': 3 }, bestMoves: { 'c1-1': 5 } },
        daily: {
          streak: 1,
          lastOfficialDate: '2026-12-20',
          records: {
            '2026-12-20': {
              dateStr: '2026-12-20',
              dailyNum: 1,
              officialMoves: 6,
              par: 5,
              timeline: [['WRAP']],
              practiceBestMoves: null,
            },
          },
        },
      }),
    );
    const loaded = loadSaveData(storage);
    expect(loaded.campaign.bestTimes).toEqual({});
    expect(loaded.daily.records['2026-12-20'].officialTimeMs).toBeNull();
    expect(loaded.daily.records['2026-12-20'].practiceBestTimeMs).toBeNull();
    expect(loaded.leaderboard).toEqual([]);
  });
});
