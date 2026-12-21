# Rule-Shift Board — Cross-Device Input Parity & UX

## Parity Principle
4-way discrete movement (swipe / tap-relative / WASD / Arrows) is native to every phone, tablet, and keyboard on earth.

## Input Contract

| Action | Touch / Pointer | Keyboard |
| --- | --- | --- |
| Move / Push 1 step (or slide if `SLIDE` active) | 4-way swipe anywhere on board OR tap relative to hero | `WASD` / `Arrow` keys |
| Undo last move | Tap **Undo** button | `Z` / `Backspace` |
| Reset puzzle | Tap **Reset** button | `R` |
| Copy Daily Share result | Tap **Share Result** button on win banner | `Enter` / `C` |

## Mobile & Responsive UX Rules
- **Board Sizing:** `5×5` grid renders `~66×66px` cells on a `360px` phone (`touch-action: none` on canvas so swipes never scroll page).
- **Instant Visual Feedback for Active Rules:**
  - `WRAP` ON → glowing dashed cyan outer frame + subtle edge-wrap chevrons.
  - `PHASE` ON → violet gate walls animate translucent with dotted outlines.
  - `SLIDE` ON → diagonal ice sheen across walkable floor tiles.
  - Live top HUD badges highlight active rules (`WRAP: ON`, `PHASE: ON`, `SLIDE: ON`) so state is never ambiguous.
- **Zero-Text Onboarding:** First puzzle teaches `WRAP` in 5 moves naturally; no tutorial popup walls.

## Accessibility
- Color + distinct geometric shapes + short rule labels (`WRAP`, `PHASE`, `SLIDE`) directly on blocks.
- Screen-reader-friendly live move counter and win summary card.

## Shared QA Gate
- Must pass all checks in [parity-checklist.md](../../cross-device-game-analysis/parity-checklist.md).
