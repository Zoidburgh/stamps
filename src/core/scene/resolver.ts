/**
 * The top-down surface resolver — the single source of truth (GDD §3.1, §7.3,
 * ARCHITECTURE.md "Single source of scene truth").
 *
 * Both rendering and physics-collision call this. There is NEVER a parallel
 * notion of "what is solid." If anything you write starts to feel like a
 * second representation of solidity, stop: route it through the resolver
 * instead.
 *
 * The algorithm is intentionally tiny:
 *
 *   1. Walk the layer stack from highest `.order` to lowest.
 *   2. For each layer, inverse-transform the world-space query point into the
 *      layer's capture-local frame.
 *   3. If the local point is outside the capture square [-size/2, +size/2]^2,
 *      this layer doesn't cover this point. Continue downward.
 *   4. If the local point is inside the square AND inside one of the
 *      capture's features, this layer WINS. Return it.
 *   5. If the local point is inside the square but in no feature, the layer
 *      is *empty* here. Per GDD §3.1, "the topmost layer whose CONTENT covers
 *      a point wins" — an empty pixel of a higher layer does NOT occlude a
 *      lower layer's solid pixel. Continue downward.
 *   6. If no layer claimed the point, fall through to the base board (world
 *      coords, no transform).
 *
 * The result carries a reference back to the feature that claimed the point,
 * so downstream callers can:
 *   - render: pick a color from `feature.kind` (and later refine per-edge);
 *   - capture: ask "what would the resolver say for every sample in this
 *     square right now?" — the answer is what the new capture freezes;
 *   - physics: pull the polygon out and compute collision normals in world
 *     space (general for any rotation — no special cases).
 *
 * Note on performance: this implementation sorts layer indices by order on
 * every query. That is fine for the prototype's scale, and any optimization
 * (sorted cache invalidated on placement, spatial index) belongs BEHIND this
 * function's interface so callers don't know. Do not add a second
 * representation of solidity.
 */

import type { Vec2 } from "../geometry/types.js";
import { worldToLocal } from "../geometry/transform.js";
import { polygonContainsPoint } from "./surface.js";
import type { SolidFeature } from "./surface.js";
import type { PlacedPhoto } from "./PlacedPhoto.js";
import type { Scene } from "./Scene.js";

/**
 * Identifies *what* claimed a resolved point. The renderer reads `kind` for
 * coloring; physics reads `feature.polygon` plus (for layers) the transform
 * to compute world-space edge geometry.
 */
export type ResolvedSource =
  | {
      kind: "base";
      feature: SolidFeature;
    }
  | {
      kind: "layer";
      /** Stable index into `scene.layers` (insertion order, not z-order). */
      layerIndex: number;
      layer: PlacedPhoto;
      feature: SolidFeature;
      /** Query point expressed in the layer's local capture frame. */
      localPoint: Vec2;
    };

export interface ResolveResult {
  solid: boolean;
  source?: ResolvedSource;
}

const EMPTY: ResolveResult = { solid: false };

/**
 * Returns layer indices sorted by .order DESCENDING (top of stack first).
 *
 * Exposed for hot-loop callers (the renderer samples ~500k points per scene
 * change) so they don't re-sort per call. Any caller passing this to
 * `resolveAtAlong` MUST treat it as invalidated whenever a layer is added,
 * removed, or has its `.order` changed. For single-shot queries use
 * `resolveAt` — it computes the order itself.
 *
 * The cache lives behind the resolver's interface (ARCHITECTURE.md: callers
 * don't know). There is still only ONE notion of "what is solid."
 */
export function topDownOrder(scene: Scene): number[] {
  const indices: number[] = [];
  for (let i = 0; i < scene.layers.length; i++) indices.push(i);
  indices.sort((a, b) => scene.layers[b].order - scene.layers[a].order);
  return indices;
}

/**
 * Resolve at a single point, given a pre-sorted top-down order. The hot-loop
 * variant of `resolveAt`. Behaves identically — `resolveAt` is implemented in
 * terms of this.
 */
export function resolveAtAlong(
  scene: Scene,
  sortedTopDown: readonly number[],
  p: Vec2,
): ResolveResult {
  for (let k = 0; k < sortedTopDown.length; k++) {
    const i = sortedTopDown[k];
    const layer = scene.layers[i];
    const local = worldToLocal(layer.transform, p);
    const half = layer.capture.size / 2;
    if (local.x < -half || local.x > half || local.y < -half || local.y > half) {
      // Capture square does not cover this point. Try next layer down.
      continue;
    }
    // Inside the square. Check features.
    for (const feature of layer.capture.features) {
      if (polygonContainsPoint(feature.polygon, local)) {
        return {
          solid: true,
          source: { kind: "layer", layerIndex: i, layer, feature, localPoint: local },
        };
      }
    }
    // Inside the square but no feature here — empty content. Do NOT occlude
    // lower layers. Continue downward in the stack.
  }

  // No placed layer claimed the point. Fall through to the base board.
  for (const feature of scene.base.features) {
    if (polygonContainsPoint(feature.polygon, p)) {
      return { solid: true, source: { kind: "base", feature } };
    }
  }
  return EMPTY;
}

/** One-shot query. Computes the top-down order internally. */
export function resolveAt(scene: Scene, p: Vec2): ResolveResult {
  return resolveAtAlong(scene, topDownOrder(scene), p);
}
