# Rule-Shift Board — MVP Roadmap

## Milestones

### M0 — Prototype Reference (Done)
- Validated 5×5 push-to-socket `WRAP` & `PHASE` puzzles + BFS level checks in `../cross-device-game-analysis/demo/games/rule-shift-board.js`.

### M1 — Rule Engine & BFS Verifier
- Implement `WRAP`, `PHASE`, and `SLIDE` (with `WRAP+SLIDE` cycle cap) in pure TypeScript.
- Build automated BFS solver + "no-rule-bypass" validator in Vitest / Node CLI.

### M2 — Daily Mode, Generator & Share Card
- Build curated + seeded daily puzzle pipeline (verified solvable & non-bypassable).
- Implement Wordle-style spoiler-free emoji share button + `localStorage` streak & archive calendar.

### M3 — Animations, Sound & Cross-Device Polish
- Smooth `100ms` chip/hero slide tweens, edge-wrap ghost flash, ice floor sheen, and Web Audio rule-toggle synth chime.
- Test swipe sensitivity + tap-relative fallback on 360px touch screens and keyboard-only play.

## Definition of Done (MVP)
- 100% of daily/archive boards pass BFS solvability and anti-bypass assertions.
- Zero infinite-loop states when `WRAP` + `SLIDE` stack on open rows/columns.
- Shareable emoji summary copies cleanly on mobile Safari/Chrome and desktop browsers.
