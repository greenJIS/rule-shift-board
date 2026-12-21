# Rule-Shift Board

Zero-text 5×5 daily and campaign deduction puzzle where pushing glowing rule chips (`WRAP`, `PHASE`, `SLIDE`, `SPLIT`) onto sockets rewrites board physics live.

## Features

- **Four Rule Mechanics & Multi-Rule Collisions:**
  - `WRAP` (`⇄`): Board edges loop to the opposite side.
  - `PHASE` (`◇`): Violet gate barriers turn passable.
  - `SLIDE` (`»`): Movement glides continuously until blocked (with `5`-step `WRAP + SLIDE` cycle guard).
  - `SPLIT` (`❖`): Spawns a mirrored Ghost Twin (`◇`) moving in sync to solve divided boards.
- **Modes:**
  - **Live Lesson:** 4 interactive on-board tutorials.
  - **Campaign:** 24 BFS-verified levels across 4 chapters with Par star ratings.
  - **Daily Board & Archive:** UTC-seeded daily puzzle (`#001` from `2026-12-20`) with streak tracking and spoiler-free Wordle-style emoji Share Card.
  - **Endless Lab:** Procedural Web Worker generator with `1-Rule`, `2-Rule`, and `3-Rule` difficulty tiers.
- **Cross-Device UX:** Cyber Arcade aesthetic (`Oxanium` + `Share Tech Mono` bundled locally), Dark (`Neon Grid`) / Light (`Ice Vector`) / Auto themes, boot splash, translucent frosted transition skeleton, Web Audio synth, full swipe/tap/keyboard parity, and `prefers-reduced-motion` support.

## Controls

- **Touch / Pointer:** Swipe anywhere on the board (or tap relative to Hero in `Swipe + Tap` mode).
- **Keyboard:** `WASD` / `Arrow` keys to move, `Z` / `Backspace` to Undo, `R` to Reset, `M` to Mute, `Enter` / `C` to Share on win.

## Development

```sh
npm install
npm run dev      # Vite dev server
npm test         # Vitest suite
npm run build    # TypeScript check + Vite production bundle
```
