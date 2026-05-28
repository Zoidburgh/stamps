/**
 * Geometry primitives used throughout core/.
 *
 * Coordinate convention: world is X-right, Y-DOWN (screen-style).
 * Gravity (when physics arrives in step 4) will be +Y. This convention is
 * irrelevant to the resolver itself, which only does point-in-polygon and
 * inverse transforms — both sign-agnostic.
 */

export interface Vec2 {
  x: number;
  y: number;
}

/** Axis-aligned rectangle, corner+size form. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Rotation in degrees.
 *
 * NOT an enum of {0, 90, 180, 270}. Stored as a plain number so the math is
 * general for any angle. Input is constrained to multiples of
 * `ROTATION_INCREMENT_DEG` (config) at the command boundary — not here, and
 * not in any downstream math.
 */
export type Rotation = number;

/** Rigid 2D transform: rotate about local origin, then translate to world. */
export interface Transform {
  position: Vec2;
  rotation: Rotation;
}

/**
 * Convex polygon as a list of vertices. Winding may be CW or CCW; the
 * point-in-polygon test handles either by checking sign consistency.
 */
export type Polygon = Vec2[];
