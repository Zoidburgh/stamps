/**
 * Capture + clip tests. The recursion-readiness property (GDD §7.2 /
 * ARCHITECTURE.md) is the headline assertion here:
 *
 *   A capture taken over a region of the scene, then re-placed elsewhere,
 *   must resolve identically at every offset to how the source region
 *   resolved at capture time. Equivalent to saying: capture is a faithful
 *   freeze of the resolver's answer.
 *
 * If this holds for Stage 1 (base + axis-aligned layers), Stage 2 recursion
 * is a permission change — not new machinery.
 */

import process from "node:process";
import { makeScene, addLayer, type Scene } from "../scene/Scene.js";
import { resolveAt } from "../scene/resolver.js";
import { createCapture } from "../scene/Capture.js";
import { rect, polygonContainsPoint } from "../scene/surface.js";
import { clipPolygonToAARect } from "../geometry/clip.js";
import type { Vec2 } from "../geometry/types.js";

let pass = 0;
let fail = 0;
const failures: string[] = [];

function ok(cond: boolean, msg: string): void {
  if (cond) pass++;
  else {
    fail++;
    failures.push(msg);
  }
}

function eqApprox(a: number, b: number, eps = 1e-6): boolean {
  return Math.abs(a - b) <= eps;
}

// ─────────────────────────────────────────────────────────────────────────
// clipPolygonToAARect
// ─────────────────────────────────────────────────────────────────────────

// 1. Polygon entirely inside clip rect — passes through unchanged in shape (vertices may reorder
//    via Sutherland-Hodgman but the polygon represents the same region).
{
  const r = clipPolygonToAARect(rect(2, 2, 1, 1), { x: 0, y: 0, w: 10, h: 10 });
  ok(r !== null && r.length === 4, "clip: inside → 4 vertices");
}

// 2. Polygon entirely outside clip rect → null.
{
  const r = clipPolygonToAARect(rect(20, 20, 1, 1), { x: 0, y: 0, w: 10, h: 10 });
  ok(r === null, "clip: fully outside → null");
}

// 3. Polygon straddling one edge — clipped to that edge.
{
  const r = clipPolygonToAARect(rect(-2, 1, 4, 2), { x: 0, y: 0, w: 10, h: 10 });
  // Input rect = (-2..2, 1..3). Clipped to x≥0 → (0..2, 1..3).
  ok(r !== null, "clip: straddle → non-null");
  if (r) {
    let xMin = Infinity,
      xMax = -Infinity;
    for (const v of r) {
      if (v.x < xMin) xMin = v.x;
      if (v.x > xMax) xMax = v.x;
    }
    ok(eqApprox(xMin, 0) && eqApprox(xMax, 2), `clip: x-bounds = [0,2], got [${xMin},${xMax}]`);
  }
}

// 4. Rotated polygon (a diamond) clipped to a rect. Tests that clipping is general
//    over non-axis-aligned polygons — the property we need for capturing rotated layers.
{
  // diamond with corners at (5,2), (8,5), (5,8), (2,5)
  const diamond = [
    { x: 5, y: 2 },
    { x: 8, y: 5 },
    { x: 5, y: 8 },
    { x: 2, y: 5 },
  ];
  // clip to right half (x≥5..10)
  const r = clipPolygonToAARect(diamond, { x: 5, y: 0, w: 5, h: 10 });
  ok(r !== null, "clip: diamond right half → non-null");
  if (r) {
    let xMin = Infinity;
    for (const v of r) if (v.x < xMin) xMin = v.x;
    ok(eqApprox(xMin, 5), `clip: diamond right half xMin=5, got ${xMin}`);
  }
}

// ─────────────────────────────────────────────────────────────────────────
// createCapture
// ─────────────────────────────────────────────────────────────────────────

// 5. Capture over base floor: stores a feature derived from the floor.
{
  const s: Scene = makeScene({
    width: 20,
    height: 15,
    features: [{ polygon: rect(0, 12, 20, 3), kind: "ground" }],
  });
  const cap = createCapture(s, { x: 10, y: 13 }, 4);
  ok(cap.features.length >= 1, "capture floor: at least one feature");
  ok(cap.features.every((f) => f.kind === "ground"), "capture floor: kind preserved");
}

// 6. Empty capture: capture an area with NO solid content → zero features.
{
  const s = makeScene({
    width: 20,
    height: 15,
    features: [{ polygon: rect(0, 12, 20, 3), kind: "ground" }],
  });
  const cap = createCapture(s, { x: 10, y: 3 }, 4); // way above the floor
  ok(cap.features.length === 0, "capture air: zero features");
}

// 7. Recursion-seam — the headline property.
//    Capture a region of the scene, then place it elsewhere. The resolver
//    should answer identically at the new location (with offset) as it did
//    at the source.
{
  const s = makeScene({
    width: 30,
    height: 20,
    features: [
      { polygon: rect(0, 14, 30, 2), kind: "ground" }, // floor
      { polygon: rect(5, 10, 2, 4), kind: "wall" }, // a wall block at (5..7, 10..14)
    ],
  });
  // Capture a square covering the wall block: center (6, 12), size 4 → covers (4..8, 10..14)
  const sourceCenter: Vec2 = { x: 6, y: 12 };
  const captureSize = 4;
  const cap = createCapture(s, sourceCenter, captureSize);

  // Place the captured photo at a new location.
  const placedCenter: Vec2 = { x: 20, y: 12 };
  addLayer(s, {
    capture: cap,
    transform: { position: placedCenter, rotation: 0 },
    order: 1,
  });

  // For a sample grid of local offsets in [-half, +half], compare:
  //   - resolveAt(s, source + offset)         (the original)
  //   - resolveAt(s, placed + offset)         (the re-placed copy)
  // The placed copy reads through the new layer (top of stack), which on every solid
  // hit must return solid; on every empty hit must return... well, the LAYER returns
  // empty here so the resolver falls through to base under the placement area.
  //
  // We compare *solidity and kind* of the topmost answer at source vs the topmost
  // answer at placed. They should agree everywhere within the capture square — by
  // construction, since the placed photo's features ARE the source region's features.
  const half = captureSize / 2;
  const step = 0.4; // sub-grid sampling
  let mismatches = 0;
  let comparisons = 0;
  for (let dy = -half + step / 2; dy < half; dy += step) {
    for (let dx = -half + step / 2; dx < half; dx += step) {
      const rSrc = resolveAt(s, { x: sourceCenter.x + dx, y: sourceCenter.y + dy });
      const rPlc = resolveAt(s, { x: placedCenter.x + dx, y: placedCenter.y + dy });
      comparisons++;
      const srcSolid = rSrc.solid;
      const plcSolid = rPlc.solid;
      if (srcSolid !== plcSolid) {
        mismatches++;
        continue;
      }
      if (srcSolid && plcSolid) {
        const srcKind = rSrc.source!.feature.kind;
        const plcKind = rPlc.source!.feature.kind;
        if (srcKind !== plcKind) mismatches++;
      }
    }
  }
  ok(
    mismatches === 0,
    `recursion seam: source/placed agree on every sample (${mismatches}/${comparisons} mismatches)`,
  );
}

// 8. Capture from a rotated layer round-trips correctly.
//    Place a layer rotated 90°, capture a region containing it, then place that
//    capture unrotated. The resolver should still see the original geometry
//    (relative to the new placement) — proving capture works through rotation.
{
  const s = makeScene({ width: 30, height: 20, features: [] });
  // Layer A: rotated 90°, with a half-fill feature in the local left half.
  // After +90° rotation about (5, 5), the feature occupies world x∈[3,7], y∈[3,5]
  // (the top half of the capture square).
  addLayer(s, {
    capture: {
      size: 4,
      features: [{ polygon: rect(-2, -2, 2, 4), kind: "obstacle" }],
    },
    transform: { position: { x: 5, y: 5 }, rotation: 90 },
    order: 1,
  });

  // Capture centered on (5, 5), size 4. This should pick up the rotated polygon
  // in world frame (top strip of the square), translated to local.
  const cap = createCapture(s, { x: 5, y: 5 }, 4);
  ok(cap.features.length >= 1, "capture rotated: features captured");
  ok(cap.features.every((f) => f.kind === "obstacle"), "capture rotated: kind preserved");

  // Verify a known sample: world (5, 4) of the source should be SOLID.
  ok(resolveAt(s, { x: 5, y: 4 }).solid, "rotated source: (5,4) solid");
  // Capture's feature lives in local coords centered at (5,5). For the
  // top-of-square world point (5, 4), the local equivalent is (0, -1).
  // Place the capture (unrotated) somewhere new; (newCenter + (0, -1)) must be solid.
  addLayer(s, {
    capture: cap,
    transform: { position: { x: 20, y: 10 }, rotation: 0 },
    order: 2,
  });
  ok(
    resolveAt(s, { x: 20, y: 9 }).solid,
    "rotated capture re-placed unrotated: (20, 9) solid (= placedCenter + local (0,-1))",
  );
  // And the bottom of the new square should be empty (the source's bottom half was empty).
  ok(
    !resolveAt(s, { x: 20, y: 11 }).solid,
    "rotated capture re-placed unrotated: (20, 11) empty (= bottom half was empty in source)",
  );
}

// ─────────────────────────────────────────────────────────────────────────
// Degenerate-polygon guards. The bug these protect against: a feature whose
// polygon touches the capture-square edge exactly produces (via Sutherland–
// Hodgman) a polygon of collinear vertices — zero area, but historically
// returned `true` from polygonContainsPoint for every query, which painted
// the whole placement area with one color. Both layers of defense.
// ─────────────────────────────────────────────────────────────────────────

// 9. polygonContainsPoint rejects degenerate (line-only) polygons.
{
  const line = [
    { x: 0, y: 0 },
    { x: 5, y: 0 },
    { x: 5, y: 0 },
    { x: 0, y: 0 },
  ];
  ok(!polygonContainsPoint(line, { x: 2, y: 0 }), "degenerate line polygon: on-line point → not inside");
  ok(!polygonContainsPoint(line, { x: 2, y: 1 }), "degenerate line polygon: off-line point → not inside");
}

// 10. clipPolygonToAARect drops degenerate slivers.
{
  // A 1-unit-wide strip whose right edge sits exactly on the clip-rect's left edge.
  // The classic case: capturing along a grid line that aligns with a feature boundary.
  const strip = rect(3, 0, 1, 10); // x∈[3,4], y∈[0,10]
  const clipped = clipPolygonToAARect(strip, { x: 4, y: 0, w: 4, h: 10 });
  ok(clipped === null, "clip: zero-area sliver along clip edge → null");
}

// 11. Capture along a feature boundary — the user-facing reproducer.
//    User captures with the right edge of the capture square ALIGNED with the
//    left edge of a feature. Pre-fix: the feature's clipped polygon was
//    degenerate and would paint the entire placement square with one color.
{
  const s = makeScene({
    width: 20,
    height: 15,
    features: [
      { polygon: rect(5, 0, 1, 13), kind: "obstacle" }, // vertical pillar at x∈[5,6]
    ],
  });
  // Capture centered at (3, 6.5), size 4 → square x∈[1,5]. The pillar's left
  // edge is exactly at x=5 — touching the clip rect's right edge from outside.
  const cap = createCapture(s, { x: 3, y: 6.5 }, 4);
  // Expected: capture is empty of solid features (the pillar is just outside).
  ok(
    cap.features.length === 0,
    `boundary-touching capture: zero features (got ${cap.features.length})`,
  );

  // Place this empty capture somewhere and verify the placement does NOT
  // paint anywhere.
  addLayer(s, {
    capture: cap,
    transform: { position: { x: 15, y: 5 }, rotation: 0 },
    order: 1,
  });
  // Every point inside the placement's square must resolve as empty (since
  // the base has no features in this area).
  let inside = 0;
  let solid = 0;
  for (let dx = -1.5; dx <= 1.5; dx += 0.5) {
    for (let dy = -1.5; dy <= 1.5; dy += 0.5) {
      inside++;
      const r = resolveAt(s, { x: 15 + dx, y: 5 + dy });
      if (r.solid) solid++;
    }
  }
  ok(
    solid === 0,
    `boundary-touching placement: ${solid}/${inside} sample points solid (expected 0)`,
  );
}

// 12. The good case still works. Capture properly INSIDE a feature returns a
//     non-degenerate polygon and the placement resolves accordingly.
{
  const s = makeScene({
    width: 20,
    height: 15,
    features: [{ polygon: rect(0, 12, 20, 3), kind: "ground" }],
  });
  const cap = createCapture(s, { x: 10, y: 13 }, 4);
  ok(cap.features.length === 1, "interior capture: one feature retained");
}

console.log(`\n=== Capture / clip tests ===`);
console.log(`PASS: ${pass}`);
console.log(`FAIL: ${fail}`);
for (const f of failures) console.log("  -", f);
if (fail > 0) process.exit(1);
