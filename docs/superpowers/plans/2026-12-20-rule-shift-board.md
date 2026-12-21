# Rule-Shift Board Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the complete, responsive, zero-text 5×5 daily and campaign deduction puzzle game **Rule-Shift Board** with Cyber Arcade visuals (Dark Neon Grid & Light Ice Vector), custom bundled fonts, boot splash, transparent transition skeleton, interactive on-board lessons, 24 curated campaign levels, UTC daily + archive, endless procedural generator, Web Audio synth, and full Vitest verification.

**Architecture:** Pure deterministic TypeScript rule engine + BFS solver/verifier (`src/engine/`) decoupled from HiDPI HTML5 2D Canvas tween renderer (`src/render/`), Web Worker async puzzle generator, unified touch/keyboard controller (`src/input/`), procedural Web Audio synth (`src/audio/`), `localStorage` persistence (`src/storage/`), and responsive UI screens (`src/ui/`).

**Tech Stack:** Vite 6, TypeScript 5.7 (strict), Vitest 2.1, HTML5 2D Canvas, CSS Custom Properties, `@fontsource/oxanium`, `@fontsource/share-tech-mono`, Web Audio API, Web Workers.

**Spec:** [2026-12-20-rule-shift-board-design.md](../specs/2026-12-20-rule-shift-board-design.md)

## Global Constraints

- Grid fixed at `5×5` (`SIZE = 5`, coordinates `0..4`); no multi-word text grammar parsing.
- Bundled local fonts only: `@fontsource/oxanium` (600, 700, 800) and `@fontsource/share-tech-mono` (400).
- Themes: `Dark` (`Neon Grid`), `Light` (`Ice Vector`), and `Auto` (`prefers-color-scheme`), persisted in `localStorage`.
- Colorblind redundancy on every tile/chip (color + icon/shape + text label/pattern).
- Touch & layout parity: `100dvh`, `viewport-fit=cover`, `env(safe-area-inset-*)`, `touch-action: none` & `user-select: none` on game canvas, `>= 44×44px` interactive targets, fits `360×640` mobile without horizontal overflow, dedicated Zen Stage layout on `>= 900px` desktop.
- Zero external runtime network dependencies; works 100% offline in static bundle (`base: './'`).
- Daily epoch `#001` fixed at `2026-12-20` UTC; every puzzle (Lesson, Campaign, Daily, Endless) passes BFS solvability + per-chip anti-bypass verification.
- TypeScript `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true` (`tsc --noEmit && vite build` must pass cleanly).

## Review Focus

1. **Key-repeat & gesture scroll leaks:** Holding `Arrow`/`WASD` keys (`e.repeat === true`) or swiping on mobile canvas must not fire unintended repeat moves or scroll the page.
2. **`WRAP + SLIDE` & mid-slide `SPLIT` transitions:** Sliding unobstructed across wrapped edges must cap at `5` steps; activating/deactivating `SPLIT` mid-slide must resolve Ghost Twin spawn/despawn cleanly at end-of-move without mid-slide teleporting.
3. **Closed-gate softlock when `PHASE` turns OFF:** An entity/chip already standing on a violet gate when `PHASE` deactivates must remain safely and be allowed to step off, while new entry into closed gates stays blocked.
4. **Daily Official Score lock & Streak integrity:** Replaying today's Daily Board in Practice Replay must never overwrite today's official first-win score/Share Card, and clearing past Archive boards must never extend the live Daily Streak.
5. **Corrupted `localStorage` & slow Worker resilience:** Malformed JSON in `localStorage` must fall back cleanly to defaults without crashing boot splash, and Endless/Daily generator timeouts must fall back to curated verified seeds so the transparent skeleton never hangs.

---

### Task 1: Project Scaffold, Fonts, Theme Tokens & Responsive CSS

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore`
- Create: `src/render/theme.ts`, `src/style.css`
- Test: `src/render/__tests__/theme.test.ts`

**Interfaces:**
- Produces: `ThemeMode` (`'dark' | 'light' | 'auto'`), `ResolvedTheme` (`'dark' | 'light'`), `ThemePalette`, `RULE_META`, `resolveTheme(mode: ThemeMode, systemPrefersDark: boolean): ResolvedTheme`, `getThemePalette(theme: ResolvedTheme): ThemePalette`, `applyThemeToDocument(theme: ResolvedTheme): void`

- [ ] **Step 1: Initialize `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore` and install dependencies**
  - Configure `package.json` with scripts `dev`, `build` (`tsc --noEmit && vite build`), `preview`, `test` (`vitest run`), `test:watch` (`vitest`), dependencies `@fontsource/oxanium`, `@fontsource/share-tech-mono`, devDependencies `typescript`, `vite`, `vitest`, `@types/node`.
  - Configure `tsconfig.json` (`strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`) and `vite.config.ts` (`base: './'`, `test.include: ['src/**/*.test.ts']`).
  - Create `index.html` with `viewport-fit=cover`, inline dark/light pre-paint boot style to prevent FOUC, and `#app` mount.
  - Create `.gitignore` ignoring `node_modules`, `dist`, `.superpowers`.
  - Run: `npm install` in `/home/jis/Projects/games/rule-shift-board`.

- [ ] **Step 2: Write the failing test in `src/render/__tests__/theme.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { getThemePalette, resolveTheme, RULE_META } from '../theme';

describe('theme', () => {
  it('resolves auto mode from system preference', () => {
    expect(resolveTheme('auto', true)).toBe('dark');
    expect(resolveTheme('auto', false)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('light', true)).toBe('light');
  });

  it('provides distinct Cyber Arcade palettes and all 4 rule metadata entries', () => {
    const dark = getThemePalette('dark');
    const light = getThemePalette('light');
    expect(dark.boardBg).not.toBe(light.boardBg);
    expect(dark.tileBg).toBe('#161b40');
    expect(light.tileBg).toBe('#ffffff');
    expect(Object.keys(RULE_META)).toEqual(['WRAP', 'PHASE', 'SLIDE', 'SPLIT']);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**
  - Run: `npx vitest run src/render/__tests__/theme.test.ts`
  - Expected: FAIL with module not found `../theme`.

- [ ] **Step 4: Implement `src/render/theme.ts` and `src/style.css`**
  - Implement `resolveTheme`, `getThemePalette`, `applyThemeToDocument`, and `RULE_META` (colors, short labels, geometric shape symbols, emoji tokens for Share Card) matching the Cyber Arcade Dark Neon Grid (`#070816`, `#12173d`, `#161b40`, `#2d3561`) and Light Ice Vector (`#eef3ff`, `#ffffff`, `#cbd5e1`) tokens.
  - Implement `src/style.css` importing `@fontsource/oxanium/600.css`, `700.css`, `800.css` and `@fontsource/share-tech-mono/400.css`, CSS variables for `[data-theme="dark"]` and `[data-theme="light"]`, Boot Splash overlay, Transparent Frosted Skeleton (`backdrop-filter: blur(7px)`), Option A Responsive Home (Desktop 3-col / Tablet 2-col / Mobile `100dvh` stack), Option C Zen Stage Game Screen (Desktop floating pills + flanking Rule Badges / Mobile `100dvh` native dock), Modals, `:focus-visible` rings, and `[data-motion="reduced"]` / `prefers-reduced-motion` rules.

- [ ] **Step 5: Run test to verify it passes**
  - Run: `npx vitest run src/render/__tests__/theme.test.ts`
  - Expected: PASS (2 tests).

---

### Task 2: Pure 5×5 Rule Engine (`WRAP`, `PHASE`, `SLIDE`, `SPLIT`)

**Files:**
- Create: `src/engine/constants.ts`, `src/engine/types.ts`, `src/engine/sim.ts`
- Test: `src/engine/__tests__/sim.test.ts`

**Interfaces:**
- Produces: `BOARD_SIZE = 5`, `RuleKind`, `Coord`, `Direction`, `Vec2`, `Block`, `LevelDef`, `GameState`, `MoveRecord`, `MoveResult`, `coordKey(x, y)`, `DIR_VECTORS`, `computeActiveRules(blocks, sockets)`, `createInitialState(level)`, `stepMove(level, state, dir)`, `undoMove(state)`

- [ ] **Step 1: Write failing tests in `src/engine/__tests__/sim.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { computeActiveRules, createInitialState, stepMove, undoMove } from '../sim';
import type { LevelDef } from '../types';

const baseLevel = (overrides: Partial<LevelDef> = {}): LevelDef => ({
  id: 'test',
  name: 'Test',
  par: 5,
  walls: [],
  gates: [],
  sockets: [{ x: 1, y: 1 }],
  hero: { x: 0, y: 2 },
  goal: { x: 4, y: 2 },
  blocks: [{ x: 1, y: 2, rule: 'WRAP' }],
  ...overrides,
});

describe('sim rule engine', () => {
  it('wraps hero and pushed chip across board boundaries when WRAP active', () => {
    const lv = baseLevel({
      sockets: [{ x: 0, y: 0 }],
      blocks: [{ x: 0, y: 0, rule: 'WRAP' }, { x: 4, y: 2, rule: 'PHASE' }],
      hero: { x: 3, y: 2 },
    });
    const res = stepMove(lv, createInitialState(lv), 'RIGHT');
    expect(res.moved).toBe(true);
    expect(res.state.hero).toEqual({ x: 4, y: 2 });
    expect(res.state.blocks[1]).toEqual({ x: 0, y: 2, rule: 'PHASE' });
  });

  it('allows stepping off a closed gate if PHASE turned off while standing on it, but blocks re-entry', () => {
    const lv = baseLevel({
      sockets: [{ x: 2, y: 2 }],
      gates: ['1,2'],
      hero: { x: 1, y: 2 },
      blocks: [{ x: 2, y: 2, rule: 'PHASE' }],
    });
    const s0 = createInitialState(lv);
    // Push PHASE chip off socket while hero stands on gate 1,2
    const s1 = stepMove(lv, s0, 'RIGHT');
    expect(s1.moved).toBe(true);
    expect(s1.state.hero).toEqual({ x: 2, y: 2 });
    expect(computeActiveRules(s1.state.blocks, lv.sockets).has('PHASE')).toBe(false);
    // Now hero standing on gate (if chip wasn't blocking) cannot re-enter 1,2 when PHASE is OFF
    const s2 = stepMove(lv, s1.state, 'LEFT');
    expect(s2.moved).toBe(false);
  });

  it('caps WRAP + SLIDE unobstructed loop at 5 steps without infinite loop', () => {
    const lv = baseLevel({
      sockets: [{ x: 0, y: 0 }, { x: 0, y: 1 }],
      blocks: [{ x: 0, y: 0, rule: 'WRAP' }, { x: 0, y: 1, rule: 'SLIDE' }],
      hero: { x: 2, y: 3 },
      goal: { x: 4, y: 4 },
    });
    const res = stepMove(lv, createInitialState(lv), 'RIGHT');
    expect(res.moved).toBe(true);
    expect(res.stepsTaken).toBe(5);
    expect(res.state.hero).toEqual({ x: 2, y: 3 });
  });

  it('carry-pushes 1 chip across ice on SLIDE and stops at obstacle or second chip', () => {
    const lv = baseLevel({
      sockets: [{ x: 0, y: 0 }],
      blocks: [
        { x: 0, y: 0, rule: 'SLIDE' },
        { x: 2, y: 2, rule: 'WRAP' },
        { x: 4, y: 2, rule: 'PHASE' },
      ],
      hero: { x: 0, y: 2 },
      goal: { x: 4, y: 4 },
    });
    const res = stepMove(lv, createInitialState(lv), 'RIGHT');
    expect(res.moved).toBe(true);
    expect(res.state.hero).toEqual({ x: 2, y: 2 });
    expect(res.state.blocks[1]).toEqual({ x: 3, y: 2, rule: 'WRAP' });
  });

  it('spawns Ghost Twin on SPLIT activation at mirrored coord after slide, moves with Hero precedence, and despawns when SPLIT turns off', () => {
    const lv = baseLevel({
      sockets: [{ x: 2, y: 2 }],
      blocks: [{ x: 2, y: 1, rule: 'SPLIT' }],
      hero: { x: 2, y: 0 },
      goal: { x: 4, y: 4 },
    });
    const s1 = stepMove(lv, createInitialState(lv), 'DOWN');
    expect(s1.state.hero).toEqual({ x: 2, y: 1 });
    expect(s1.state.twin).toEqual({ x: 2, y: 3 }); // mirrored (4-2, 4-1)
    const s2 = stepMove(lv, s1.state, 'RIGHT');
    expect(s2.state.hero).toEqual({ x: 3, y: 1 });
    expect(s2.state.twin).toEqual({ x: 3, y: 3 });
    // Undo reverts moves cleanly
    const reverted = undoMove(s2.state);
    expect(reverted.moves).toBe(1);
    expect(reverted.hero).toEqual({ x: 2, y: 1 });
  });

  it('allows chips on EXIT without winning and wins when Hero steps onto EXIT even pushing a chip off EXIT', () => {
    const lv = baseLevel({
      sockets: [],
      blocks: [{ x: 3, y: 2, rule: 'WRAP' }],
      hero: { x: 2, y: 2 },
      goal: { x: 3, y: 2 },
    });
    const res = stepMove(lv, createInitialState(lv), 'RIGHT');
    expect(res.moved).toBe(true);
    expect(res.state.hero).toEqual({ x: 3, y: 2 });
    expect(res.state.blocks[0]).toEqual({ x: 4, y: 2, rule: 'WRAP' });
    expect(res.state.won).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**
  - Run: `npx vitest run src/engine/__tests__/sim.test.ts`
  - Expected: FAIL with module not found.

- [ ] **Step 3: Implement `src/engine/constants.ts`, `src/engine/types.ts`, and `src/engine/sim.ts`**
  - Define exact types (`RuleKind`, `LevelDef`, `GameState` with `history` snapshots + `ruleTimeline: RuleKind[][]`, `MoveResult` with `stepEvents` for animation tweens/wrap flashes/sfx triggers).
  - Implement `stepMove` enforcing:
    - `SLIDE` check at move start (`maxSteps = 5` if `SLIDE` active, else `1`).
    - 1-chip push limit; `EXIT` walkable floor; gate exit allowed when standing on closed gate while entry into closed gate is blocked.
    - Deterministic Two-Phase Step when `SPLIT` active (Hero precedence, Twin holds on conflict, allows stepping into vacated cell).
    - End-of-move `SPLIT` spawn at `(4 - hero.x, 4 - hero.y)` (with BFS nearest-open fallback) and clean despawn when `SPLIT` turns OFF.
    - `undoMove` restoring previous snapshot including `moves` and `ruleTimeline`.

- [ ] **Step 4: Run test to verify it passes**
  - Run: `npx vitest run src/engine/__tests__/sim.test.ts`
  - Expected: PASS (all 6 test cases, including Review Focus #2 & #3).

---

### Task 3: Deterministic PRNG, BFS Solver & Anti-Bypass Verifier

**Files:**
- Create: `src/engine/prng.ts`, `src/engine/solver.ts`
- Test: `src/engine/__tests__/solver.test.ts`

**Interfaces:**
- Consumes: `LevelDef`, `RuleKind`, `Direction`, `createInitialState`, `stepMove` from `src/engine/`
- Produces: `hashSeed(seed: string): number`, `createPrng(seed: number | string): () => number`, `SolveOptions`, `SolveResult` (`{ solvable: boolean; par: number | null; path: Direction[]; statesExplored: number }`), `VerifyResult` (`{ valid: boolean; par: number | null; reason?: string }`), `solveLevel(level: LevelDef, options?: SolveOptions): SolveResult`, `verifyLevel(level: LevelDef): VerifyResult`

- [ ] **Step 1: Write failing tests in `src/engine/__tests__/solver.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { createPrng } from '../prng';
import { solveLevel, verifyLevel } from '../solver';
import type { LevelDef } from '../types';

describe('solver & verifier', () => {
  it('produces deterministic PRNG streams from string seeds', () => {
    const a = createPrng('2026-12-20');
    const b = createPrng('2026-12-20');
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it('finds exact par and passes anti-bypass when WRAP chip is required', () => {
    const validWrap: LevelDef = {
      id: 'd1',
      name: 'Wrap Test',
      par: 5,
      walls: ['3,0', '3,1', '3,2', '3,3', '3,4'],
      gates: [],
      sockets: [{ x: 1, y: 1 }],
      hero: { x: 0, y: 2 },
      goal: { x: 4, y: 2 },
      blocks: [{ x: 1, y: 2, rule: 'WRAP' }],
    };
    const res = verifyLevel(validWrap);
    expect(res.valid).toBe(true);
    expect(res.par).toBe(5);
  });

  it('rejects bypassable levels where a placed chip is not needed', () => {
    const bypassable: LevelDef = {
      id: 'bad',
      name: 'Bypassable',
      par: 4,
      walls: ['3,0', '3,1', '3,3', '3,4'], // gap at 3,2!
      gates: [],
      sockets: [{ x: 1, y: 1 }],
      hero: { x: 0, y: 2 },
      goal: { x: 4, y: 2 },
      blocks: [{ x: 1, y: 2, rule: 'WRAP' }],
    };
    const res = verifyLevel(bypassable);
    expect(res.valid).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**
  - Run: `npx vitest run src/engine/__tests__/solver.test.ts`
  - Expected: FAIL with module not found.

- [ ] **Step 3: Implement `src/engine/prng.ts` and `src/engine/solver.ts`**
  - `prng.ts`: FNV-1a `hashSeed` + `mulberry32` generator.
  - `solver.ts`: BFS over canonical state key (`hero + twin + sorted blocks`), enforcing `maxStates` cap (default `40_000`) and optional `disabledSocketIndices` / `disabledBlockIndices` in `SolveOptions`.
  - `verifyLevel`: checks `solvable`, checks `allSocketsDisabled` fails (`!s.solvable || s.par! > par + 2`), and checks **every placed chip** individually (`disabledBlockIndex: i` yields `!s.solvable || s.par! > par + 2`).

- [ ] **Step 4: Run test to verify it passes**
  - Run: `npx vitest run src/engine/__tests__/solver.test.ts`
  - Expected: PASS (3 tests).

---

### Task 4: Interactive Lessons (4), Curated Campaign (24), Daily & Endless Generator + Web Worker

**Files:**
- Create: `src/engine/levels.ts`, `src/engine/generator.ts`, `src/engine/worker.ts`, `src/engine/workerClient.ts`
- Test: `src/engine/__tests__/levels.test.ts`, `src/engine/__tests__/generator.test.ts`

**Interfaces:**
- Consumes: `LevelDef`, `RuleKind`, `createPrng`, `solveLevel`, `verifyLevel`
- Produces:
  - `LessonDef` (`LevelDef & { stepNum: number; prompt: string; cueCell: Coord; ruleFocus: RuleKind }`)
  - `TUTORIAL_LESSONS: LessonDef[]` (4 lessons)
  - `CAMPAIGN_CHAPTERS: ChapterDef[]` (4 chapters × 6 levels = 24 levels in `CAMPAIGN_LEVELS`)
  - `DAILY_EPOCH_UTC = '2026-12-20'`
  - `EndlessTier = '1R' | '2R' | '3R'`
  - `getDailyNumber(dateStr: string): number`, `getDateFromDailyNumber(num: number): string`, `getDailyTier(dateStr: string): EndlessTier`, `getUtcDateString(date?: Date): string`
  - `generateDailyBoard(dateStr: string): LevelDef`, `generateEndlessBoard(tier: EndlessTier, seed: string): LevelDef`
  - `requestBoardAsync(kind: 'daily' | 'endless', params: { dateStr?: string; tier?: EndlessTier; seed?: string }): Promise<LevelDef>`

- [ ] **Step 1: Write failing tests in `src/engine/__tests__/levels.test.ts` and `src/engine/__tests__/generator.test.ts`**
  - `levels.test.ts`: Assert `TUTORIAL_LESSONS.length === 4`, `CAMPAIGN_LEVELS.length === 24`, 4 chapters of 6 levels (`Ch 1: WRAP`, `Ch 2: PHASE & SLIDE`, `Ch 3: Rule Collisions`, `Ch 4: SPLIT & Master`), and run `verifyLevel(lv)` on EVERY lesson and EVERY campaign level asserting `res.valid === true` and `res.par === lv.par`.
  - `generator.test.ts`: Assert `getDailyNumber('2026-12-20') === 1`, `getDailyNumber('2026-12-21') === 2`, weekly tier mapping, `generateDailyBoard('2026-12-20')` is deterministic and passes `verifyLevel`, and `generateEndlessBoard` for `'1R'`, `'2R'`, `'3R'` returns valid `verifyLevel` boards.

- [ ] **Step 2: Run tests to verify they fail**
  - Run: `npx vitest run src/engine/__tests__/levels.test.ts src/engine/__tests__/generator.test.ts`
  - Expected: FAIL with module not found.

- [ ] **Step 3: Author `src/engine/levels.ts` (4 Lesson boards + 24 Campaign boards)**
  - Build a small temporary node verification script or run `vitest` iteratively while authoring the 24 boards so every single board's `par` is exact and passes strict per-chip anti-bypass!

- [ ] **Step 4: Implement `src/engine/generator.ts`, `src/engine/worker.ts`, and `src/engine/workerClient.ts`**
  - `generator.ts`: Deterministic seeded board builder with template + randomized walls/gates/sockets/chips filtered by `verifyLevel`, bounded search iterations (`<= 120` candidates) plus a curated verified fallback pool per tier so slow devices never hang (Review Focus #5).
  - `worker.ts` & `workerClient.ts`: Offloads `generateDailyBoard` / `generateEndlessBoard` to Web Worker (with `typeof Worker !== 'undefined'` check and graceful inline fallback).

- [ ] **Step 5: Run tests to verify they pass**
  - Run: `npx vitest run src/engine/__tests__/levels.test.ts src/engine/__tests__/generator.test.ts`
  - Expected: PASS (all 4 lessons, all 24 campaign levels, daily & endless generation verified).

---

### Task 5: `localStorage` Persistence & Wordle Share Card Formatter

**Files:**
- Create: `src/storage/persistence.ts`, `src/ui/shareCard.ts`
- Test: `src/storage/__tests__/persistence.test.ts`, `src/ui/__tests__/shareCard.test.ts`

**Interfaces:**
- Consumes: `ThemeMode` (`src/render/theme.ts`), `RuleKind` (`src/engine/types.ts`), `EndlessTier` (`src/engine/generator.ts`)
- Produces:
  - `SettingsState` (`{ theme: ThemeMode; sound: boolean; inputMode: 'swipe-tap' | 'swipe-only'; motion: 'smooth' | 'reduced' }`)
  - `DailyRecord` (`{ dateStr: string; dailyNum: number; officialMoves: number; par: number; timeline: RuleKind[][]; practiceBestMoves: number | null }`)
  - `SaveData` (`{ settings: SettingsState; campaign: { unlockedIndex: number; stars: Record<string, number>; bestMoves: Record<string, number> }; daily: { streak: number; lastOfficialDate: string | null; records: Record<string, DailyRecord> }; endless: { solvedCount: number; lastTier: EndlessTier }; tutorialDone: boolean }`)
  - `loadSaveData(storage?: Storage): SaveData`, `saveSaveData(data: SaveData, storage?: Storage): void`, `resetProgress(storage?: Storage): SaveData`, `recordCampaignWin(...)`, `recordDailyWin(data, dateStr, dailyNum, moves, par, timeline, isLiveToday): SaveData`
  - `formatShareCard(dailyNum: number, moves: number, par: number, timeline: RuleKind[][]): string`

- [ ] **Step 1: Write failing tests in `src/storage/__tests__/persistence.test.ts` and `src/ui/__tests__/shareCard.test.ts`**
  - `persistence.test.ts`:
    - Recovers cleanly from corrupted JSON in `localStorage` (Review Focus #5).
    - First live Daily win locks `officialMoves` and `timeline` and increments `streak`; subsequent Practice Replay updates `practiceBestMoves` WITHOUT overwriting `officialMoves` or incrementing `streak` (Review Focus #4).
    - Past Archive win (`isLiveToday = false`) records completion without extending `streak` (Review Focus #4).
    - `resetProgress` preserves or resets cleanly as designed and returns fresh defaults.
  - `shareCard.test.ts`:
    - Formats `Rule-Shift #001 • 5/5 ★` with `⬜` (0 rules), `🟦` (`WRAP`), `🟪` (`PHASE`), `🟨` (`SLIDE`), `🩷` (`SPLIT`), `⚡` (2+ rules), ending in `🟩`.

- [ ] **Step 2: Run tests to verify they fail**
  - Run: `npx vitest run src/storage/__tests__/persistence.test.ts src/ui/__tests__/shareCard.test.ts`
  - Expected: FAIL with module not found.

- [ ] **Step 3: Implement `src/storage/persistence.ts` and `src/ui/shareCard.ts`**

- [ ] **Step 4: Run tests to verify they pass**
  - Run: `npx vitest run src/storage/__tests__/persistence.test.ts src/ui/__tests__/shareCard.test.ts`
  - Expected: PASS.

---

### Task 6: Web Audio Synth, Unified Input Controller & Animated 2D Canvas Renderer

**Files:**
- Create: `src/audio/synth.ts`, `src/input/controller.ts`, `src/render/canvasRenderer.ts`
- Test: `src/input/__tests__/controller.test.ts`

**Interfaces:**
- Consumes: `Direction`, `LevelDef`, `GameState`, `MoveResult`, `ThemePalette`, `ResolvedTheme`
- Produces:
  - `SoundSynth`: `unlock()`, `setMuted(muted: boolean)`, `play(kind: 'step' | 'wall' | 'ruleOn' | 'ruleOff' | 'wrap' | 'win')`
  - `InputController`: binds canvas pointer (`swipe` `>= 22px` + optional `tap-relative` hero quadrant), keyboard (`WASD`/`Arrows` with `e.preventDefault()` and `e.repeat` ignored, `Z`/`Backspace`, `R`, `M`, `Enter`/`C`, `Esc`), and `visibilitychange`/`blur` state reset; `setInputMode(mode)`, `setHeroLookup(fn)`, `destroy()`
  - `CanvasRenderer`: `attach(canvas)`, `setTheme(theme)`, `setReducedMotion(reduced)`, `setCueCell(coord | null)`, `renderStatic(level, state)`, `animateMove(level, prevState, result)` (`110ms` cubic-out tween + wrap portal ghost flash + socket activation ripple + ice sheen + holographic Twin pulse), `destroy()`

- [ ] **Step 1: Write failing tests in `src/input/__tests__/controller.test.ts`**
  - Verify `e.repeat === true` on Arrow/WASD keys does NOT dispatch a move (Review Focus #1).
  - Verify `Arrow` keys call `preventDefault()`, `Z`/`Backspace` fires `onUndo`, `R` fires `onReset`, `M` fires `onToggleMute`, and `swipe-only` ignores taps `< 22px` while `swipe-tap` converts taps relative to Hero position.

- [ ] **Step 2: Run test to verify it fails**
  - Run: `npx vitest run src/input/__tests__/controller.test.ts`
  - Expected: FAIL with module not found.

- [ ] **Step 3: Implement `src/audio/synth.ts`, `src/input/controller.ts`, and `src/render/canvasRenderer.ts`**
  - `synth.ts`: Safe `AudioContext` lazy creation on gesture, pleasant Web Audio oscillator envelopes, no uncaught errors in headless/no-audio browsers.
  - `controller.ts`: Exact swipe/tap/keyboard parity + `blur`/`visibilitychange` cleanup.
  - `canvasRenderer.ts`: HiDPI (`devicePixelRatio`) sizing, smooth `requestAnimationFrame` loop only while animating or ambient rule effects active (respecting `reducedMotion`), crisp Cyber Arcade Dark & Light rendering with shape+label colorblind redundancy.

- [ ] **Step 4: Run test to verify it passes**
  - Run: `npx vitest run src/input/__tests__/controller.test.ts`
  - Expected: PASS.

---

### Task 7: Full UI Screens, Boot Splash, Transparent Skeleton, Modals & App Orchestration

**Files:**
- Create: `src/ui/icons.ts`, `src/ui/splash.ts`, `src/ui/skeleton.ts`, `src/ui/home.ts`, `src/ui/gameView.ts`, `src/ui/modals.ts`, `src/main.ts`, `README.md`

**Interfaces:**
- Consumes: All modules from Tasks 1–6
- Produces: Complete mounted SPA inside `#app` implementing:
  - **Boot Splash (`src/ui/splash.ts`):** 4-chip pulse logo + `RULE-SHIFT BOARD` + progress bar, fades out `220ms` after fonts (`document.fonts.ready`) + state hydrate.
  - **Transparent Route Skeleton (`src/ui/skeleton.ts`):** `showSkeleton(label)` / `hideSkeleton()` translucent frosted overlay (`backdrop-filter: blur(7px)`) with 3×3 shimmering mini-grid for page transitions and async Web Worker board generation.
  - **Home Page (`src/ui/home.ts`):** Responsive Option A (Header + Daily Hero Card + Desktop 3-col / Tablet 2-col / Mobile `100dvh` stack + inline Endless `1R/2R/3R` difficulty selector + Archive button).
  - **Game Screen (`src/ui/gameView.ts`):** Responsive Option C (Desktop floating top pill + flanking 4 Rule Badges + centered Canvas + bottom pills; Mobile `100dvh` top bar + horizontal 4-rule strip + touch-isolated Canvas + `>= 48px` bottom dock), interactive Lesson prompt pill + pulsing cue ring, ARIA live region announcing moves/rules/win, Win Banner + `Share Result` clipboard copy + toast.
  - **Modals (`src/ui/modals.ts`):** Settings Modal (`Theme`, `Sound FX`, `Touch Input`, `Motion`, 2-step `Reset Progress`), Campaign Level Select (4 chapters × 6 levels with stars/locks), Daily Archive list/calendar (`#001`..today UTC).
  - **Entry (`src/main.ts`):** Wires router/state, keyboard shortcuts, persistence, synth, renderer, and responsive layout.

- [ ] **Step 1: Create `src/ui/icons.ts`, `src/ui/splash.ts`, `src/ui/skeleton.ts`**
- [ ] **Step 2: Create `src/ui/modals.ts` (Settings, Campaign Map, Daily Archive)**
- [ ] **Step 3: Create `src/ui/home.ts` and `src/ui/gameView.ts`**
- [ ] **Step 4: Wire `src/main.ts` and write `README.md`**
- [ ] **Step 5: Run full test suite & TypeScript/Vite production build**
  - Run: `npx vitest run && npm run build`
  - Expected: All unit/level/solver/persistence/input tests PASS and `tsc --noEmit && vite build` exits 0 with zero warnings/errors.
- [ ] **Step 6: Verify live UI across Desktop (`1280×800`), Tablet (`768×1024`), and Mobile (`360×640`) in Dark & Light modes**
  - Start preview/dev server locally and inspect/test all screens (Boot Splash, Home, Transparent Skeleton, Interactive Lesson, Campaign, Daily + Share, Endless + Difficulty, Settings Dark/Light toggle, keyboard + pointer parity) against `../cross-device-game-analysis/parity-checklist.md`.
