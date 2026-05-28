# ARCHITECTURE.md — "Frame" prototype → full-game-ready structure

## Guiding principle: protect the core, treat the shell as disposable

This is a prototype, but it should be organized so that the **domain core survives** even if the rendering/UI shell is later thrown away (e.g. rebuilt in Godot or as a polished web app). The line is explicit:

- **KEEP-FOREVER (core domain):** scene model, top-down resolver, capture system, rotation/transform math, deterministic physics. Pure logic. No Canvas, no DOM, no `window`, no timers. Portable to any engine. **Invest in clarity here.**
- **DISPOSABLE (shell):** Canvas rendering, input handling, HTML/DOM UI, the loop driver. Fine to keep scrappy. Do NOT gold-plate this — it exists to answer the prototype question and may be replaced wholesale.

If you're unsure whether to invest effort in a file: is it in `core/`? Invest. Is it in `render/`, `input/`, `ui/`, `app/`? Keep it lean.

## The one rule that makes the core portable

**`core/` must never import from `render/`, `input/`, `ui/`, or touch `window`/`document`/Canvas/`requestAnimationFrame`.**
Dependencies point one direction only: shell → core. Never core → shell. This single rule is what lets you lift `core/` into Godot/another runtime later. The physics steps on a `dt` passed in; it does not know what a frame is. The resolver answers queries; it does not know what a pixel is.

## Folder layout

```
src/
  core/                      # KEEP-FOREVER. Pure, deterministic, engine-agnostic.
    scene/
      Scene.ts               # ordered layers + base board
      PlacedPhoto.ts         # capture + transform + z-order
      Capture.ts             # frozen top-down resolution of a region
      resolver.ts            # THE top-down surface resolver (single source of truth)
      surface.ts             # surface types, slope/normal from a transform
    geometry/
      transform.ts           # rotation as general abstraction (ROTATION_INCREMENT_DEG)
      grid.ts                # grid snapping of positions (not edges)
      types.ts               # Vec2, Rect, Rotation, etc.
    physics/
      ball.ts                # ball state
      step.ts                # ONE deterministic fixed-timestep integrator + collision vs resolver
      config.ts              # gravity, friction, restitution≈0, dt, ball radius (all tunable)
    level/
      Level.ts               # board def + photo budget + hole + ball start
      boards.ts              # Board A (chained ramps), Board B (diagonal seam)
    config.ts                # ROTATION_INCREMENT_DEG, capture unit size, debug flags
    index.ts                 # public API of the core (the only thing the shell imports)

  render/                    # DISPOSABLE. Canvas drawing of resolved scene + trail.
    canvasRenderer.ts
    palette.ts               # readability colors (rampable vs wall vs layer outline)
  input/                     # DISPOSABLE. Pointer/keyboard → core commands.
    inputController.ts
  ui/                        # DISPOSABLE. Counter, run/reset buttons, guess-marker.
    hud.ts
  app/                       # DISPOSABLE. Wires it together; owns the rAF loop + dt accumulator.
    main.ts

index.html
```

## How the core stays clean as it scales to the full game

Each scaling feature was designed to be a **localized change**, not a cross-cutting rewrite — because the boundaries above isolate it:

| Feature (later) | What changes | What does NOT change |
|---|---|---|
| 45° rotation | `core/config.ts`: `ROTATION_INCREMENT_DEG = 45` | resolver, physics, render — all read it generally |
| Recursive capture | a permission in capture: allow frame over placed layers | Capture already reads resolver output, so no new machinery |
| Scoring / par | new `core/scoring/` module reading photo count + level par | resolver, physics untouched |
| Level editor | new disposable `editor/` shell on top of existing `Level` model | core untouched; editor just builds `Level` data |
| Daily challenge / sharing | serialize `Level` + solution; needs persistence layer | core stays pure; persistence lives in shell |
| Port to Godot | reimplement shell; port `core/` logic 1:1 | core's purity is what makes this feasible |

The pattern: **new features are new modules or config values, not edits threaded through existing systems.** If a feature requires editing the resolver or physics, stop and check whether the boundary is being violated.

## State & determinism discipline (matters for the full game too)

- **Single source of scene truth:** the resolver. Rendering and physics both query it. No duplicated "what's solid" state. (Optimization later: cache the resolution, invalidate on placement — but cache lives behind the resolver's interface, callers don't know.)
- **Deterministic loop separation:** `app/` owns real time and a `dt` accumulator; it calls `core/physics/step.ts` with a *constant* `dt`. Physics never sees wall-clock time or frame rate. This is non-negotiable for fair scoring/leaderboards in the full game — keep it from day one.
- **Commands, not direct mutation:** input produces explicit actions (`Capture(region)`, `Place(capture, transform)`, `RunBall()`, `Reset()`) applied to core. This makes undo, replay, recording solutions, and (later) leaderboards/sharing trivial because a solution IS a list of commands. Cheap to adopt now, very expensive to retrofit. Adopt now.

## What NOT to do now (avoid premature full-game build-out)

Do not, in the prototype:
- build the scoring system, editor, persistence, or networking (table above shows they slot in later cleanly — that's the proof you don't need them yet);
- add an ECS, state-management library, or build tooling beyond a plain TS compile;
- polish the shell.

The architecture's job right now is only this: **keep `core/` pure and command-driven so it ports, and keep the shell cheap so it's throwaway.** That's the whole plan. Resist anything more.
