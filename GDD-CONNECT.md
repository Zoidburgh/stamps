# GDD — "Connect" pivot (working title)

> **STATUS: DRAFT. EXPERIMENTAL. NOTHING HERE IS FINAL.**
>
> This document is the *current best guess* for a pivot away from the
> ball-physics direction in `GDD.md`. The mechanic core (capture, rotate,
> stamp, top-down resolver, occlusion-by-content) survives unchanged. Only
> the **goal layer** changes: instead of routing a ball, the player wires
> up endpoints with a stamped "channel."
>
> Every section is a hypothesis to be tested, not a decision to be defended.
> Numbers, level shapes, win conditions, color counts — all of it is meant
> to move. If anything in here costs more than half a day to reverse, treat
> that as a smell, not a plan. The original `GDD.md` (ball + physics) stays
> on disk as historical context; if this pivot fails its v0 stop condition
> we may go back to it, choose a third direction, or invent a fourth.
>
> Read `ARCHITECTURE.md` first — that one IS load-bearing. This document
> sits on top of that foundation; we do NOT touch `core/` design.

---

## 0. Read this first (intent of this document)

This prototype-pivot exists to answer **one question, narrow on purpose**:

> Is "frame a tile from the existing world, then stamp it to connect a path"
> a verb fun enough to design a puzzle game around — and does a fresh
> player's *visual decomposition* skill grow visibly in a single session?

Everything else in this doc serves answering that question cheaply.

**Stop condition (when to abandon this direction):** if Level 3 of the v0
test boards (§3) does not produce an audible "oh!" on first solve from a
fresh tester, the genre is wrong and we pivot again. If it does, we write
Stage 1.

**Stop condition (when NOT to abandon):** if level 3 is hard but the
tester *keeps trying voluntarily*, we are on the right track even if they
need help — we tune difficulty, not direction.

---

## 1. Concept

A 2D top-down puzzle. Each level is a board scattered with fragments of a
**channel** material — corners, stubs, dead-ends, near-misses. The board
also has two or more **endpoints** of that channel. You have a fixed
budget of **photos**. Each photo captures a 4×4 region of the current
board, can be rotated in 90° increments, and stamped elsewhere. Solid
parts of a stamp paint over what was below; empty parts leave the
underneath visible (this is the existing resolver rule, unchanged).

**Win condition** for v0: every endpoint of the channel lies in the same
connected component of channel-kind cells.

**Skill being tested:** *visual decomposition* — recognizing that the
shape you need to bridge a gap exists somewhere else on the board, then
framing it.

---

## 2. Tech stack — unchanged from `GDD.md`

TypeScript + HTML5 Canvas 2D. No physics engine, no framework. No browser
storage. Determinism is not strictly required here (no simulation runs),
but we keep the discipline anyway because Stage-2 recursion will want it.

---

## 3. Core data model — additive, nothing removed

Everything in `ARCHITECTURE.md`'s folder layout stays. We ADD only:

### 3.1 `SurfaceKind` gains a new value

```
type SurfaceKind = 'ground' | 'wall' | 'obstacle' | 'channel'
```

For v0 there is exactly one channel color. Multi-color is Stage 1.

### 3.2 `SolidFeature` gains an `immutable` flag

```
SolidFeature {
  polygon: Polygon
  kind: SurfaceKind
  immutable?: boolean   // default false
}
```

`immutable === true` means two things at once:
- The feature is NOT capturable (`createCapture` skips it).
- A placement that would paint a solid cell over any immutable solid cell
  is **rejected** by a new pre-commit validator.

This is the lever level designers use to say "the channel HAS to flow
AROUND this rock." Without it, the player can always stamp a channel piece
straight through the rock and win trivially.

### 3.3 `BaseBoard` gains `markers`

```
Marker {
  position: Vec2    // world coordinates, snapped to grid
  channel: string   // for v0 always 'blue'; for Stage 1 multi-color
  label?: string    // optional UI tag ('A', 'B', etc.)
}

BaseBoard {
  width, height
  features: SolidFeature[]
  markers: Marker[]    // NEW
}
```

Markers are NOT features. They're queried by the connectivity oracle. They
are not capturable. They render as labeled circles in a presentation pass.

### 3.4 Connectivity oracle (new module, `core/connectivity/bfs.ts`)

Input: a `Scene` and a target `channel` value.
Output:
```
{
  components: number    // count of connected components of channel cells
  endpointsConnected: boolean   // do all markers of this channel lie in one component?
  pathCells?: Vec2[]    // optional, for highlighting
}
```

Implementation: sample the resolver at integer grid cells. A cell is
"channel-active" if `resolveAt(scene, cellCenter)` returns
`solid && feature.kind === channel`. 4-neighbor BFS over channel-active
cells. Done. (No diagonals — players assume 4-neighbor for grid puzzles.)

### 3.5 Placement validator (new logic in `applyCommand` for `place`)

Before committing a `place`, sample the would-be world cells under the new
photo's footprint. If any cell where the new photo is solid coincides with
a cell where the CURRENT scene resolves to an `immutable` feature, reject
the placement. Surface the rejection as a flash message ("can't stamp over
the mountain") in the HUD.

### 3.6 Undo

Add a `Command` variant: `{ type: 'undo' }`. Apply: pop the most recent
**place** from `scene.layers`, decrement `nextOrder`, decrement
`budget.used`. Other command types (capture / discard / rotate) are not
journaled because they don't change committed scene state. Limit to last
N places — say N=10 — to keep the model simple.

---

## 4. Multi-color rule (Stage 1 lookahead) — not v0 but flag now

When two colors exist, the existing resolver rule (**top layer wins at
overlap**) is the natural and intended behavior. Concretely:

- Stamping a *solid blue channel cell* over an existing *red channel cell*
  ERASES that red cell. Red's connectivity at that point is broken.
- It's the player's job to plan placements that don't destroy paths they
  also need to keep working.
- This rule is **free** — no new code. It is the resolver already.

We may later (after playtest) decide this is too punishing and add a
"cannot destroy other channel" validator. That's a clean retrofit (one new
module). For v0 and the start of Stage 1, do nothing — let the rule emerge
from the resolver.

**Blockers** (`immutable: true` walls) are handled differently — they DO
have a validator (§3.5) because the puzzle genuinely depends on them being
sacred.

---

## 5. v0 — the smallest playable test

Single channel color (call it "blue"). 4×4 capture. 90° rotation only.
Photo budget = 5. Undo on. No other channels. No multi-endpoint.

Three hand-made levels, in order.

### Level 1 — *Stub bridge* (teaches: capture → place)

- Board: floor at the bottom; one horizontal blue channel segment at
  `y=8, x∈[2,8]`; another at `y=8, x∈[12,18]`.
- Markers: A at `(1, 8)`, B at `(19, 8)`, both `channel='blue'`.
- Intended solution: ONE capture of an existing straight blue segment,
  placed unrotated in the gap (~`(10, 8)`).
- Par: 1 photo.

### Level 2 — *Elbow* (teaches: rotation)

- Markers: A at `(2, 2)`, B at `(15, 12)`.
- Base: a short horizontal stub of channel near A; a short vertical stub
  near B. To connect them you need a CORNER.
- Place an "L"-shaped channel fragment elsewhere on the board (purely as
  capturable material). Player must capture it, possibly rotate, and place
  to bridge.
- Par: 1–2 photos.

### Level 3 — *Blocked obvious answer* (teaches: blockers + multi-photo solutions)

- Markers: A at `(2, 8)`, B at `(18, 8)`.
- Base: a near-complete horizontal blue channel from A to B, BUT a
  mountain (`immutable: true`, `kind: 'wall'`) sits dead-center on the
  line at, say, `(10, 8)`, blocking the obvious route.
- The player must route around — capture material from a "decorative"
  cluster elsewhere on the board and stamp two corners to detour up and
  back down.
- Par: 2–3 photos.

**Test condition:** Level 3 is the gate. A fresh tester on first attempt
should produce an audible "oh!" at the moment they realize the detour
requires capturing two specific corner pieces from elsewhere. If they
solve without that moment of insight, the level is too easy or too
algorithmic. If they bounce off it entirely and need a hint, the level is
too hard for level 3 — but the genre may still be valid (move it to
level 5).

---

## 6. Stage 1 — only after v0 passes

In priority order. Each item is independently shippable; reorder freely.

1. **Multi-endpoint single channel.** "Connect all 4 dots into one
   network." This is a Steiner-tree-on-a-grid problem from the player's
   POV. Just changes the win condition; no new core code.
2. **Multi-color channels.** Two or more colors, each with its own
   endpoint set. Use Rule 1 (top wins) by default; revisit if punishing.
3. **Capture-your-own-placement** (the recursion seam, already proven by
   `__tests__/capture.test.ts`). Enables "frame your earlier composite as
   a single super-tile." The late-game depth dimension.
4. **Par scoring + optimal-count display.** "Solved in 4/3 par." Provokes
   replays.
5. **Level loader.** JSON-ish format, easy to hand-edit. Keeps level
   design separate from code.

---

## 7. Hard out of scope (resist scope creep)

- Audio, animation, particle effects, polish.
- Mobile-specific input (keep desktop / mouse / keyboard).
- Save/load, accounts, leaderboards.
- Level select menu — for now the level is hardcoded; swap by editing the
  data structure.
- Procedural level generation — v2+ if the genre survives.
- 45° rotation — `core/config.ts` allows it generally, but Stage 1 doesn't
  design against it.
- SurfaceKinds beyond `channel` and blocker variants.
- Win-state juice beyond a "Solved" banner. (Path-flow animation goes in
  Stage 1.5 if the game proves out.)

---

## 8. Open hypotheses to test (the actual research agenda)

In rough priority. Each is something v0 will give us data on; some need
Stage 1.

1. **H1 — Framing is fun.** Playtesters spontaneously tell you what they
   *captured* and *why*. If they only describe placements, the framing
   verb isn't paying for itself.
2. **H2 — Blockers create meaningful detours, not just frustration.**
   Players accept "route around" as a constraint rather than feeling
   punished. (If level 3 makes testers angry rather than curious, blockers
   are too rigid.)
3. **H3 — Three+ endpoints feel materially different from two.** Stage 1.
   Goes from a path puzzle to a network puzzle.
4. **H4 — Rotation pays for itself.** Players use rotation purposefully,
   not just experimentally. If nobody rotates, kill the verb.
5. **H5 — Capture-your-own is the late-game depth dimension.** Stage 1.
   Produces solutions players want to screenshot.
6. **H6 — Visual decomposition has a learning curve.** Across 5–10 levels
   in a session, players get faster at SEEING the tile they need. This is
   the analog of the original GDD's "learning curve" hypothesis.
7. **H7 — Multi-color destructive overlap (Rule 1) is interesting, not
   frustrating.** If it's frustrating, add the placement-non-destroys
   validator.

---

## 9. Things we are deliberately NOT deciding yet

(Listing these explicitly so they don't slip in as defaults.)

- Theme. Water / canals? Electrical? Trains? Veins? All viable. Decide
  after the mechanic proves out.
- Capture size. Currently 4×4. Whether 3×3, 4×4, or 5×5 is the sweet spot
  is a question for playtests. The config is already flexible.
- Channel width on the base board. 1-cell wide, 2-cell wide, variable?
  Probably 1 for v0 (cheapest), revisit.
- Photo budget per level. Start at 5; tune.
- Whether the player gets shown the "par" upfront, or only at solve.
- Win-state feedback aesthetics.
- Whether to expose the 45° debug toggle in this build (probably yes, same
  as in `GDD.md`, since it's the Scaling Mandate test).

---

## 10. Architecture impact (almost nothing)

This is the punchline. The core stays exactly as it is. New code is purely
additive, in disposable shell or in narrow new core modules:

```
src/
  core/
    connectivity/
      bfs.ts                  # NEW. Sample resolver per cell, BFS.
    scene/
      markers.ts              # NEW. Marker type lives here OR on BaseBoard directly.
      Capture.ts              # +1 line: skip features where immutable === true
      Scene.ts                # +1 field on BaseBoard: markers
    game/
      commands.ts             # add 'undo'; add placement validator for immutable cells
      state.ts                # unchanged
  render/
    markers.ts                # NEW. Draw endpoint dots + labels.
    canvasRenderer.ts         # NEW small section: overlay marker pass
  ui/
    hud.ts                    # show "Solved" / channel completion
```

Everything we built so far survives. The architecture choices we made
deliberately — resolver as SSOT, capture as frozen geometry, rotation
general, commands explicit — are exactly the ones that make this pivot a
one-day add instead of a rebuild. That's the architecture earning its
rent, and worth saying out loud.

---

## 11. Build order

1. Update `core/scene/Scene.ts` to add `markers` on `BaseBoard`.
2. Update `core/scene/surface.ts` so `SurfaceKind` includes `channel`. Add
   `immutable?: boolean` on `SolidFeature`.
3. Update `core/scene/Capture.ts` to skip immutable features.
4. Add placement validator in `core/game/commands.ts` (`place`).
5. Add `undo` command.
6. Write `core/connectivity/bfs.ts` and a tiny test for it.
7. Render markers (`render/markers.ts`).
8. HUD: "Solved" banner + per-channel connectivity indicator.
9. Replace the sandbox demo in `app/main.ts` with **Level 1** (the simplest one).
10. Add a way to cycle through levels 1 → 2 → 3 (a key, e.g. `N` for next,
    just for testing; this is NOT a level select menu).
11. Build Levels 2 and 3.
12. **Stop. Playtest. Decide.**

Nothing in this list is a Stage 1 feature. Stage 1 starts only after
step 12's playtest passes the §0 stop condition.

---

## 12. Document hygiene

If this pivot proves out and we ship Stage 1, this document should be
re-promoted to `GDD.md` and the original (physics) one moved to
`GDD-PHYSICS-ARCHIVED.md`. Until then, both stay in place so the failed
direction is still legible.

Every section of this document is provisional. Mark any decision that
gets locked in by playtest data with a comment like
`// LOCKED 2026-MM-DD: confirmed by tester X` — anything without such a
comment is still up for grabs.
