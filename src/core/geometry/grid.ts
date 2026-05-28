/**
 * Grid snapping. Per GDD §3.5, the grid snaps capture CENTERS / placement
 * positions, not edges. Snapping is a property of the command/input layer
 * (where the user "clicks at integer cells"); the resolver itself doesn't
 * care about the grid — it queries continuous world coordinates.
 */

import { GRID_STEP } from "../config.js";
import type { Vec2 } from "./types.js";

/** Snap a point to the nearest grid node (multiple of `step`). */
export function snapToGrid(p: Vec2, step: number = GRID_STEP): Vec2 {
  return {
    x: Math.round(p.x / step) * step,
    y: Math.round(p.y / step) * step,
  };
}

/**
 * Clamp a capture-center point so the capture's `captureSize × captureSize`
 * footprint stays entirely inside the world bounds [0, w] × [0, h]. Use
 * after snapping when the cursor approaches an edge.
 */
export function clampCaptureCenter(
  p: Vec2,
  captureSize: number,
  worldWidth: number,
  worldHeight: number,
): Vec2 {
  const half = captureSize / 2;
  return {
    x: Math.max(half, Math.min(worldWidth - half, p.x)),
    y: Math.max(half, Math.min(worldHeight - half, p.y)),
  };
}

/**
 * Snap so that a capture of side `captureSize` CENTERED at the returned
 * point covers whole grid cells.
 *
 * Even sizes: snap to grid corners (integer positions). A 4×4 capture at
 * (5,5) covers cells [3..7) × [3..7) — four whole cells per axis.
 *
 * Odd sizes: snap to cell centers (half-integer positions). A 3×3 capture
 * at (5.5, 4.5) covers cells [4..7) × [3..6) — three whole cells per axis.
 *
 * Without this, an odd-size capture snapped to integer corners would always
 * cut half-cells at its boundary, which makes the placement look misaligned.
 */
export function snapCaptureCenter(
  p: Vec2,
  captureSize: number,
  step: number = GRID_STEP,
): Vec2 {
  const offset = captureSize % 2 === 1 ? step / 2 : 0;
  return {
    x: Math.round((p.x - offset) / step) * step + offset,
    y: Math.round((p.y - offset) / step) * step + offset,
  };
}
