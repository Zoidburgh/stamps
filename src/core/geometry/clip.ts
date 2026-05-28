/**
 * Polygon clipping (Sutherland–Hodgman).
 *
 * Used by `createCapture` to clip features from layers (whose polygons live in
 * arbitrary rotated frames once placed) against an axis-aligned capture
 * square. This file is intentionally general — there is no special-case for
 * 90°-rotated polygons; the same routine handles a 45° or 17° polygon
 * identically, which is what the Scaling Mandate (GDD §7.1) requires.
 *
 * Restriction: works correctly when the CLIP region is convex (an AA rect is
 * convex) and the subject polygon is convex. We only ever construct convex
 * features, so this is safe.
 */

import type { Vec2, Polygon, Rect } from "./types.js";

/** Absolute area threshold below which a clipped polygon is treated as degenerate. */
const DEGENERATE_AREA_EPS = 1e-9;

/**
 * Clip a convex polygon against an axis-aligned rectangle.
 *
 * Returns the clipped polygon, or `null` if the result is empty OR
 * DEGENERATE (a slim/zero-area sliver). Sutherland–Hodgman naturally produces
 * such slivers when the input polygon touches a clip edge exactly (e.g. the
 * grid-aligned case where a captured feature shares an edge with the
 * capture square). Letting these into a Capture's feature list would cause
 * point-in-polygon tests to misbehave further downstream.
 */
export function clipPolygonToAARect(poly: Polygon, rect: Rect): Polygon | null {
  const xMin = rect.x;
  const xMax = rect.x + rect.w;
  const yMin = rect.y;
  const yMax = rect.y + rect.h;

  let result: Polygon = poly;
  // Clip against each of the rect's four half-planes in turn.
  result = clipAgainstEdge(result, (p) => p.x >= xMin, (a, b) => lerpAtX(a, b, xMin));
  if (result.length < 3) return null;
  result = clipAgainstEdge(result, (p) => p.x <= xMax, (a, b) => lerpAtX(a, b, xMax));
  if (result.length < 3) return null;
  result = clipAgainstEdge(result, (p) => p.y >= yMin, (a, b) => lerpAtY(a, b, yMin));
  if (result.length < 3) return null;
  result = clipAgainstEdge(result, (p) => p.y <= yMax, (a, b) => lerpAtY(a, b, yMax));
  if (result.length < 3) return null;
  if (signedDoubleArea(result) <= DEGENERATE_AREA_EPS) return null;
  return result;
}

function signedDoubleArea(poly: Polygon): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    s += p.x * q.y - q.x * p.y;
  }
  return Math.abs(s);
}

function clipAgainstEdge(
  poly: Polygon,
  isInside: (p: Vec2) => boolean,
  intersect: (a: Vec2, b: Vec2) => Vec2,
): Polygon {
  const out: Polygon = [];
  if (poly.length === 0) return out;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const aIn = isInside(a);
    const bIn = isInside(b);
    if (aIn && bIn) {
      out.push(b);
    } else if (aIn && !bIn) {
      out.push(intersect(a, b));
    } else if (!aIn && bIn) {
      out.push(intersect(a, b));
      out.push(b);
    }
    // both outside: emit nothing
  }
  return out;
}

function lerpAtX(a: Vec2, b: Vec2, x: number): Vec2 {
  const dx = b.x - a.x;
  if (dx === 0) return { x, y: a.y };
  const t = (x - a.x) / dx;
  return { x, y: a.y + t * (b.y - a.y) };
}

function lerpAtY(a: Vec2, b: Vec2, y: number): Vec2 {
  const dy = b.y - a.y;
  if (dy === 0) return { x: a.x, y };
  const t = (y - a.y) / dy;
  return { x: a.x + t * (b.x - a.x), y };
}
