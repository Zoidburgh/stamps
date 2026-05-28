/**
 * Resolver smoke harness. Proves the rules from GDD §3.1 + §7.3 are honored:
 *
 *   - The base board is the bottom of the stack: solids on it resolve when no
 *     layer claims the point.
 *   - A higher-order layer's SOLID content occludes everything below.
 *   - A higher-order layer's EMPTY content does NOT occlude. Occlusion is by
 *     CONTENT, not by capture bounds. (This is the subtle bit that makes
 *     overlapping captures composable — and it is the rule most likely to be
 *     accidentally violated.)
 *   - Rotation is handled generally via the transform math, with no special-
 *     casing of 90°. A rotated capture's square+features resolve correctly.
 *
 * Run: `npm test`.
 *
 * This is intentionally a hand-rolled harness, not a test framework. The
 * prototype's tooling budget is one TS compile; jest/vitest are not worth
 * pulling in for a few asserts.
 */

import process from "node:process";
import { makeScene, addLayer, type Scene } from "../scene/Scene.js";
import { resolveAt } from "../scene/resolver.js";
import { rect } from "../scene/surface.js";
import type { Vec2 } from "../geometry/types.js";

let pass = 0;
let fail = 0;
const failures: string[] = [];

function expectSolidLayer(scene: Scene, p: Vec2, layerIndex: number, msg: string): void {
  const r = resolveAt(scene, p);
  if (!r.solid) {
    fail++;
    failures.push(`${msg}: expected SOLID via layer ${layerIndex}, got empty`);
    return;
  }
  if (r.source?.kind !== "layer") {
    fail++;
    failures.push(`${msg}: expected layer ${layerIndex}, got ${r.source?.kind}`);
    return;
  }
  if (r.source.layerIndex !== layerIndex) {
    fail++;
    failures.push(`${msg}: expected layer ${layerIndex}, got layer ${r.source.layerIndex}`);
    return;
  }
  pass++;
}

function expectSolidBase(scene: Scene, p: Vec2, msg: string): void {
  const r = resolveAt(scene, p);
  if (!r.solid) {
    fail++;
    failures.push(`${msg}: expected SOLID via base, got empty`);
    return;
  }
  if (r.source?.kind !== "base") {
    fail++;
    failures.push(`${msg}: expected base, got ${r.source?.kind}`);
    return;
  }
  pass++;
}

function expectEmpty(scene: Scene, p: Vec2, msg: string): void {
  const r = resolveAt(scene, p);
  if (r.solid) {
    fail++;
    failures.push(`${msg}: expected EMPTY, got solid (${r.source?.kind})`);
    return;
  }
  pass++;
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. Empty scene — every point is empty.
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = makeScene({ width: 20, height: 20, features: [] });
  expectEmpty(s, { x: 0, y: 0 }, "empty scene at origin");
  expectEmpty(s, { x: 10, y: 10 }, "empty scene at (10,10)");
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Base-only scene — solids on base resolve when nothing covers them.
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = makeScene({
    width: 20,
    height: 20,
    features: [{ polygon: rect(0, 10, 20, 2), kind: "ground" }],
  });
  expectSolidBase(s, { x: 5, y: 11 }, "base floor at (5,11)");
  expectSolidBase(s, { x: 19, y: 11.5 }, "base floor at far end");
  expectEmpty(s, { x: 5, y: 5 }, "air above floor");
  expectEmpty(s, { x: 5, y: 13 }, "air below floor");
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Layer over base — solid feature of layer occludes the base beneath.
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = makeScene({
    width: 20,
    height: 20,
    features: [{ polygon: rect(0, 10, 20, 2), kind: "ground" }],
  });
  // Layer 0 at world (15, 11), unrotated, size 4. Solid feature fills the entire
  // capture, so it COVERS the base floor under it.
  addLayer(s, {
    capture: {
      size: 4,
      features: [{ polygon: rect(-2, -2, 4, 4), kind: "obstacle" }],
    },
    transform: { position: { x: 15, y: 11 }, rotation: 0 },
    order: 1,
  });
  expectSolidLayer(s, { x: 15, y: 11 }, 0, "layer occludes base at (15,11)");
  expectSolidBase(s, { x: 5, y: 11 }, "base still wins away from layer");
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Layer with empty capture region does NOT occlude lower content.
//    The layer's CAPTURE SQUARE covers the base floor, but the layer has no
//    feature there, so the base should still resolve through it.
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = makeScene({
    width: 20,
    height: 20,
    features: [{ polygon: rect(0, 10, 20, 2), kind: "ground" }],
  });
  // Empty capture (zero features) placed over a section of the base floor.
  addLayer(s, {
    capture: { size: 4, features: [] },
    transform: { position: { x: 5, y: 11 }, rotation: 0 },
    order: 5,
  });
  // Square covers (3..7) × (9..13) in world — well within base floor at (5,11).
  // Base must still resolve because the layer is empty here.
  expectSolidBase(s, { x: 5, y: 11 }, "empty capture does NOT occlude base");
  expectSolidBase(s, { x: 4, y: 11.5 }, "empty capture does NOT occlude base (alt point)");
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Two stacked solids: the HIGHER order wins where they overlap.
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = makeScene({ width: 20, height: 20, features: [] });
  // Layer 0 (order=1), at (5,5), solid fills capture.
  addLayer(s, {
    capture: { size: 4, features: [{ polygon: rect(-2, -2, 4, 4), kind: "obstacle" }] },
    transform: { position: { x: 5, y: 5 }, rotation: 0 },
    order: 1,
  });
  // Layer 1 (order=2), at (5,5), solid fills capture. Higher order — wins where overlapping.
  addLayer(s, {
    capture: { size: 4, features: [{ polygon: rect(-2, -2, 4, 4), kind: "ground" }] },
    transform: { position: { x: 5, y: 5 }, rotation: 0 },
    order: 2,
  });
  expectSolidLayer(s, { x: 5, y: 5 }, 1, "higher-order solid wins over lower-order solid");
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. THE critical rule. A higher-order EMPTY pixel must NOT occlude a
//    lower-order SOLID pixel beneath it. Occlusion is by CONTENT, not bounds.
//
//    Setup: layer A has a solid half (left); layer B is on top with the SAME
//    bounds but is entirely empty (zero features). A's solid half must still
//    resolve correctly — B is transparent everywhere because B has no content.
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = makeScene({ width: 20, height: 20, features: [] });
  // Layer 0 (A): order=1, solid in local x ∈ [-2,0], y ∈ [-2,2] (left half).
  addLayer(s, {
    capture: { size: 4, features: [{ polygon: rect(-2, -2, 2, 4), kind: "obstacle" }] },
    transform: { position: { x: 5, y: 5 }, rotation: 0 },
    order: 1,
  });
  // Layer 1 (B): order=2 (HIGHER), same bounds, but EMPTY everywhere.
  addLayer(s, {
    capture: { size: 4, features: [] },
    transform: { position: { x: 5, y: 5 }, rotation: 0 },
    order: 2,
  });
  // World (4,5): inside A's left-half polygon. B is on top but empty here.
  // Result must be A — not B, not empty. THE rule.
  expectSolidLayer(s, { x: 4, y: 5 }, 0, "B empty → A's solid resolves through (occlusion-by-content)");
  // World (6,5): inside the capture square but outside A's polygon (right half).
  // A is empty here; B is empty here; no base. Empty.
  expectEmpty(s, { x: 6, y: 5 }, "right half: both layers empty → empty");
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. Rotated capture. A layer rotated 90° must resolve via the GENERAL
//    transform math — no special-casing. Capture at (5,5), size 4, rotation
//    +90°, feature = local left half (x ∈ [-2,0], y ∈ [-2,2]).
//
//    Local +x axis maps to world +y axis under +90° rotation, so the polygon
//    occupies world x ∈ [3,7], y ∈ [3,5] (the TOP half of the capture in
//    screen-Y-down world space).
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = makeScene({ width: 20, height: 20, features: [] });
  addLayer(s, {
    capture: { size: 4, features: [{ polygon: rect(-2, -2, 2, 4), kind: "obstacle" }] },
    transform: { position: { x: 5, y: 5 }, rotation: 90 },
    order: 1,
  });
  // (5,4): world y=4 ∈ [3,5], inside polygon. Solid.
  expectSolidLayer(s, { x: 5, y: 4 }, 0, "rotated 90°: solid at (5,4)");
  // (6, 3.5): inside polygon.
  expectSolidLayer(s, { x: 6, y: 3.5 }, 0, "rotated 90°: solid at (6,3.5)");
  // (5,6): inside capture square (y ∈ [3,7]) but outside polygon (y > 5). Empty.
  expectEmpty(s, { x: 5, y: 6 }, "rotated 90°: empty (inside square, outside feature)");
  // (1,1): outside capture square entirely. Empty.
  expectEmpty(s, { x: 1, y: 1 }, "rotated 90°: outside square");
}

// ─────────────────────────────────────────────────────────────────────────────
// 8. Bonus: scaling-mandate smoke. Rotation 45° must use the same math path —
//    if anything special-cases 90, this test will misbehave. We only verify
//    that a non-axis-aligned rotation still resolves SOMETHING sensibly: a
//    point at the rotated capture's center is inside its centered feature.
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = makeScene({ width: 20, height: 20, features: [] });
  addLayer(s, {
    capture: { size: 4, features: [{ polygon: rect(-2, -2, 4, 4), kind: "obstacle" }] },
    transform: { position: { x: 10, y: 10 }, rotation: 45 },
    order: 1,
  });
  // Center of capture is always inside a centered full-size feature regardless of rotation.
  expectSolidLayer(s, { x: 10, y: 10 }, 0, "rotated 45°: center is solid");
  // A point far outside the capture's circumscribing circle is empty.
  expectEmpty(s, { x: 20, y: 20 }, "rotated 45°: far outside is empty");
}

// ─────────────────────────────────────────────────────────────────────────────

console.log(`\n=== Resolver tests ===`);
console.log(`PASS: ${pass}`);
console.log(`FAIL: ${fail}`);
for (const f of failures) console.log("  -", f);
if (fail > 0) process.exit(1);
