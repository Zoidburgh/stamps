/**
 * GameState — the data the input/render layers operate on through commands.
 *
 * Holds:
 *   - `scene`: the layer stack + base board (the resolver's input).
 *   - `budget`: how many photos have been used vs available.
 *   - `held`: the capture currently "in hand" (taken but not yet placed), and
 *     the rotation it will be placed with. Null when the player isn't
 *     holding anything.
 *   - `nextOrder`: monotonic z-order counter; each newly placed photo gets
 *     order = nextOrder, then nextOrder increments. Higher = on top.
 *
 * Commands mutate this object in place. Stage 1 doesn't need journaling, but
 * commands are still discriminated values so they could be recorded and
 * replayed later (ARCHITECTURE.md).
 */

import type { Scene } from "../scene/Scene.js";
import { makeScene } from "../scene/Scene.js";
import type { BaseBoard } from "../scene/Scene.js";
import type { Capture } from "../scene/Capture.js";

export interface HeldCapture {
  capture: Capture;
  /** Preview rotation (degrees). Constrained at input boundary; math is general. */
  rotation: number;
}

export interface GameState {
  scene: Scene;
  budget: { used: number; available: number };
  held: HeldCapture | null;
  nextOrder: number;
}

export function makeGameState(base: BaseBoard, budgetAvailable: number): GameState {
  return {
    scene: makeScene(base),
    budget: { used: 0, available: budgetAvailable },
    held: null,
    nextOrder: 1,
  };
}
