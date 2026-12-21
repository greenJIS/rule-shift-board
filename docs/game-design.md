# Rule-Shift Board — Game Design Document

## Vision
A **text-free 5×5 daily deduction puzzle** where pushing glowing rule chips onto sockets rewrites board physics live—built for 2-minute sessions and Wordle-style sharing.

## Closest Comps & Differentiation
- **Closest Comps:** *Baba Is You*, *Patrick's Parabox*, *Wordle*
- **Why Players Switch:** *Baba Is You* has massive levels, heavy text sentences, and steep onboarding. **Rule-Shift Board** strips the magic into **zero-text visual sockets on a 5×5 daily board** with **"Rule Collisions + Daily Share."**

## Signature Hook — "Rule Collisions + Daily Share"
1. **Zero-Text Live Rule Chips:** Push glowing chips (`WRAP`, `PHASE`, `SLIDE`, `SPLIT`) into purple **Rule Sockets** to toggle physics instantly:
   - `WRAP`: Board edges wrap seamlessly (walk off right → emerge left).
   - `PHASE`: Dashed violet barriers become passable.
   - `SLIDE`: Movement glides continuously like ice until hitting a wall/block.
   - `SPLIT` *(optional tier 2)*: Hero & ghost twin mirror/move simultaneously.
2. **2-Rule Collisions:** Boards contain **2+ sockets** so rules **stack simultaneously** for wild emergent combos:
   - `WRAP` + `SLIDE` = infinite wrap-around ice rink until colliding with an obstacle!
   - `PHASE` + `WRAP` = wrap directly behind locked gate corridors.
3. **Wordle-Style Daily Share:** Beating the daily board copies a spoiler-free emoji summary showing move count vs par and rule icons triggered (`🟦 WRAP`, `🟪 PHASE`, `🟨 SLIDE`, `🟩 EXIT`).

## Core Loop
1. Inspect the 5×5 board, sockets, and available rule chips.
2. Swipe / arrow-step to maneuver hero and push chips into or out of sockets.
3. Watch border glow, ice streaks, and gate transparency flip immediately when a rule activates.
4. Reach `EXIT` within Par Moves; share daily emoji grid or browse Archive puzzles.

## Non-Goals (MVP)
- No text grammar sentences (`BABA IS YOU`) or multi-word parsing.
- No boards larger than `5×5` (preserves instant readability and mobile target size).
- No unverified procedural boards—every daily puzzle must pass an automated BFS solver proving the target rule combo is strictly required.
