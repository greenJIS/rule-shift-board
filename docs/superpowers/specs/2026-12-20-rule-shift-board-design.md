# Rule-Shift Board — Design Specification

**Date:** 2026-12-20  
**Status:** Ready for user approval  
**Workspace:** `/home/jis/Projects/games/rule-shift-board`  
**Stack:** Vite + TypeScript + HTML5 2D Canvas + CSS Custom Properties + Vitest + Web Worker (BFS generator) + Web Audio Synth  

---

## 1. Intent & Goals

Build a complete, zero-text 5×5 daily and campaign logic puzzle game (**Rule-Shift Board**) where pushing glowing rule chips (`WRAP`, `PHASE`, `SLIDE`, `SPLIT`) onto recessed sockets rewrites board physics live.

**Goals:**
- Complete end-to-end game experience: animated boot splash screen, responsive Home hub, translucent page-transition skeleton for slower devices/networks, Interactive On-Board Tutorial, Campaign (24 levels), Daily Board + Archive, Endless Lab with difficulty selector, Settings modal, Dark & Light themes, custom bundled fonts, smooth Canvas/UI animations, and procedural Web Audio SFX.
- True multi-device ergonomics: native mobile app layout inside `100dvh` (never overflowing `360×640`), clean 2-column tablet layout, and a spacious board-first desktop experience (never a stretched mobile column).
- Every puzzle (Campaign, Daily, Endless) passes an automated BFS solvability + anti-bypass check.

**Non-Goals:**
- No text-grammar sentence parsing (`BABA IS YOU` word blocks).
- No grids larger than `5×5`.
- No backend server; all persistence (`localStorage`), daily seeding (`YYYY-MM-DD`), and BFS generation run locally in the browser.

---

## 2. Game Modes & Progression

1. **Interactive On-Board Lesson (4 Guided Steps):**
   - Runs directly on the live 5×5 Canvas board (zero popup tutorial walls).
   - *Builder Call:* Uses 4 short curated 5×5 lesson boards with passive pulsing cue rings and free-play movement (plus `Reset` button and gentle auto-hint pulse if stuck) so players feel real board physics rather than rigid move locks:
     1. Lesson 1 (`WRAP` Push): Push `WRAP` chip onto the purple socket.
     2. Lesson 2 (`WRAP` Bypass): Walk off the board edge to wrap past the wall and reach `EXIT`.
     3. Lesson 3 (`PHASE + SLIDE`): Activate `PHASE` + `SLIDE` to glide across ice through violet gates.
     4. Lesson 4 (`SPLIT` Twin): Activate `SPLIT` to maneuver Hero & Ghost Twin together to solve a split wall.
   - Accessible from Home (`Live Lesson`) and anytime from the in-game `? Lesson` / `? Cue` control.

2. **Daily Board (`YYYY-MM-DD` UTC Seeded) + Archive:**
   - Deterministic daily board generated/verified via BFS from the UTC date seed.
   - *Builder Call — Epoch & Weekly Curve:* `Rule-Shift #001` starts at `2026-12-20` UTC (Archive bounds `#001` through today's UTC date). Daily difficulty follows a weekly rhythm: Mon–Tue `1-Rule` / light `2-Rule`, Wed–Fri `2-Rule Collision`, Sat–Sun `3-Rule Chaos`.
   - **Daily Score, Streak & Replay Integrity (Locked):**
     - First win on today's live board locks today's **Official Score** and **Share Result** card; players may still hit **Practice Replay** afterward without overwriting their official score.
     - Only solving today's live UTC board extends **Daily Streak**; Archive clears earn `Solved` completion badges without incrementing Streak.
   - **Share Result Format (*Builder Call*):** Header `Rule-Shift #NNN • M/P` (plus `★` if `<= par`) followed by a spoiler-free per-move rule strip (`⬜` 0 active rules, `🟦` `WRAP`, `🟪` `PHASE`, `🟨` `SLIDE`, `🩷` `SPLIT`, `⚡` 2+ active rules simultaneously, ending in `🟩` `EXIT`).

3. **Campaign (24 Curated, BFS-Verified Levels across 4 Chapters):**
   - *Builder Call — Authoring:* Builder authors and BFS-verifies all 24 curated puzzles (using `../cross-device-game-analysis/demo/games/rule-shift-board.js` layouts as early inspirations).
   - **Chapter 1 (Levels 1–6):** `WRAP` fundamentals.
   - **Chapter 2 (Levels 7–12):** `PHASE` gates & `SLIDE` ice physics.
   - **Chapter 3 (Levels 13–18):** 2-Rule & 3-Rule Collisions (`WRAP + PHASE`, `WRAP + SLIDE`, `PHASE + SLIDE`).
   - **Chapter 4 (Levels 19–24):** `SPLIT` twin mechanics & Master multi-rule collisions.
   - *Builder Call — Unlocking & Stars:* Sequential unlock within Campaign (Level 1 unlocked initially; solving unlocks next level) with 3-tier Par stars (`3★` if `moves <= par`, `2★` if `moves <= par + 2`, `1★` for completion). **Undo** cleanly reverts `moves` and timeline history (so experimenting with Undo still earns `3★` / Par). All 24 levels are verified at build/test time via Vitest BFS assertions.

4. **Endless Lab (Procedural + Difficulty Selector):**
   - Three difficulty tiers selectable inline on Home or inside Endless Lab:
     - `1-Rule Warmup` (1 socket, 1 rule chip, par 4–7)
     - `2-Rule Collision` (2 sockets, 2 rule chips, par 6–12)
     - `3-Rule Chaos` (2–3 sockets including `SLIDE`/`SPLIT`, par 8–16)
   - Runs procedural generation + BFS verification inside a Web Worker (with graceful main-thread fallback if Workers are unavailable) behind the translucent loading skeleton so UI stays responsive on slower devices.

---

## 3. Core Rule Engine & Edge Cases

Grid is fixed `5×5` (`x, y ∈ [0..4]`).

### Entities & Active Rule Derivation
- **Static tiles:** Solid Walls (`#`), Violet Gates (`g`), Rule Sockets (`S`), Goal (`EXIT`). `EXIT` is walkable floor for both Hero/Twin and pushed chips (pushing a chip onto `EXIT` does not win; Hero stepping onto `EXIT` wins, even while pushing a chip off `EXIT`).
- **Dynamic entities:** Hero (`◆`), Rule Chips (`WRAP`, `PHASE`, `SLIDE`, `SPLIT`), Ghost Twin (`◇`, present only while `SPLIT` is active).
- **Single-Chip Push Limit:** Sokoban-style — Hero or Ghost Twin can push at most **1 chip** at a time (a second chip immediately behind it blocks the push).
- **`activeRules`:** Computed dynamically from any rule chip currently resting on a socket cell.

### Rule Semantics & Locked Edge Cases
1. **`WRAP`:** Stepping or pushing off any board edge wraps `(coord + 5) % 5`.
2. **`PHASE`:**
   - Violet gates (`g`) are impassable when `PHASE` is OFF and passable when `PHASE` is ON.
   - *Builder Call — Gate Deactivation Guard:* If `PHASE` turns OFF while Hero, Ghost Twin, or a chip is currently resting on a gate tile, they remain there safely and may step *off* that tile, while new entry into closed gates is blocked (prevents impossible softlocks).
3. **`SLIDE`:**
   - *Locked Decision:* `SLIDE` status is evaluated at the **start of the move** (`maxSteps = activeRulesAtStart.has('SLIDE') ? 5 : 1`) for predictable glide distance, while `WRAP` and `PHASE` resolve dynamically on each step of the move.
   - *Builder Call — Carry-Push & Mid-Slide Contact:* On each step `1..maxSteps`, if the next tile holds a chip, Hero/Twin attempts to carry-push that single chip 1 tile forward alongside them (whether adjacent at move start or encountered mid-slide); if the chip cannot advance (wall, closed gate, edge without `WRAP`, or second chip), that actor stops immediately before entering the chip's cell.
   - *Cycle Guard:* `maxSteps` is capped at `5` (`SIZE`), so `WRAP + SLIDE` along an unobstructed row/column cleanly loops back to the starting cell without hanging.
   - Sliding stops immediately when: hitting a wall/closed gate/board boundary (when `!WRAP`), Hero reaches `EXIT`, or a pushed chip is blocked from advancing.
4. **`SPLIT`:**
   - *Builder Call — Spawn, Mid-Slide & Collision Contract:*
     - `SPLIT` spawn/despawn resolves **after the move's slide steps complete** (if `SPLIT` turned ON during a slide, Twin spawns cleanly at end of move without sliding mid-turn; if `SPLIT` turned OFF during a move, Twin despawns at end of move).
     - When `SPLIT` transitions from OFF → ON, Ghost Twin (`◇`) spawns at the center-mirrored coordinate `(4 - hero.x, 4 - hero.y)`. If that cell is blocked by a wall, closed gate, chip, or occupied by Hero, fallback picks the first open non-wall/non-gate/non-chip/non-hero cell in deterministic BFS distance order from the mirror point (if none exists, Twin stays dormant until Hero moves).
     - On each move step `(dx, dy)` (up to `5` steps if `SLIDE` active at move start), Hero and Ghost Twin use a **Deterministic Two-Phase Step**: (1) compute candidate target (with optional 1-chip push) for Hero and Twin simultaneously, allowing either actor or pushed chip to move into a cell vacated by the other actor in the same step; (2) if both actors target the same destination cell or push chips toward the same destination cell, Hero takes precedence and Twin holds position for the remainder of the slide.
     - Only Hero (`◆`) reaching `EXIT` completes the board; Ghost Twin (`◇`) cannot trigger win directly, keeping puzzles clear and readable.

### BFS Solver & Validator
- State key encodes `hero(x,y) + twin(x,y|none) + sorted blocks(x,y,rule)`.
- *Builder Call — Per-Chip Anti-Bypass & Multi-Chip Ratios:*
  - Levels may have chip count `>=` socket count (enabling chip-swapping puzzles in Campaign and `3-Rule Chaos`).
  - For every Campaign level and generated Daily/Endless board:
    1. **Solvable:** BFS finds shortest path to `hero === goal`.
    2. **Exact Par:** `level.par = shortestPath.length`.
    3. **No Rule Bypass:** Re-run BFS with **each placed chip individually disabled from activating** (and with all sockets disabled); assert either `unsolvable` or `shortestWithoutChip > par + 2`. Procedural Web Worker generation caps search budget cleanly with curated fallback seeds so slow devices never stall.

---

## 4. Visual Aesthetic, Typography & Themes

**Selected Direction:** **Cyber Arcade**

- **Bundled Custom Fonts (`@fontsource` — 100% offline/local):**
  - Display & UI Headings: **Oxanium** (600, 700, 800)
  - Monospace Labels, Chip Text & Telemetry: **Share Tech Mono** (400)
- **Dark Mode (`Neon Grid`):**
  - Stage backdrop: radial `#12173d` → `#070816`, surface tiles `#161b40`, walls `#2d3561` with diagonal hatch.
- **Light Mode (`Ice Vector`):**
  - Stage backdrop: radial `#ffffff` → `#e4ecff`, surface tiles `#ffffff` with subtle indigo elevation shadow, walls `#cbd5e1` with crisp hatch.
- **Theme Setting:** Supports `Dark`, `Light`, and `Auto` (tracks OS `prefers-color-scheme`), persisted in `localStorage`.
- **Colorblind Redundancy:** Every element pairs color with shape + label:
  - `WRAP`: Cyan (`#0ea5e9` / `#22d3ee`) + wrap-arrow icon + dashed glowing outer board frame.
  - `PHASE`: Violet (`#8b5cf6` / `#a78bfa`) + portal diamond + dashed translucent gate barriers.
  - `SLIDE`: Amber (`#f59e0b`) + chevron streaks + animated diagonal ice sheen across walkable tiles.
  - `SPLIT`: Magenta (`#ec4899`) + twin-dot icon + hollow dashed Ghost Twin (`◇`).
  - `EXIT`: Emerald (`#10b981`) + concentric ring + `EXIT` label.
  - Hero: Warm orange (`#f97316`) solid diamond (`◆`).

---

## 5. Screen Architecture & Responsive UX

1. **Starting Boot Splash Screen:**
   - Displays animated 4-chip assembly (`WRAP/PHASE/SLIDE/SPLIT` colored tiles), `RULE-SHIFT BOARD` Oxanium title, and slim gradient progress bar while bundled fonts, audio synth, and persisted state hydrate. Fades out smoothly (`220ms`) into Home.

2. **Small Transparent Page-Transition Skeleton:**
   - Translucent frosted glass overlay (`backdrop-filter: blur(7px)` over the outgoing page) featuring a compact `3×3` shimmering neon/ice mini-grid and `"LOADING BOARD..."` label.
   - Displays during route transitions (with a short minimum frame on async operations so transitions never flash jarringly) and while the Web Worker solves/verifies Endless or Daily puzzles on slower devices.

3. **Home Page (Responsive Option A):**
   - **Header Bar:** Brand emblem (`◆ RULE-SHIFT`), Daily Streak pill, quick Theme toggle (`☀/☾`), and Settings gear (`⚙`).
   - **Hero Daily Card:** Today's Daily Board (`#NNN`, active rule preview icons, Par target, completion status, `PLAY →` CTA).
   - **Responsive Mode Grid:**
     - **Desktop (`>= 900px`):** 3-column row (`Interactive Lesson` | `Campaign` | `Endless Lab` with inline `1R / 2R / 3R` difficulty pills) + `Daily Archive` trigger.
     - **Tablet (`640px–899px`):** 2-column grid (`Campaign`, `Endless Lab`, `Interactive Lesson`, `Daily Archive`).
     - **Mobile (`< 640px`):** Native full-bleed `100dvh` vertical stack (`Hero Daily` → `Campaign` → `Endless Lab` with `1-Rule / 2-Rule / 3-Rule` pills → compact 2-button bottom row for `Lesson` & `Archive`).

4. **Game Screen (Zen Stage + Floating Pills — Option C):**
   - **Desktop (`>= 900px`):** Full-bleed atmospheric stage; slim floating top pill (`← Home · Mode/Level · Moves/Par · Theme · Settings`); large centered 5×5 Canvas (`~460–500px`) flanked unobtrusively left/right by glowing Rule Status Badges (`WRAP`, `PHASE`, `SLIDE`, `SPLIT` ON/OFF); floating bottom action pills (`Undo`, `Reset`, `Lesson/Cue`, `Levels`).
   - **Mobile & Tablet (`< 900px`):** Native app layout locked inside `100dvh` with `viewport-fit=cover` and `env(safe-area-inset-*)`: compact top bar, 4-chip horizontal Rule Status Strip, large touch-isolated 5×5 Canvas (`touch-action: none`, `user-select: none`, `>= 64px` cells on `360px`), and 4-button `>= 48px` tall thumb-dock (`Undo`, `Reset`, `Cue`, `Levels/Modes`) below the board so thumbs never occlude play.

5. **Settings Modal:**
   - Clean modal sheet with segmented controls:
     - **Theme:** `Dark` | `Light` | `Auto`
     - **Sound FX:** `On` | `Mute`
     - **Touch Input:** `Swipe + Tap` | `Swipe Only`
     - **Motion:** `Smooth` | `Reduced`
     - **Save Data:** `Reset Progress` (two-step inline confirmation).

6. **Campaign Level Map & Daily Archive Modal/Drawer:**
   - Chapter tabs (`Ch 1`–`Ch 4`), 6-tile level cards showing Par, Star rating (`★`), and lock state; Archive view for replaying past daily dates.

7. **Win Overlay & Daily Share:**
   - Animated completion card showing Moves vs. Par, Stars earned, `Share Result` (copies spoiler-free emoji summary + confirmation toast), `Next Level` / `New Endless` / `Replay`.

---

## 6. Animations, Audio & Input Parity

- **Canvas `requestAnimationFrame` Animations:**
  - `110ms` cubic-out interpolation for Hero, Twin, and pushed chip slides.
  - Edge-wrap split ghost flash when crossing board boundaries.
  - Socket snap ripple + instant glowing rule transition (dashed cyan wrap frame, translucent breathing violet gates, diagonal ice sheen across walkable tiles when `SLIDE` is active, holographic pulse on `SPLIT` twin).
  - Reduced Motion (`prefers-reduced-motion` or Settings `Reduced`): disables shakes, pulsing glows, and shimmer loops while keeping instant crisp state transitions.
- **Web Audio Synth:**
  - Unlocks cleanly on first user gesture; plays tactile step click, blocked bump, harmonic rule-toggle chime, wrap whoosh, and win arpeggio.
- **Input Parity (`parity-checklist.md` compliance):**
  - Touch/Pointer: 4-way swipe anywhere on board (`22px` threshold) + optional tap-relative to Hero (`Swipe + Tap` default, toggleable to `Swipe Only`).
  - Keyboard: `WASD` / `Arrows` (`e.preventDefault()`, `e.repeat` ignored on move press), `Z` / `Backspace` Undo, `R` Reset, `Enter` / `C` Share on win, `Esc` close modals, `M` quick mute.
  - Accessibility: Visible `:focus-visible` outlines, no `Tab` traps, ARIA live region announcing moves, active rule shifts, and win summary.
