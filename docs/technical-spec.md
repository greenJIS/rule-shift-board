# Rule-Shift Board — Technical Specification

## Demo Reference
- Throwaway prototype for feel reference: `../cross-device-game-analysis/demo/games/rule-shift-board.js`

## Recommended Stack
- **Build:** Vite + TypeScript + HTML5 2D Canvas (or crisp CSS Grid/SVG for smooth chip sliding tweens).
- **Testing & Level Tooling:** Vitest + Node CLI generator/verifier script.
- **Storage:** `localStorage` for daily streak, best moves vs par, and archive completion.

## Core Data Model
```ts
type RuleKind = 'WRAP' | 'PHASE' | 'SLIDE' | 'SPLIT';

type LevelDef = {
  id: string;
  par: number;
  walls: Set<string>;
  gates: Set<string>;
  sockets: { x: number; y: number }[];
  hero: { x: number; y: number };
  goal: { x: number; y: number };
  blocks: { x: number; y: number; rule: RuleKind }[];
};
```

## Rule Resolution & Edge Cases
1. **Dynamic Rule Recalculation:** Derive `activeRules` dynamically from `blocks` resting on `sockets` before and after every move.
2. **Simultaneous `WRAP` + `SLIDE` Cycle Guard:**
   - If `SLIDE` and `WRAP` are both active along an unobstructed row/column, cap single slide loop at `SIZE` (`5`) steps back to starting cell so the game never infinite-loops!
3. **Rule Transition Mid-Slide:**
   - Decide cleanly: evaluate slide distance from rules active at move start (predictable!), or re-check at each step when pushing a chip off/onto a socket. Lock one rule in unit tests and document clearly.

## BFS Puzzle Verifier & Daily Generator
Every daily puzzle (seeded from `YYYY-MM-DD`) must pass automated BFS verification before release:
1. **Solvable:** BFS finds a valid path from initial state to `goal`.
2. **Exact Par:** `level.par = shortestPath.length`.
3. **No Rule Bypass:** Re-run BFS with sockets disabled (or target rule removed); assert `unsolvable` or `shortestWithoutRule > par + 2`.
4. **Daily Share Formatter:** Serialize move history + rule activation timeline into deterministic spoiler-free emoji summary (`Rule-Shift #001 • 7/7`).
