import { ALL_DIRECTIONS } from './constants';
import { createInitialState, stepMove } from './sim';
import type { Direction, GameState, LevelDef } from './types';

export interface SolveOptions {
  maxStates?: number;
  disableAllSockets?: boolean;
  disabledBlockIndices?: ReadonlySet<number>;
}

export interface SolveResult {
  solvable: boolean;
  par: number | null;
  path: Direction[];
  statesExplored: number;
}

export interface VerifyResult {
  valid: boolean;
  par: number | null;
  reason?: string;
}

function encodeStateKey(state: GameState): string {
  const twinPart = state.twin ? `${state.twin.x},${state.twin.y}` : '-';
  const blocksPart = state.blocks
    .map((b) => `${b.x},${b.y}:${b.rule}`)
    .sort()
    .join('|');
  return `${state.hero.x},${state.hero.y};${twinPart};${blocksPart}`;
}

export function solveLevel(level: LevelDef, options: SolveOptions = {}): SolveResult {
  const maxStates = options.maxStates ?? 40_000;
  const effectiveLevel: LevelDef = options.disableAllSockets
    ? { ...level, sockets: [] }
    : level;

  const init = createInitialState(effectiveLevel, {
    disabledBlockIndices: options.disabledBlockIndices,
  });
  if (init.won) {
    return { solvable: true, par: 0, path: [], statesExplored: 1 };
  }

  const visited = new Set<string>([encodeStateKey(init)]);
  const queue: { state: GameState; path: Direction[] }[] = [{ state: init, path: [] }];
  let head = 0;

  while (head < queue.length && visited.size < maxStates) {
    const { state, path } = queue[head++];

    for (const dir of ALL_DIRECTIONS) {
      const res = stepMove(effectiveLevel, state, dir, {
        disabledBlockIndices: options.disabledBlockIndices,
      });
      if (!res.moved) continue;
      // Strip history inside BFS nodes so memory stays tiny
      const leanState: GameState = {
        ...res.state,
        history: [],
        ruleTimeline: [],
      };
      const nextPath = [...path, dir];
      if (res.won) {
        return {
          solvable: true,
          par: nextPath.length,
          path: nextPath,
          statesExplored: visited.size,
        };
      }
      const key = encodeStateKey(leanState);
      if (!visited.has(key)) {
        visited.add(key);
        queue.push({ state: leanState, path: nextPath });
      }
    }
  }

  return {
    solvable: false,
    par: null,
    path: [],
    statesExplored: visited.size,
  };
}

export function verifyLevel(level: LevelDef): VerifyResult {
  const mainSolve = solveLevel(level);
  if (!mainSolve.solvable || mainSolve.par === null || mainSolve.par === 0) {
    return {
      valid: false,
      par: mainSolve.par,
      reason: mainSolve.par === 0 ? 'Hero starts on goal' : 'Unsolvable',
    };
  }

  const par = mainSolve.par;

  if (level.sockets.length > 0 && level.blocks.length > 0) {
    const noSockets = solveLevel(level, { disableAllSockets: true });
    if (noSockets.solvable && noSockets.par !== null && noSockets.par <= par + 2) {
      return {
        valid: false,
        par,
        reason: `Bypassable without sockets (par ${par}, without ${noSockets.par})`,
      };
    }
  }

  for (let i = 0; i < level.blocks.length; i++) {
    const withoutChip = solveLevel(level, {
      disabledBlockIndices: new Set([i]),
    });
    if (withoutChip.solvable && withoutChip.par !== null && withoutChip.par <= par + 2) {
      return {
        valid: false,
        par,
        reason: `Chip ${i} (${level.blocks[i].rule}) is redundant (par ${par}, without ${withoutChip.par})`,
      };
    }
  }

  return { valid: true, par };
}
