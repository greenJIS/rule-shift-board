import { BOARD_SIZE } from './constants';
import { CAMPAIGN_CHAPTERS } from './levels';
import { createPrng } from './prng';
import { coordKey } from './sim';
import { verifyLevel } from './solver';
import type { Coord, LevelDef, RuleKind } from './types';

export type EndlessTier = '1R' | '2R' | '3R';

export const DAILY_EPOCH_UTC = '2026-12-20';

const MS_PER_DAY = 86_400_000;

export function getUtcDateString(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function getDailyNumber(dateStr: string): number {
  const target = Date.parse(`${dateStr}T00:00:00Z`);
  const epoch = Date.parse(`${DAILY_EPOCH_UTC}T00:00:00Z`);
  const diff = Math.floor((target - epoch) / MS_PER_DAY);
  return Math.max(1, diff + 1);
}

export function getDateFromDailyNumber(num: number): string {
  const epoch = Date.parse(`${DAILY_EPOCH_UTC}T00:00:00Z`);
  const d = new Date(epoch + Math.max(0, num - 1) * MS_PER_DAY);
  return getUtcDateString(d);
}

export function getDailyTier(dateStr: string): EndlessTier {
  const day = new Date(`${dateStr}T00:00:00Z`).getUTCDay(); // 0=Sun..6=Sat
  if (day === 1 || day === 2) return '1R';
  if (day === 0 || day === 6) return '3R';
  return '2R';
}

function transformCoord(c: Coord, sym: number): Coord {
  let { x, y } = c;
  if (sym >= 4) {
    x = BOARD_SIZE - 1 - x;
  }
  const rot = sym % 4;
  for (let r = 0; r < rot; r++) {
    const nx = BOARD_SIZE - 1 - y;
    const ny = x;
    x = nx;
    y = ny;
  }
  return { x, y };
}

function transformKey(key: string, sym: number): string {
  const [x, y] = key.split(',').map(Number);
  const t = transformCoord({ x, y }, sym);
  return coordKey(t.x, t.y);
}

export function transformLevel(base: LevelDef, sym: number, id: string, name: string): LevelDef {
  return {
    id,
    name,
    par: base.par,
    walls: base.walls.map((k) => transformKey(k, sym)),
    gates: base.gates.map((k) => transformKey(k, sym)),
    sockets: base.sockets.map((s) => transformCoord(s, sym)),
    hero: transformCoord(base.hero, sym),
    goal: transformCoord(base.goal, sym),
    blocks: base.blocks.map((b) => ({
      ...transformCoord(b, sym),
      rule: b.rule,
    })),
  };
}

function buildProceduralCandidate(
  tier: EndlessTier,
  rng: () => number,
  id: string,
  name: string,
): LevelDef | null {
  const randInt = (n: number) => Math.floor(rng() * n);
  const used = new Set<string>();
  const take = (x: number, y: number): Coord | null => {
    const k = coordKey(x, y);
    if (used.has(k)) return null;
    used.add(k);
    return { x, y };
  };
  const takeRandom = (): Coord | null => {
    for (let guard = 0; guard < 40; guard++) {
      const x = randInt(BOARD_SIZE);
      const y = randInt(BOARD_SIZE);
      const c = take(x, y);
      if (c) return c;
    }
    const open: Coord[] = [];
    for (let y = 0; y < BOARD_SIZE; y++) {
      for (let x = 0; x < BOARD_SIZE; x++) {
        if (!used.has(coordKey(x, y))) open.push({ x, y });
      }
    }
    if (open.length === 0) return null;
    const pick = open[randInt(open.length)];
    used.add(coordKey(pick.x, pick.y));
    return pick;
  };

  if (tier === '1R') {
    const rules: RuleKind[] = ['WRAP', 'PHASE'];
    const rule = rules[randInt(rules.length)];
    const divider = 1 + randInt(3);
    const vertical = rng() < 0.5;
    const walls: string[] = [];
    const gates: string[] = [];

    for (let i = 0; i < BOARD_SIZE; i++) {
      const x = vertical ? divider : i;
      const y = vertical ? i : divider;
      used.add(coordKey(x, y));
      if (rule === 'PHASE' && (i === 1 || i === 2 || i === 3) && rng() < 0.7) {
        gates.push(coordKey(x, y));
      } else {
        walls.push(coordKey(x, y));
      }
    }
    if (rule === 'PHASE' && gates.length === 0) {
      const gx = vertical ? divider : 2;
      const gy = vertical ? 2 : divider;
      const gk = coordKey(gx, gy);
      const idx = walls.indexOf(gk);
      if (idx >= 0) walls.splice(idx, 1);
      gates.push(gk);
    }

    const heroSide = rng() < 0.5 ? 0 : BOARD_SIZE - 1;
    const goalSide = heroSide === 0 ? BOARD_SIZE - 1 : 0;
    const hero = take(vertical ? heroSide : randInt(BOARD_SIZE), vertical ? randInt(BOARD_SIZE) : heroSide);
    const goal = take(vertical ? goalSide : randInt(BOARD_SIZE), vertical ? randInt(BOARD_SIZE) : goalSide);
    if (!hero || !goal) return null;

    const sockCoord = take(
      vertical ? (heroSide === 0 ? 1 : 3) : 1 + randInt(3),
      vertical ? 1 + randInt(3) : heroSide === 0 ? 1 : 3,
    );
    const chipCoord = take(
      vertical ? (heroSide === 0 ? 1 : 3) : 1 + randInt(3),
      vertical ? 1 + randInt(3) : heroSide === 0 ? 1 : 3,
    );
    if (!sockCoord || !chipCoord) return null;

    // Optional 1-2 extra walls
    const extraCount = randInt(3);
    for (let i = 0; i < extraCount; i++) {
      const p = takeRandom();
      if (p) walls.push(coordKey(p.x, p.y));
    }

    return {
      id,
      name,
      par: 0,
      walls,
      gates,
      sockets: [sockCoord],
      hero,
      goal,
      blocks: [{ ...chipCoord, rule }],
    };
  }

  // 2R or 3R candidate: structural barrier + gates + multiple rules
  const pool2R: RuleKind[][] = [
    ['WRAP', 'PHASE'],
    ['PHASE', 'SLIDE'],
    ['SPLIT', 'PHASE'],
  ];
  const pool3R: RuleKind[][] = [
    ['WRAP', 'PHASE', 'SLIDE'],
    ['SPLIT', 'WRAP', 'PHASE'],
  ];
  const rules =
    tier === '2R'
      ? pool2R[randInt(pool2R.length)]
      : pool3R[randInt(pool3R.length)];

  const walls: string[] = [];
  const gates: string[] = [];
  const wallCount = 5 + randInt(5);
  const hero = takeRandom();
  const goal = takeRandom();
  if (!hero || !goal) return null;
  for (let i = 0; i < wallCount; i++) {
    const w = takeRandom();
    if (w) walls.push(coordKey(w.x, w.y));
  }
  if (rules.includes('PHASE')) {
    const gateCount = 1 + randInt(2);
    for (let i = 0; i < gateCount; i++) {
      const g = takeRandom();
      if (g) gates.push(coordKey(g.x, g.y));
    }
  }
  const sockets: Coord[] = [];
  const blocks: { x: number; y: number; rule: RuleKind }[] = [];
  for (const rule of rules) {
    const s = takeRandom();
    const b = takeRandom();
    if (!s || !b) return null;
    sockets.push(s);
    blocks.push({ ...b, rule });
  }

  return {
    id,
    name,
    par: 0,
    walls,
    gates,
    sockets,
    hero,
    goal,
    blocks,
  };
}

function getTierFallbacks(tier: EndlessTier): LevelDef[] {
  if (tier === '1R') return [...CAMPAIGN_CHAPTERS[0].levels, ...CAMPAIGN_CHAPTERS[1].levels.slice(0, 4)];
  if (tier === '2R') return [...CAMPAIGN_CHAPTERS[2].levels.slice(0, 5), ...CAMPAIGN_CHAPTERS[3].levels.slice(0, 3)];
  return [CAMPAIGN_CHAPTERS[2].levels[5], ...CAMPAIGN_CHAPTERS[3].levels.slice(3)];
}

export function getCuratedFallbackBoard(
  tier: EndlessTier,
  seed: string,
  id: string,
  name: string,
): LevelDef {
  const rng = createPrng(seed);
  const fallbacks = getTierFallbacks(tier);
  const base = fallbacks[Math.floor(rng() * fallbacks.length)];
  const sym = Math.floor(rng() * 8);
  return transformLevel(base, sym, id, name);
}

export function generateVerifiedBoard(
  tier: EndlessTier,
  seed: string,
  id: string,
  name: string,
): LevelDef {
  const rng = createPrng(seed);
  const maxAttempts = tier === '1R' ? 40 : 60;

  for (let i = 0; i < maxAttempts; i++) {
    const cand = buildProceduralCandidate(tier, rng, id, name);
    if (!cand) continue;
    const res = verifyLevel(cand);
    if (res.valid && res.par !== null && res.par >= 4 && res.par <= 15) {
      return { ...cand, par: res.par };
    }
  }

  // Deterministic D4-transformed verified blueprint fallback with optional non-interfering wall polish
  const fallbacks = getTierFallbacks(tier);
  const base = fallbacks[Math.floor(rng() * fallbacks.length)];
  const sym = Math.floor(rng() * 8);
  const transformed = transformLevel(base, sym, id, name);

  // Try adding 1 decorative obstacle that keeps par & anti-bypass intact
  const occupied = new Set<string>([
    ...transformed.walls,
    ...transformed.gates,
    ...transformed.sockets.map((s) => coordKey(s.x, s.y)),
    ...transformed.blocks.map((b) => coordKey(b.x, b.y)),
    coordKey(transformed.hero.x, transformed.hero.y),
    coordKey(transformed.goal.x, transformed.goal.y),
  ]);
  const openCells: Coord[] = [];
  for (let y = 0; y < BOARD_SIZE; y++) {
    for (let x = 0; x < BOARD_SIZE; x++) {
      if (!occupied.has(coordKey(x, y))) openCells.push({ x, y });
    }
  }
  for (let t = 0; t < Math.min(4, openCells.length); t++) {
    const pick = openCells[Math.floor(rng() * openCells.length)];
    const candidate: LevelDef = {
      ...transformed,
      walls: [...transformed.walls, coordKey(pick.x, pick.y)],
    };
    const check = verifyLevel(candidate);
    if (check.valid && check.par !== null) {
      return { ...candidate, par: check.par };
    }
  }

  return transformed;
}

export function generateDailyBoard(dateStr: string): LevelDef {
  const num = getDailyNumber(dateStr);
  const tier = getDailyTier(dateStr);
  const label = `Daily #${String(num).padStart(3, '0')}`;
  return generateVerifiedBoard(tier, `daily:${dateStr}`, `daily-${dateStr}`, label);
}

export function generateEndlessBoard(tier: EndlessTier, seed: string): LevelDef {
  const label =
    tier === '1R' ? 'Endless · 1-Rule' : tier === '2R' ? 'Endless · 2-Rule' : 'Endless · 3-Rule';
  return generateVerifiedBoard(tier, `endless:${tier}:${seed}`, `endless-${tier}-${seed}`, label);
}
