# Game Design Document — Capture Puzzle Prototype (working title: "Frame")

## 0. Read this first (intent of this document)

This is a **prototype GDD**, not a shipping spec. The prototype exists to answer **one question**:

> When a player captures regions of a 2D board, overlaps and rotates them, and a deterministic ball runs through the result, can the player **predict the ball's behaviour well enough to plan low-pic solutions — and does that prediction improve with practice (a visible learning curve)?**

Everything in this document serves answering that question cheaply. Do not add polish, art, menus, audio, or scoring tuning beyond what is specified. Clarity beats beauty everywhere.

**CRITICAL ARCHITECTURE MANDATE:** Stage 1 ships with **90° rotation only** and **no recursive capture**. But the codebase MUST be architected so that **45° rotation** and **recursive capture (photographing your own placed composites)** can be enabled by changing configuration / flipping a flag — NOT by rewriting core systems. These two features are the actual target game. If the architecture cannot scale to them cleanly, the architecture is wrong. See §7 (Scaling Mandate) — treat it as a hard requirement, not a "later."

---

## 1. Concept

A 2D side-view puzzle game. The player has a fixed number of "photos" per level. Each photo captures a **fixed-size square region** of the board, which can then be **placed elsewhere, rotated**, stamping its captured contents into the world. Later-placed photos **occlude** (paint over) earlier content where they overlap. A **deterministic ball** then runs through the constructed geometry; the goal is to get the ball into a **hole**. Skill = choosing/framing/placing photos cleverly AND developing a learned feel for the ball's physics. Fewer photos = better (scoring deferred; just count for now).

The prototype's distinctive bet (the thing that isn't Viewfinder): **the world is self-referential** — you can capture composites you yourself built and reuse them. (Recursion: Stage 2.)

---

## 2. Tech stack

- **TypeScript + HTML5 Canvas 2D.** No game framework, no physics engine.
- **No physics library** (Matter.js/Box2D/etc.) — they are not reliably deterministic. Physics is **hand-written** (see §5). Determinism is sacred and a custom integrator is the only way to guarantee it.
- Single-page, runs in any browser, mobile-tappable later. No build complexity beyond a TS compile step.
- **No browser storage** in the prototype (no localStorage/sessionStorage). All state in memory.
- Target: open in browser, also usable on a phone screen later.

---

## 3. Core data model (designed for scaling)

The single most important design decision for scalability: **a "photo" stores a reference to a captured region + a transform, applied to a layered, ordered scene — NOT a baked bitmap.**

### 3.1 The board is a stack of layers
- `Scene` = ordered list of `PlacedPhoto` layers, bottom-to-top, plus the immutable base board.
- Rendering and physics-collision both resolve the scene by **querying top-down at any point: "what solid surface exists here?"** The topmost layer whose content covers a point wins (this IS the occlusion rule). 
- This single "query the stack top-down" resolver is the backbone. Get it right and occlusion, 45°, and recursion all fall out of it.

### 3.2 A Photo capture
```
Capture {
  sourceRegion: { x, y, size }   // fixed size; 'size' is a per-level constant
  // NOT a baked image — a reference resolved against the scene AT CAPTURE TIME
  snapshot: ResolvedSurface       // what was solid in that region when captured
}
```
- For Stage 1, capture resolves the current scene within the square and stores the solid/empty (and surface-type) result.
- **Why snapshot, not live reference:** capturing the *current resolved state* is what makes recursion well-defined later — you photograph the composite as it currently reads. Do NOT make captures live-link to their source; that creates cycles. Capture = freeze the current top-down resolution of that region.

### 3.3 A PlacedPhoto (a layer)
```
PlacedPhoto {
  capture: Capture
  transform: {
    position: {x, y}        // snapped to grid node
    rotation: Rotation      // SEE 3.4 — this is the scaling seam
  }
  order: int                // z-order; higher = occludes lower
}
```

### 3.4 Rotation — THE scaling seam (most important part of this doc)
Rotation MUST be an abstraction, never a hardcoded 0/90/180/270 branch.

```
type Rotation = number   // degrees, but CONSTRAINED by a single config value:
ROTATION_INCREMENT_DEG   // Stage 1: 90.  Target: 45.  Free mode (debug): 1 or continuous.
```
- All rotation logic (input handling, snapping, surface-normal computation, collision) MUST read from `ROTATION_INCREMENT_DEG` and work for ANY increment that divides 360.
- **Forbidden:** `if (rotation === 90) ...` style special-casing. Rotation handling must be general. The only thing that changes between Stage 1 and the 45° target is `ROTATION_INCREMENT_DEG = 90 → 45`.
- Surfaces produced by a rotated capture must compute their **slope angle** from the transform generally, so that a 45°-rotated edge yields a 45° ramp automatically once the increment allows it. Build the general case; restrict it with the config for Stage 1.

### 3.5 Grid & tiling note (diagonals)
- The grid snaps **capture centers / placement positions**, not edges.
- Orthogonal (90°) pieces tile seamlessly. **Diagonal (45°) pieces are RAMPS that connect at points, not area-filling tiles** — expect and allow triangular air gaps beneath a 45° ramp. This is intended geometry, not a bug. The surface resolver must handle a diagonal edge cutting across a cell (a point is solid if below/on the diagonal surface per that layer). Design the resolver now to answer "is point P solid in this layer?" for an arbitrarily-rotated capture, even though Stage 1 only ever asks it at 90°.

---

## 4. Stage 1 scope (what to actually build first)

Build the **90°, no-recursion control version**, on the scalable architecture above.

Features IN for Stage 1:
- Fixed-size square capture (size = per-level constant).
- Place captured photo at a grid-snapped position.
- Rotate placed photo, **constrained to `ROTATION_INCREMENT_DEG` (=90 for Stage 1)**.
- Occlusion stacking via the top-down resolver (later photo wins).
- One deterministic ball, gravity, rolls, falls, comes to rest. Hole = win.
- A **"run" button** that drops/launches the ball; a **reset**; a **photo counter** (used / available).
- Two stress test boards (see §6).

Features OUT for Stage 1 (but architecture must not preclude them — see §7):
- 45° rotation (built generally, config-locked to 90).
- Recursive capture of composites.
- Scoring/par, leaderboards, level editor, art, audio, player-character traversal (the ball is the subject; a walking avatar is unnecessary for the legibility test and adds platformer-feel tuning noise — omit it).

---

## 5. Physics — "learnable, not realistic"

Design goal: physics that is **fun and expressive but predictable with practice.** The skill is partly developing a *feel* for the ball. Rules:

1. **Determinism is absolute.** Fixed timestep (e.g. accumulate real time, step a constant dt, e.g. 1/120s). Same initial state + same scene → bit-identical path every run, every machine. No `Math.random()` anywhere in simulation. No frame-rate-dependent behaviour.
2. **Momentum carries, but bleeds at a fixed learnable rate.** Ball rolling off a ramp onto flat keeps horizontal speed, then loses it to a constant friction/decel so it travels a *consistent, learnable distance* (e.g. "one 45° ramp → ~2 units of flat travel"). The player should be able to internalize these distances.
3. **Low sensitivity (anti-chaos).** Small differences in placement must NOT cause large swings in outcome. Gentle response curves. No bouncy restitution amplification. Prefer inelastic-ish collisions. Discrete rotation increments already remove angle-error sensitivity — lean on that.
4. **Simple collision against the resolved scene.** Ball is a circle (or even an AABB/point for v1 if simpler). Collide against the top-down-resolved solid surfaces. Slopes (from rotated captures) deflect velocity along the surface. Keep it as simple as possible while consistent.
5. Tunable constants centralized in one config object (gravity, friction, restitution≈0, dt, ball radius) so the "feel" can be tuned fast during testing.

Momentum-on-ramp behaviour (decided): **carry momentum and launch, but losably/consistently** — expressive enough to shoot across gaps, predictable because the launch distance is always the same for the same ramp config.

---

## 6. Test boards (build these specific two — they target the weak points)

The boards are not "fun levels"; they are **instruments** to stress the two things most likely to break.

**Board A — "Chained ramps" (momentum legibility).**
- Two 45°-capable ramp setups in sequence (at 90° in Stage 1, this degrades to step-downs — that's fine; the board becomes truly diagnostic once 45° is on).
- Tests: can the player predict momentum accumulation across two ramps? This is where even discrete-angle physics may lose predictability.

**Board B — "Diagonal occludes orthogonal" (seam legibility).**
- A configuration where one (45°, when enabled) piece partially overlaps/occludes one orthogonal piece, and the ball must traverse the seam.
- Tests: can the player predict (a) what surface exists after a diagonal occludes part of an orthogonal piece, and (b) where the ball goes off it? This is the single configuration where the grid-mess worry and the ball-predictability worry collide.

Each board: a clear start for the ball, a hole, and just enough captureable content to require 2–3 photos.

---

## 7. SCALING MANDATE (hard requirement, not future work)

The prototype is the control; the target game is 45° + recursion. The architecture MUST satisfy:

1. **Rotation generality.** Flipping `ROTATION_INCREMENT_DEG` from 90 to 45 (or to a free/continuous debug mode) must produce correct rotation, snapping, ramps, and collision with **zero changes to core systems** — only config. No `=== 90` special cases anywhere. Prove this by building the rotation/collision math for the general case and merely *constraining input* to 90 for Stage 1. (Recommended: include a debug toggle that sets the increment to 45 so it can be smoke-tested even during Stage 1.)

2. **Recursion readiness.** Because a Capture stores a *frozen top-down resolution of a region* (not a raw bitmap, not a live link), capturing a region that already contains placed photos must Just Work: it resolves the current stack in that square and freezes it as a new capture. The capture system must therefore operate on the **resolved scene output**, not on the base board only. Build capture to read the resolver, so that Stage 2 recursion = "allow the capture frame to be positioned over already-placed photos" (a permission change), not new machinery.

3. **The top-down surface resolver is the single source of truth** for BOTH rendering and physics collision. Do not maintain two separate notions of "what's solid." One resolver, queried by both. This is what keeps occlusion, 45°, and recursion consistent as they scale.

If any Stage 1 shortcut would violate 1–3, do NOT take it; build the general version.

---

## 8. Visual rules (readability instrument, NOT aesthetics)

This prototype intentionally ignores visual polish. Flat fills only. The visuals exist to make the legibility test fair:
- Climbable/rampable surfaces one distinct color; too-steep/wall surfaces another. (Even if Stage 1 has no slopes, wire the color rule now.)
- Captured/placed photo layers outlined clearly; show z-order subtly (e.g. faint layer index) so overlaps are legible.
- Ball clearly visible; render its path/trail after a run so the player can compare prediction to reality (this trail is essential to measuring the learning curve).
- Photo counter (used / available) always visible.
- Optional: a faint "predicted vs actual" affordance — let the user mark a guess of where the ball lands before running, to make the learning curve observable. (Nice-to-have, not required.)

---

## 9. Success criteria (define before building, so excitement can't move the goalposts)

- **General legibility:** an unfamiliar player predicts the ball's resting region within ~one unit, ~4 of 5 attempts, after a few placements.
- **Learning curve (the real test):** a player is well off on ball #1 and roughly right by ball #10 *in a single session*. Still guessing at #10 = physics too chaotic (fail). Perfect at #3 = possibly too trivial to be interesting.
- **45° gate (when enabled):** at the diagonal-occludes-orthogonal seam (Board B), a tester can correctly predict the resulting surface and the ball's path off it. "Only after squinting" = fail; constrain or drop diagonals.
- If Stage 1 (90°) is NOT legible, stop — diagonals/recursion can't save it.

---

## 10. Build order for Claude Code

1. Scene model + **top-down surface resolver** (the backbone; build/ test this first).
2. Rendering of resolved scene (flat colors, layer outlines, counter).
3. Capture + place + **general rotation** (input-constrained to 90).
4. Deterministic fixed-timestep ball + collision against resolver + trail rendering.
5. Board A and Board B; run/reset/counter UI.
6. Debug toggle: set `ROTATION_INCREMENT_DEG = 45` and smoke-test that ramps/collision behave (verifies Scaling Mandate §7.1) — even though 45° is not the Stage 1 deliverable.
7. (Stage 2, separate pass) enable recursive capture + ship 45°.
