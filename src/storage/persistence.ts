import type { EndlessTier } from '../engine/generator';
import type { RuleKind } from '../engine/types';
import type { ThemeMode } from '../render/theme';

const STORAGE_KEY = 'rsb_save_v1';
const MS_PER_DAY = 86_400_000;

export interface SettingsState {
  theme: ThemeMode;
  sound: boolean;
  inputMode: 'swipe-tap' | 'swipe-only';
  motion: 'smooth' | 'reduced';
}

export type LeaderboardMode = 'daily' | 'campaign' | 'endless';
export type LeaderboardSort = 'moves-time' | 'time';

export interface LeaderboardEntry {
  id: string;
  mode: LeaderboardMode;
  levelId: string;
  levelName: string;
  tier?: EndlessTier;
  dailyNum?: number;
  moves: number;
  par: number;
  timeMs: number;
  stars: number;
  achievedAt: string;
}

export interface DailyRecord {
  dateStr: string;
  dailyNum: number;
  officialMoves: number;
  officialTimeMs: number | null;
  par: number;
  timeline: RuleKind[][];
  practiceBestMoves: number | null;
  practiceBestTimeMs: number | null;
}

export interface SaveData {
  settings: SettingsState;
  campaign: {
    unlockedIndex: number;
    stars: Record<string, number>;
    bestMoves: Record<string, number>;
    bestTimes: Record<string, number>;
  };
  daily: {
    streak: number;
    lastOfficialDate: string | null;
    records: Record<string, DailyRecord>;
  };
  endless: {
    solvedCount: number;
    lastTier: EndlessTier;
  };
  leaderboard: LeaderboardEntry[];
  tutorialDone: boolean;
  tutorialSeen: boolean;
}

export function createDefaultSaveData(): SaveData {
  return {
    settings: {
      theme: 'light',
      sound: true,
      inputMode: 'swipe-tap',
      motion: 'smooth',
    },
    campaign: {
      unlockedIndex: 0,
      stars: {},
      bestMoves: {},
      bestTimes: {},
    },
    daily: {
      streak: 0,
      lastOfficialDate: null,
      records: {},
    },
    endless: {
      solvedCount: 0,
      lastTier: '2R',
    },
    leaderboard: [],
    tutorialDone: false,
    tutorialSeen: false,
  };
}

function getDefaultStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function sanitizeNumberRecord(val: unknown): Record<string, number> {
  if (!isPlainRecord(val)) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(val)) {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      out[k] = v;
    }
  }
  return out;
}

function normalizeTimeMs(timeMs: number | null | undefined): number | null {
  return typeof timeMs === 'number' && Number.isFinite(timeMs) && timeMs >= 0
    ? Math.round(timeMs)
    : null;
}

function sanitizeDailyRecords(val: unknown): Record<string, DailyRecord> {
  if (!isPlainRecord(val)) return {};
  const out: Record<string, DailyRecord> = {};
  for (const [k, entry] of Object.entries(val)) {
    if (!isPlainRecord(entry)) continue;
    if (
      typeof entry.dateStr !== 'string' ||
      typeof entry.dailyNum !== 'number' ||
      typeof entry.officialMoves !== 'number' ||
      typeof entry.par !== 'number' ||
      !Array.isArray(entry.timeline)
    ) {
      continue;
    }
    out[k] = {
      dateStr: entry.dateStr,
      dailyNum: entry.dailyNum,
      officialMoves: entry.officialMoves,
      officialTimeMs: normalizeTimeMs(entry.officialTimeMs as number | null | undefined),
      par: entry.par,
      timeline: entry.timeline as RuleKind[][],
      practiceBestMoves:
        typeof entry.practiceBestMoves === 'number' && Number.isFinite(entry.practiceBestMoves)
          ? entry.practiceBestMoves
          : null,
      practiceBestTimeMs: normalizeTimeMs(entry.practiceBestTimeMs as number | null | undefined),
    };
  }
  return out;
}

function sanitizeLeaderboard(val: unknown): LeaderboardEntry[] {
  if (!Array.isArray(val)) return [];
  const out: LeaderboardEntry[] = [];
  for (const item of val) {
    if (!isPlainRecord(item)) continue;
    const mode = item.mode;
    if (mode !== 'daily' && mode !== 'campaign' && mode !== 'endless') continue;
    if (
      typeof item.id !== 'string' ||
      typeof item.levelId !== 'string' ||
      typeof item.levelName !== 'string' ||
      typeof item.moves !== 'number' ||
      !Number.isFinite(item.moves) ||
      typeof item.par !== 'number' ||
      !Number.isFinite(item.par) ||
      typeof item.timeMs !== 'number' ||
      !Number.isFinite(item.timeMs) ||
      item.timeMs < 0
    ) {
      continue;
    }
    out.push({
      id: item.id,
      mode,
      levelId: item.levelId,
      levelName: item.levelName,
      tier: item.tier === '1R' || item.tier === '2R' || item.tier === '3R' ? item.tier : undefined,
      dailyNum: typeof item.dailyNum === 'number' && Number.isFinite(item.dailyNum) ? item.dailyNum : undefined,
      moves: Math.max(0, Math.floor(item.moves)),
      par: Math.max(1, Math.floor(item.par)),
      timeMs: Math.round(item.timeMs),
      stars: typeof item.stars === 'number' && Number.isFinite(item.stars) ? Math.min(3, Math.max(1, Math.floor(item.stars))) : 1,
      achievedAt: typeof item.achievedAt === 'string' ? item.achievedAt : '',
    });
  }
  return out;
}

export function loadSaveData(storage: Storage | null = getDefaultStorage()): SaveData {
  const defaults = createDefaultSaveData();
  if (!storage) return defaults;

  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const rawUnlocked = parsed.campaign?.unlockedIndex;
    const unlockedIndex =
      typeof rawUnlocked === 'number' && Number.isFinite(rawUnlocked)
        ? Math.min(23, Math.max(0, Math.floor(rawUnlocked)))
        : 0;
    const rawStreak = parsed.daily?.streak;
    const streak =
      typeof rawStreak === 'number' && Number.isFinite(rawStreak) && rawStreak >= 0
        ? Math.floor(rawStreak)
        : 0;
    return {
      settings: {
        theme:
          parsed.settings?.theme === 'dark' ||
          parsed.settings?.theme === 'light' ||
          parsed.settings?.theme === 'auto'
            ? parsed.settings.theme
            : defaults.settings.theme,
        sound: typeof parsed.settings?.sound === 'boolean' ? parsed.settings.sound : defaults.settings.sound,
        inputMode:
          parsed.settings?.inputMode === 'swipe-only' || parsed.settings?.inputMode === 'swipe-tap'
            ? parsed.settings.inputMode
            : defaults.settings.inputMode,
        motion:
          parsed.settings?.motion === 'reduced' || parsed.settings?.motion === 'smooth'
            ? parsed.settings.motion
            : defaults.settings.motion,
      },
      campaign: {
        unlockedIndex,
        stars: sanitizeNumberRecord(parsed.campaign?.stars),
        bestMoves: sanitizeNumberRecord(parsed.campaign?.bestMoves),
        bestTimes: sanitizeNumberRecord(parsed.campaign?.bestTimes),
      },
      daily: {
        streak,
        lastOfficialDate:
          typeof parsed.daily?.lastOfficialDate === 'string' ? parsed.daily.lastOfficialDate : null,
        records: sanitizeDailyRecords(parsed.daily?.records),
      },
      endless: {
        solvedCount:
          typeof parsed.endless?.solvedCount === 'number' && parsed.endless.solvedCount >= 0
            ? parsed.endless.solvedCount
            : 0,
        lastTier:
          parsed.endless?.lastTier === '1R' ||
          parsed.endless?.lastTier === '2R' ||
          parsed.endless?.lastTier === '3R'
            ? parsed.endless.lastTier
            : '2R',
      },
      leaderboard: sanitizeLeaderboard(parsed.leaderboard),
      tutorialDone: Boolean(parsed.tutorialDone),
      tutorialSeen: Boolean(parsed.tutorialSeen),
    };
  } catch {
    return defaults;
  }
}

export function saveSaveData(data: SaveData, storage: Storage | null = getDefaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors in restricted browsing modes
  }
}

export function resetProgress(storage: Storage | null = getDefaultStorage()): SaveData {
  const current = loadSaveData(storage);
  const fresh = createDefaultSaveData();
  fresh.settings = { ...current.settings };
  saveSaveData(fresh, storage);
  return fresh;
}

export function computeCampaignStars(moves: number, par: number): number {
  if (moves <= par) return 3;
  if (moves <= par + 2) return 2;
  return 1;
}

export function recordCampaignWin(
  data: SaveData,
  levelId: string,
  levelIndex: number,
  moves: number,
  par: number,
  timeMs?: number | null,
): SaveData {
  const stars = computeCampaignStars(moves, par);
  const prevStars = data.campaign.stars[levelId] ?? 0;
  const prevMoves = data.campaign.bestMoves[levelId];
  const normalizedTime = normalizeTimeMs(timeMs);
  const prevTime = data.campaign.bestTimes[levelId];
  const nextBestTimes =
    normalizedTime !== null
      ? {
          ...data.campaign.bestTimes,
          [levelId]: prevTime !== undefined ? Math.min(prevTime, normalizedTime) : normalizedTime,
        }
      : data.campaign.bestTimes;

  return {
    ...data,
    campaign: {
      unlockedIndex: Math.max(data.campaign.unlockedIndex, Math.min(23, levelIndex + 1)),
      stars: {
        ...data.campaign.stars,
        [levelId]: Math.max(prevStars, stars),
      },
      bestMoves: {
        ...data.campaign.bestMoves,
        [levelId]: prevMoves !== undefined ? Math.min(prevMoves, moves) : moves,
      },
      bestTimes: nextBestTimes,
    },
  };
}

function isNextUtcDay(prevDateStr: string, curDateStr: string): boolean {
  const prev = Date.parse(`${prevDateStr}T00:00:00Z`);
  const cur = Date.parse(`${curDateStr}T00:00:00Z`);
  return Math.round((cur - prev) / MS_PER_DAY) === 1;
}

export function recordDailyWin(
  data: SaveData,
  dateStr: string,
  dailyNum: number,
  moves: number,
  par: number,
  timeline: RuleKind[][],
  isLiveToday: boolean,
  timeMs?: number | null,
): SaveData {
  const existing = data.daily.records[dateStr];
  const normalizedTime = normalizeTimeMs(timeMs);

  if (existing) {
    const updatedPractice =
      existing.practiceBestMoves === null ? moves : Math.min(existing.practiceBestMoves, moves);
    const updatedPracticeTime =
      normalizedTime === null
        ? existing.practiceBestTimeMs
        : existing.practiceBestTimeMs === null
          ? normalizedTime
          : Math.min(existing.practiceBestTimeMs, normalizedTime);

    return {
      ...data,
      daily: {
        ...data.daily,
        records: {
          ...data.daily.records,
          [dateStr]: {
            ...existing,
            practiceBestMoves: updatedPractice,
            practiceBestTimeMs: updatedPracticeTime,
          },
        },
      },
    };
  }

  let nextStreak = data.daily.streak;
  let nextLastOfficial = data.daily.lastOfficialDate;

  if (isLiveToday) {
    if (nextLastOfficial && isNextUtcDay(nextLastOfficial, dateStr)) {
      nextStreak += 1;
    } else if (nextLastOfficial !== dateStr) {
      nextStreak = 1;
    }
    nextLastOfficial = dateStr;
  }

  return {
    ...data,
    daily: {
      streak: nextStreak,
      lastOfficialDate: nextLastOfficial,
      records: {
        ...data.daily.records,
        [dateStr]: {
          dateStr,
          dailyNum,
          officialMoves: moves,
          officialTimeMs: normalizedTime,
          par,
          timeline: timeline.map((r) => [...r]),
          practiceBestMoves: null,
          practiceBestTimeMs: null,
        },
      },
    },
  };
}

export function sortLeaderboardEntries(
  entries: readonly LeaderboardEntry[],
  sortBy: LeaderboardSort = 'moves-time',
): LeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (sortBy === 'time') {
      if (a.timeMs !== b.timeMs) return a.timeMs - b.timeMs;
      const deltaA = a.moves - a.par;
      const deltaB = b.moves - b.par;
      if (deltaA !== deltaB) return deltaA - deltaB;
      if (a.moves !== b.moves) return a.moves - b.moves;
      return b.achievedAt.localeCompare(a.achievedAt);
    }

    const deltaA = a.moves - a.par;
    const deltaB = b.moves - b.par;
    if (deltaA !== deltaB) return deltaA - deltaB;
    if (a.moves !== b.moves) return a.moves - b.moves;
    if (a.timeMs !== b.timeMs) return a.timeMs - b.timeMs;
    return b.achievedAt.localeCompare(a.achievedAt);
  });
}

const MAX_LB_PER_BUCKET = 30;

export function recordLeaderboardRun(
  data: SaveData,
  run: Omit<LeaderboardEntry, 'id' | 'achievedAt'>,
  nowIso = new Date().toISOString(),
): SaveData {
  const entry: LeaderboardEntry = {
    ...run,
    moves: Math.max(0, Math.floor(run.moves)),
    par: Math.max(1, Math.floor(run.par)),
    timeMs: Math.max(0, Math.round(run.timeMs)),
    stars: Math.min(3, Math.max(1, Math.floor(run.stars))),
    id: `lb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    achievedAt: nowIso,
  };

  const combined = [entry, ...data.leaderboard];
  const kept: LeaderboardEntry[] = [];

  for (const mode of ['daily', 'campaign', 'endless'] as const) {
    const modeEntries = combined.filter((e) => e.mode === mode);
    const byMoves = sortLeaderboardEntries(modeEntries, 'moves-time').slice(0, MAX_LB_PER_BUCKET);
    const byTime = sortLeaderboardEntries(modeEntries, 'time').slice(0, MAX_LB_PER_BUCKET);
    const seen = new Set<string>();
    for (const item of [...byMoves, ...byTime]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        kept.push(item);
      }
    }
  }

  return {
    ...data,
    leaderboard: sortLeaderboardEntries(kept, 'moves-time'),
  };
}
