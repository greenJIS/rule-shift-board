import { BOARD_SIZE, DIR_VECTORS } from './constants';
import type {
  Block,
  BlockStepTrace,
  Coord,
  Direction,
  GameState,
  LevelDef,
  MoveResult,
  RuleKind,
  StateSnapshot,
  StepTrace,
} from './types';

export function coordKey(x: number, y: number): string {
  return `${x},${y}`;
}

function sameCoord(a: Coord, b: Coord): boolean {
  return a.x === b.x && a.y === b.y;
}

export interface SimOptions {
  disabledBlockIndices?: ReadonlySet<number>;
}

export function computeActiveRules(
  blocks: readonly Block[],
  sockets: readonly Coord[],
  disabledBlockIndices?: ReadonlySet<number>,
): Set<RuleKind> {
  const on = new Set<RuleKind>();
  for (const sock of sockets) {
    const idx = blocks.findIndex((b) => b.x === sock.x && b.y === sock.y);
    if (idx >= 0 && !disabledBlockIndices?.has(idx)) {
      on.add(blocks[idx].rule);
    }
  }
  return on;
}

function isBlockedForEntry(
  x: number,
  y: number,
  rules: ReadonlySet<RuleKind>,
  level: LevelDef,
): boolean {
  const key = coordKey(x, y);
  if (level.walls.includes(key)) return true;
  if (level.gates.includes(key) && !rules.has('PHASE')) return true;
  return false;
}

function stepCoord(
  x: number,
  y: number,
  dx: number,
  dy: number,
  rules: ReadonlySet<RuleKind>,
): { x: number; y: number; wrapped: boolean } | null {
  let nx = x + dx;
  let ny = y + dy;
  if (rules.has('WRAP')) {
    const wx = ((nx % BOARD_SIZE) + BOARD_SIZE) % BOARD_SIZE;
    const wy = ((ny % BOARD_SIZE) + BOARD_SIZE) % BOARD_SIZE;
    return { x: wx, y: wy, wrapped: wx !== nx || wy !== ny };
  }
  if (nx < 0 || ny < 0 || nx >= BOARD_SIZE || ny >= BOARD_SIZE) return null;
  return { x: nx, y: ny, wrapped: false };
}

function findSpawnTwinCoord(
  hero: Coord,
  blocks: readonly Block[],
  rules: ReadonlySet<RuleKind>,
  level: LevelDef,
): Coord | null {
  const mirrorX = BOARD_SIZE - 1 - hero.x;
  const mirrorY = BOARD_SIZE - 1 - hero.y;
  const isOccupiedByChip = (cx: number, cy: number) =>
    blocks.some((b) => b.x === cx && b.y === cy);

  const isValidSpawn = (cx: number, cy: number) =>
    !(cx === hero.x && cy === hero.y) &&
    !isBlockedForEntry(cx, cy, rules, level) &&
    !isOccupiedByChip(cx, cy);

  if (isValidSpawn(mirrorX, mirrorY)) {
    return { x: mirrorX, y: mirrorY };
  }

  // Deterministic BFS order from mirror point
  const visited = new Set<string>([coordKey(mirrorX, mirrorY)]);
  const queue: Coord[] = [{ x: mirrorX, y: mirrorY }];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (isValidSpawn(cur.x, cur.y)) return cur;
    for (const [dx, dy] of [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= BOARD_SIZE || ny >= BOARD_SIZE) continue;
      const key = coordKey(nx, ny);
      if (visited.has(key)) continue;
      visited.add(key);
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

function cloneSnapshot(s: StateSnapshot): StateSnapshot {
  return {
    hero: { ...s.hero },
    twin: s.twin ? { ...s.twin } : null,
    blocks: s.blocks.map((b) => ({ ...b })),
    moves: s.moves,
    won: s.won,
    ruleTimeline: s.ruleTimeline.map((r) => [...r]),
  };
}

export function createInitialState(level: LevelDef, options?: SimOptions): GameState {
  const blocks = level.blocks.map((b) => ({ ...b }));
  const rules = computeActiveRules(blocks, level.sockets, options?.disabledBlockIndices);
  const twin = rules.has('SPLIT')
    ? findSpawnTwinCoord(level.hero, blocks, rules, level)
    : null;
  return {
    hero: { ...level.hero },
    twin,
    blocks,
    moves: 0,
    won: sameCoord(level.hero, level.goal),
    ruleTimeline: [],
    history: [],
  };
}

interface ActorPlan {
  from: Coord;
  to: Coord;
  wrapped: boolean;
  blockIdx: number;
  blockTo: Coord | null;
  blockWrapped: boolean;
}

function planActorStep(
  actor: Coord,
  dx: number,
  dy: number,
  blocks: readonly Block[],
  rules: ReadonlySet<RuleKind>,
  level: LevelDef,
): ActorPlan | null {
  const next = stepCoord(actor.x, actor.y, dx, dy, rules);
  if (!next) return null;
  if (isBlockedForEntry(next.x, next.y, rules, level)) return null;

  const blockIdx = blocks.findIndex((b) => b.x === next.x && b.y === next.y);
  if (blockIdx >= 0) {
    const bNext = stepCoord(next.x, next.y, dx, dy, rules);
    if (!bNext) return null;
    if (isBlockedForEntry(bNext.x, bNext.y, rules, level)) return null;
    const secondBlock = blocks.some((b, idx) => idx !== blockIdx && b.x === bNext.x && b.y === bNext.y);
    if (secondBlock) return null;
    return {
      from: actor,
      to: { x: next.x, y: next.y },
      wrapped: next.wrapped,
      blockIdx,
      blockTo: { x: bNext.x, y: bNext.y },
      blockWrapped: bNext.wrapped,
    };
  }

  return {
    from: actor,
    to: { x: next.x, y: next.y },
    wrapped: next.wrapped,
    blockIdx: -1,
    blockTo: null,
    blockWrapped: false,
  };
}

export function stepMove(
  level: LevelDef,
  state: GameState,
  dir: Direction,
  options?: SimOptions,
): MoveResult {
  if (state.won) {
    return {
      moved: false,
      won: true,
      stepsTaken: 0,
      wrapped: false,
      rulesChanged: false,
      activatedRules: [],
      deactivatedRules: [],
      state,
      traces: [],
    };
  }

  const beforeRules = computeActiveRules(state.blocks, level.sockets, options?.disabledBlockIndices);
  const maxSteps = beforeRules.has('SLIDE') ? BOARD_SIZE : 1;
  const { x: dx, y: dy } = DIR_VECTORS[dir];

  const snap = cloneSnapshot(state);
  let hero: Coord = { ...state.hero };
  let twin: Coord | null = state.twin ? { ...state.twin } : null;
  const blocks: Block[] = state.blocks.map((b) => ({ ...b }));

  let heroActive = true;
  let twinActive = twin !== null;
  let stepsTaken = 0;
  let anyWrapped = false;
  const traces: StepTrace[] = [];

  for (let step = 0; step < maxSteps; step++) {
    const curRules = computeActiveRules(blocks, level.sockets, options?.disabledBlockIndices);

    const heroPlan = heroActive ? planActorStep(hero, dx, dy, blocks, curRules, level) : null;
    const twinPlan =
      twinActive && twin !== null ? planActorStep(twin, dx, dy, blocks, curRules, level) : null;

    let heroAccept = heroPlan !== null;
    let twinAccept = twinPlan !== null;

    // Resolve actor-vs-actor & shared destination conflicts (Hero precedence)
    for (let pass = 0; pass < 2; pass++) {
      const heroTargetPos = heroAccept && heroPlan ? heroPlan.to : hero;
      const twinTargetPos = twinAccept && twinPlan ? twinPlan.to : twin;

      if (twinAccept && twinPlan) {
        if (sameCoord(twinPlan.to, heroTargetPos)) {
          twinAccept = false;
        } else if (twinPlan.blockTo && sameCoord(twinPlan.blockTo, heroTargetPos)) {
          twinAccept = false;
        } else if (
          heroAccept &&
          heroPlan?.blockTo &&
          (sameCoord(twinPlan.to, heroPlan.blockTo) ||
            (twinPlan.blockTo && sameCoord(twinPlan.blockTo, heroPlan.blockTo)))
        ) {
          twinAccept = false;
        }
      }

      if (heroAccept && heroPlan && twin !== null && !twinAccept) {
        if (
          sameCoord(heroPlan.to, twinTargetPos!) ||
          (heroPlan.blockTo && sameCoord(heroPlan.blockTo, twinTargetPos!))
        ) {
          heroAccept = false;
        }
      }
    }

    if (!heroAccept && !twinAccept) {
      break;
    }

    const heroFrom = { ...hero };
    const twinFrom = twin ? { ...twin } : null;
    const movedBlocks: BlockStepTrace[] = [];

    if (heroAccept && heroPlan) {
      if (heroPlan.blockIdx >= 0 && heroPlan.blockTo) {
        const b = blocks[heroPlan.blockIdx];
        movedBlocks.push({
          index: heroPlan.blockIdx,
          from: { x: b.x, y: b.y },
          to: { ...heroPlan.blockTo },
          wrapped: heroPlan.blockWrapped,
        });
        b.x = heroPlan.blockTo.x;
        b.y = heroPlan.blockTo.y;
        if (heroPlan.blockWrapped) anyWrapped = true;
      }
      hero = { ...heroPlan.to };
      if (heroPlan.wrapped) anyWrapped = true;
    } else {
      heroActive = false;
    }

    if (twinAccept && twinPlan && twin !== null) {
      if (twinPlan.blockIdx >= 0 && twinPlan.blockTo) {
        const b = blocks[twinPlan.blockIdx];
        movedBlocks.push({
          index: twinPlan.blockIdx,
          from: { x: b.x, y: b.y },
          to: { ...twinPlan.blockTo },
          wrapped: twinPlan.blockWrapped,
        });
        b.x = twinPlan.blockTo.x;
        b.y = twinPlan.blockTo.y;
        if (twinPlan.blockWrapped) anyWrapped = true;
      }
      twin = { ...twinPlan.to };
      if (twinPlan.wrapped) anyWrapped = true;
    } else {
      twinActive = false;
    }

    stepsTaken += 1;
    traces.push({
      heroFrom,
      heroTo: { ...hero },
      heroWrapped: Boolean(heroAccept && heroPlan?.wrapped),
      twinFrom,
      twinTo: twin ? { ...twin } : null,
      twinWrapped: Boolean(twinAccept && twinPlan?.wrapped),
      blocks: movedBlocks,
    });

    if (sameCoord(hero, level.goal)) {
      break;
    }
  }

  if (stepsTaken === 0) {
    return {
      moved: false,
      won: false,
      stepsTaken: 0,
      wrapped: false,
      rulesChanged: false,
      activatedRules: [],
      deactivatedRules: [],
      state,
      traces: [],
    };
  }

  const afterRules = computeActiveRules(blocks, level.sockets, options?.disabledBlockIndices);

  // Resolve SPLIT spawn / despawn cleanly at end of move
  if (afterRules.has('SPLIT')) {
    if (!twin) {
      twin = findSpawnTwinCoord(hero, blocks, afterRules, level);
    }
  } else {
    twin = null;
  }

  const activatedRules = [...afterRules].filter((r) => !beforeRules.has(r));
  const deactivatedRules = [...beforeRules].filter((r) => !afterRules.has(r));
  const rulesChanged = activatedRules.length > 0 || deactivatedRules.length > 0;
  const won = sameCoord(hero, level.goal);

  const nextState: GameState = {
    hero,
    twin,
    blocks,
    moves: state.moves + 1,
    won,
    ruleTimeline: [...state.ruleTimeline, [...afterRules]],
    history: [...state.history, snap],
  };

  return {
    moved: true,
    won,
    stepsTaken,
    wrapped: anyWrapped,
    rulesChanged,
    activatedRules,
    deactivatedRules,
    state: nextState,
    traces,
  };
}

export function undoMove(state: GameState): GameState {
  if (state.history.length === 0) return state;
  const prev = state.history[state.history.length - 1];
  return {
    ...cloneSnapshot(prev),
    history: state.history.slice(0, -1),
  };
}
