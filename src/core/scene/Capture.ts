/**
 * Capture: a frozen top-down resolution of a square region (GDD §3.2 / §7.2).
 *
 * What it stores:
 *   - `size`: the side length of the captured square. The square spans
 *     [-size/2, +size/2] on both axes in LOCAL coordinates.
 *   - `features`: the solid material that the resolver reported within the
 *     square at the moment of capture, in LOCAL coordinates.
 *
 * What it does NOT store:
 *   - A baked bitmap. Captures preserve geometry, so a 45°-rotated capture
 *     produces a true 45° ramp — not aliased pixels.
 *   - A live reference back to the source layers. The capture is FROZEN. This
 *     is what makes Stage-2 recursion well-defined: photographing a composite
 *     reads the resolver's current answer once and bottles it, with no cycles.
 */

import type { SolidFeature } from "./surface.js";
import type { Vec2, Polygon } from "../geometry/types.js";
import { localToWorld } from "../geometry/transform.js";
import { clipPolygonToAARect } from "../geometry/clip.js";
import type { Scene } from "./Scene.js";
import { topDownOrder } from "./resolver.js";

export interface Capture {
  size: number;
  features: SolidFeature[];
}

/**
 * Build a Capture by FREEZING the resolver's current answer over an
 * axis-aligned square centered at `center` with side `size`.
 *
 * Algorithm:
 *   1. Walk the scene TOP-DOWN (same order as the resolver).
 *   2. For each feature in each layer (and finally the base), transform its
 *      polygon into world coordinates, then clip against the capture square.
 *   3. Translate the clipped polygon into capture-local coords (subtract the
 *      capture center). The capture is taken axis-aligned with the world; any
 *      rotation will be applied later by the PlacedPhoto's transform.
 *   4. Append to the capture's feature list.
 *
 * Because features are appended top-down, the resolver — which iterates a
 * capture's feature list in order — will return the topmost contributor first
 * for points where multiple layers overlapped. This makes the capture's
 * stored answer match what the resolver was returning *at capture time*.
 *
 * The whole clip+transform path is general: it never inspects rotation
 * angles, so a 45° or 17° rotated layer captures the same way. This is the
 * recursion seam (GDD §7.2): when Stage 2 permits capturing over already-placed
 * photos, NO new machinery is required — the existing call already reads the
 * resolver and freezes whatever it sees.
 *
 * Known limitation (Stage 1, acceptable): if two layers' solid features
 * overlap at the same world point, both clipped polygons land in the new
 * capture. The resolver's first-hit-wins ordering still returns the correct
 * answer (topmost first); the redundancy is just wasted work. A future
 * polygon-subtraction pass could prune it.
 */
export function createCapture(scene: Scene, center: Vec2, size: number): Capture {
  const half = size / 2;
  const square = { x: center.x - half, y: center.y - half, w: size, h: size };
  const features: SolidFeature[] = [];

  const order = topDownOrder(scene);
  for (let k = 0; k < order.length; k++) {
    const layer = scene.layers[order[k]];
    for (const f of layer.capture.features) {
      if (f.immutable) continue; // immutable features are NOT picked up by a capture
      const worldPoly: Polygon = f.polygon.map((p) => localToWorld(layer.transform, p));
      const clipped = clipPolygonToAARect(worldPoly, square);
      if (clipped) {
        features.push({
          polygon: translateToLocal(clipped, center),
          kind: f.kind,
        });
      }
    }
  }

  for (const f of scene.base.features) {
    if (f.immutable) continue;
    const clipped = clipPolygonToAARect(f.polygon, square);
    if (clipped) {
      features.push({
        polygon: translateToLocal(clipped, center),
        kind: f.kind,
      });
    }
  }

  return { size, features };
}

function translateToLocal(poly: Polygon, center: Vec2): Polygon {
  const out: Polygon = new Array(poly.length);
  for (let i = 0; i < poly.length; i++) {
    out[i] = { x: poly[i].x - center.x, y: poly[i].y - center.y };
  }
  return out;
}
