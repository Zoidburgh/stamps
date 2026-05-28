/**
 * Surface primitives.
 *
 * A SolidFeature is a single convex polygon of "material" in some coordinate
 * frame:
 *   - base-board features are in WORLD coordinates;
 *   - capture features are in the capture's LOCAL coordinates (origin at
 *     capture center, axes aligned with the source board at capture time).
 *
 * The `kind` field is a coarse classification that the renderer can use for
 * the GDD §8 color rule (rampable vs wall). Physics will further refine this
 * per-edge at collision time by inspecting the polygon's world-space edge
 * normals, but every feature exposes a base classification so step-2 rendering
 * has something to read.
 */

import type { Vec2, Polygon } from "../geometry/types.js";

export type SurfaceKind =
  /** Walkable / rampable solid. */
  | "ground"
  /** Steep / vertical solid. */
  | "wall"
  /** Generic obstacle / decorative solid. */
  | "obstacle"
  /** Connectable material — the medium the connectivity puzzle routes through. */
  | "channel"
  /** Default fill (connectivity-game mechanic). Opaque, gets captured + repainted. */
  | "filler"
  /** Constraint-puzzle colors. */
  | "red"
  | "blue"
  | "white";

export interface SolidFeature {
  polygon: Polygon;
  kind: SurfaceKind;
  /**
   * If true: this feature is NOT capturable (createCapture skips it) and any
   * placement that would paint solid over its cells should be REJECTED by the
   * pre-commit validator (TODO when blockers ship). Default false.
   *
   * Reserved for Stage 1 "blocker" features (mountains, walls the player must
   * route around). The flag is on the type now so Capture.ts can be honest
   * without a follow-up refactor.
   */
  immutable?: boolean;
}

/**
 * Point-in-convex-polygon test.
 *
 * Works for any consistent winding (CW or CCW): a point is inside iff the
 * cross product of every edge-vector with (point - edge.a) has the same sign
 * (or is zero — points exactly on an edge are considered inside).
 *
 * Convex polygons only. We never construct non-convex features.
 *
 * Degenerate-polygon guard (critical): a polygon whose vertices are all
 * collinear has zero area and contains NO interior points. Without this
 * guard, every cross product is zero and the function would return true for
 * every query — making a single degenerate feature paint the entire capture
 * square. These polygons appear naturally from Sutherland–Hodgman when the
 * input touches a clip edge (e.g. user captures exactly along a feature
 * boundary on a grid line). We detect them by tracking whether ANY non-zero
 * cross was observed; if not, the polygon has no area and contains nothing.
 */
export function polygonContainsPoint(poly: Polygon, p: Vec2): boolean {
  if (poly.length < 3) return false;
  let sign = 0;
  let hadNonZero = false;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    if (cross === 0) continue;
    hadNonZero = true;
    const s = cross > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return hadNonZero;
}

/** Build an axis-aligned rectangle polygon by corner+size. */
export function rect(x: number, y: number, w: number, h: number): Polygon {
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
}
