/**
 * Commands — explicit, discriminated actions the input layer issues to core.
 *
 * Per ARCHITECTURE.md: "Commands, not direct mutation: ... a solution IS a
 * list of commands. Cheap to adopt now, very expensive to retrofit. Adopt
 * now." We adopt the shape now even though Stage 1 doesn't yet record or
 * replay them.
 *
 * `applyCommand` is the ONLY way the shell layers (input, app) modify game
 * state. No DOM event handler should reach inside `state.scene` directly.
 */

import { addLayer } from "../scene/Scene.js";
import { createCapture } from "../scene/Capture.js";
import type { Vec2 } from "../geometry/types.js";
import { snapCaptureCenter, clampCaptureCenter } from "../geometry/grid.js";
import { snapRotation } from "../geometry/transform.js";
import { CAPTURE_SIZE, ROTATION_INCREMENT_DEG } from "../config.js";
import type { GameState } from "./state.js";

/** All player actions modeled as data. */
export type Command =
  /** Take a capture from the resolver at the snapped position. */
  | { type: "capture"; center: Vec2 }
  /** Place the currently-held capture at the snapped position. */
  | { type: "place"; position: Vec2 }
  /** Rotate the held capture's preview by N increments (positive = CW). */
  | { type: "rotateHeld"; increments: number }
  /** Drop the held capture without placing (does NOT refund budget — capture is consumed at take). */
  | { type: "discardHeld" }
  /** Pop the most recent placement, refund its budget, decrement nextOrder. */
  | { type: "undo" }
  /** Clear all placed layers; reset budget and held state. */
  | { type: "reset" };

/**
 * Apply a command to game state. Mutates in place. Returns a flag indicating
 * whether the scene's solid content changed (so the renderer can invalidate
 * its offscreen cache without redoing the work on every cursor move).
 */
export interface CommandResult {
  ok: boolean;
  /** True if `scene.base.features` or `scene.layers` changed. */
  sceneDirty: boolean;
  /** Optional human-readable reason if the command was rejected. */
  reason?: string;
}

export function applyCommand(state: GameState, cmd: Command): CommandResult {
  switch (cmd.type) {
    case "capture":
      return doCapture(state, cmd.center);
    case "place":
      return doPlace(state, cmd.position);
    case "rotateHeld":
      return doRotateHeld(state, cmd.increments);
    case "discardHeld":
      return doDiscardHeld(state);
    case "undo":
      return doUndo(state);
    case "reset":
      return doReset(state);
  }
}

function doCapture(state: GameState, center: Vec2): CommandResult {
  if (state.held) {
    return { ok: false, sceneDirty: false, reason: "already holding a capture" };
  }
  if (state.budget.used >= state.budget.available) {
    return { ok: false, sceneDirty: false, reason: "out of photos" };
  }
  // The CAPTURE side of the photo cycle. Parity-aware snap so a 3×3 capture
  // lands on three whole cells (and a 4×4 lands on four). Clamp so the box
  // stays fully inside the arena.
  const snapped = clampCaptureCenter(
    snapCaptureCenter(center, CAPTURE_SIZE),
    CAPTURE_SIZE,
    state.scene.base.width,
    state.scene.base.height,
  );
  const cap = createCapture(state.scene, snapped, CAPTURE_SIZE);
  state.held = { capture: cap, rotation: 0 };
  return { ok: true, sceneDirty: false };
}

function doPlace(state: GameState, position: Vec2): CommandResult {
  if (!state.held) {
    return { ok: false, sceneDirty: false, reason: "no capture held" };
  }
  const size = state.held.capture.size;
  const snapped = clampCaptureCenter(
    snapCaptureCenter(position, size),
    size,
    state.scene.base.width,
    state.scene.base.height,
  );
  // Rotation is already constrained by rotateHeld; re-snap defensively in
  // case it was set from any other path. The snap reads ROTATION_INCREMENT_DEG
  // — no special-casing of 90°.
  const rotation = snapRotation(state.held.rotation, ROTATION_INCREMENT_DEG);
  addLayer(state.scene, {
    capture: state.held.capture,
    transform: { position: snapped, rotation },
    order: state.nextOrder,
  });
  state.nextOrder++;
  state.budget.used++;
  state.held = null;
  return { ok: true, sceneDirty: true };
}

function doRotateHeld(state: GameState, increments: number): CommandResult {
  if (!state.held) {
    return { ok: false, sceneDirty: false, reason: "no capture held" };
  }
  // Input boundary is the ONLY place rotation is constrained to multiples of
  // ROTATION_INCREMENT_DEG. Math elsewhere treats rotation as a free angle.
  const delta = increments * ROTATION_INCREMENT_DEG;
  state.held.rotation = snapRotation(state.held.rotation + delta, ROTATION_INCREMENT_DEG);
  return { ok: true, sceneDirty: false };
}

function doDiscardHeld(state: GameState): CommandResult {
  if (!state.held) {
    return { ok: false, sceneDirty: false, reason: "no capture held" };
  }
  state.held = null;
  return { ok: true, sceneDirty: false };
}

/**
 * Undo the most recent PLACEMENT. Pops the last layer, refunds one photo,
 * and rolls nextOrder back. Does NOT touch the held capture (use Esc for
 * that). No-op if no placements exist.
 *
 * Caveat (acceptable for v0): if the user placed photo A, then captured the
 * scene (which read A as part of the resolver answer), then undo removes A —
 * the held capture STILL contains the frozen-with-A geometry. That's fine
 * mechanically (captures are frozen snapshots), just worth knowing.
 */
function doUndo(state: GameState): CommandResult {
  if (state.scene.layers.length === 0) {
    return { ok: false, sceneDirty: false, reason: "nothing to undo" };
  }
  state.scene.layers.pop();
  state.budget.used = Math.max(0, state.budget.used - 1);
  state.nextOrder = Math.max(1, state.nextOrder - 1);
  return { ok: true, sceneDirty: true };
}

function doReset(state: GameState): CommandResult {
  state.scene.layers.length = 0;
  state.budget.used = 0;
  state.held = null;
  state.nextOrder = 1;
  return { ok: true, sceneDirty: true };
}
