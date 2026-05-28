/**
 * A PlacedPhoto is one layer in the scene stack: a Capture plus the transform
 * that positions and orients it in the world, plus a z-order.
 *
 * Higher `order` paints on top and (when its content is solid at a point)
 * occludes lower layers. Layers with empty content at a point do NOT occlude
 * — the topmost layer whose CONTENT covers the point wins (GDD §3.1).
 */

import type { Transform } from "../geometry/types.js";
import type { Capture } from "./Capture.js";

export interface PlacedPhoto {
  capture: Capture;
  transform: Transform;
  order: number;
}
