/**
 * Rotation as a general abstraction (GDD §3.4 / §7.1).
 *
 * Every function here computes from sin/cos of the actual angle. There are no
 * branches on 0/90/180/270 anywhere — and there must never be. Stage 1 ships
 * with rotation input snapped to multiples of 90°, but that constraint lives
 * exclusively at the command boundary (the rotate-photo command). Once an
 * angle reaches transform.ts, it is treated as a free real number.
 *
 * Flipping `ROTATION_INCREMENT_DEG` from 90 → 45 (or 1) must produce correct
 * behaviour with no edits in this file. That property is the Scaling Mandate.
 */

import type { Vec2, Transform } from "./types.js";

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Local → world: rotate about local origin by t.rotation, then translate by t.position.
 */
export function localToWorld(t: Transform, local: Vec2): Vec2 {
  const a = degToRad(t.rotation);
  const c = Math.cos(a);
  const s = Math.sin(a);
  return {
    x: local.x * c - local.y * s + t.position.x,
    y: local.x * s + local.y * c + t.position.y,
  };
}

/**
 * World → local: undo the transform. Used by the resolver to ask "where in
 * this layer's capture frame is the world-space query point?"
 */
export function worldToLocal(t: Transform, world: Vec2): Vec2 {
  const a = -degToRad(t.rotation);
  const c = Math.cos(a);
  const s = Math.sin(a);
  const dx = world.x - t.position.x;
  const dy = world.y - t.position.y;
  return {
    x: dx * c - dy * s,
    y: dx * s + dy * c,
  };
}

/**
 * Snap an arbitrary requested rotation to the nearest multiple of
 * `incrementDeg`. Stage 1 callers pass `ROTATION_INCREMENT_DEG` (=90).
 * Result is normalized into [0, 360).
 */
export function snapRotation(deg: number, incrementDeg: number): number {
  if (incrementDeg <= 0) return ((deg % 360) + 360) % 360;
  const k = Math.round(deg / incrementDeg);
  let r = (k * incrementDeg) % 360;
  if (r < 0) r += 360;
  return r;
}
