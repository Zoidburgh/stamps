/**
 * Connectivity oracle tests.
 *
 * Win-rule under test (USER-CONFIRMED v0): all markers of a given channel
 * must lie in a single connected component. Pairwise connections don't
 * count; the network must be one.
 */

import process from "node:process";
import { makeScene } from "../scene/Scene.js";
import { rect } from "../scene/surface.js";
import { addLayer } from "../scene/Scene.js";
import { checkConnectivity } from "../connectivity/bfs.js";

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

// 1. No markers → no channels → allSolved is FALSE (nothing to solve, vacuous case).
//    We treat "no markers" as "not solved" so an empty board doesn't auto-trigger win.
{
  const s = makeScene({ width: 10, height: 10, features: [] });
  const r = checkConnectivity(s);
  ok(!r.allSolved, "no markers → not solved");
  ok(r.byChannel.size === 0, "no markers → empty byChannel");
}

// 2. Two markers, both on channel cells, in the SAME connected component.
{
  const s = makeScene({
    width: 10,
    height: 10,
    features: [{ polygon: rect(2, 5, 6, 1), kind: "channel" }], // horizontal channel from (2,5) to (8,6)
    markers: [
      { position: { x: 2.5, y: 5.5 }, channel: "blue", label: "A" },
      { position: { x: 7.5, y: 5.5 }, channel: "blue", label: "B" },
    ],
  });
  const r = checkConnectivity(s);
  const blue = r.byChannel.get("blue")!;
  ok(blue !== undefined, "blue status present");
  ok(blue.solved, `connected pair: solved (touched=${blue.componentsTouched}, grounded=${blue.groundedMarkers})`);
  ok(r.allSolved, "connected pair: allSolved");
}

// 3. Two markers, both on channel cells, in DIFFERENT components (gap between).
{
  const s = makeScene({
    width: 10,
    height: 10,
    features: [
      { polygon: rect(1, 5, 2, 1), kind: "channel" }, // segment A
      { polygon: rect(6, 5, 2, 1), kind: "channel" }, // segment B (gap from 3..6)
    ],
    markers: [
      { position: { x: 1.5, y: 5.5 }, channel: "blue", label: "A" },
      { position: { x: 7.5, y: 5.5 }, channel: "blue", label: "B" },
    ],
  });
  const r = checkConnectivity(s);
  const blue = r.byChannel.get("blue")!;
  ok(!blue.solved, "disconnected pair: not solved");
  ok(blue.componentsTouched === 2, `disconnected pair: 2 components (got ${blue.componentsTouched})`);
}

// 4. Three markers (Steiner): all three must be in ONE component.
{
  const s = makeScene({
    width: 12,
    height: 12,
    features: [
      // T-shape: horizontal bar + vertical stem
      { polygon: rect(2, 5, 8, 1), kind: "channel" },
      { polygon: rect(5, 5, 1, 6), kind: "channel" },
    ],
    markers: [
      { position: { x: 2.5, y: 5.5 }, channel: "blue", label: "A" },
      { position: { x: 9.5, y: 5.5 }, channel: "blue", label: "B" },
      { position: { x: 5.5, y: 10.5 }, channel: "blue", label: "C" },
    ],
  });
  const r = checkConnectivity(s);
  const blue = r.byChannel.get("blue")!;
  ok(blue.solved, `3-marker steiner T: solved (touched=${blue.componentsTouched})`);
}

// 5. Three markers, two connected, third stranded — NOT solved.
{
  const s = makeScene({
    width: 12,
    height: 12,
    features: [
      { polygon: rect(2, 5, 6, 1), kind: "channel" }, // connects A and B
      { polygon: rect(5, 9, 1, 2), kind: "channel" }, // isolated stub under C
    ],
    markers: [
      { position: { x: 2.5, y: 5.5 }, channel: "blue", label: "A" },
      { position: { x: 7.5, y: 5.5 }, channel: "blue", label: "B" },
      { position: { x: 5.5, y: 9.5 }, channel: "blue", label: "C" },
    ],
  });
  const r = checkConnectivity(s);
  const blue = r.byChannel.get("blue")!;
  ok(!blue.solved, "2-of-3 connected: not solved");
  ok(blue.componentsTouched === 2, `2-of-3: 2 components touched (got ${blue.componentsTouched})`);
}

// 6. Marker on an empty cell (not channel material) — orphaned. NOT solved.
{
  const s = makeScene({
    width: 10,
    height: 10,
    features: [{ polygon: rect(2, 5, 6, 1), kind: "channel" }],
    markers: [
      { position: { x: 2.5, y: 5.5 }, channel: "blue", label: "A" }, // on channel
      { position: { x: 5.5, y: 2.5 }, channel: "blue", label: "B" }, // floating in air
    ],
  });
  const r = checkConnectivity(s);
  const blue = r.byChannel.get("blue")!;
  ok(!blue.solved, "orphan marker: not solved");
  ok(blue.groundedMarkers === 1, `orphan marker: 1 grounded (got ${blue.groundedMarkers})`);
}

// 7. Connection happens THROUGH a placed photo. The whole point of the game.
//    Two channel stubs that don't touch the markers directly; a placed photo
//    bridges them and the channels meet.
{
  const s = makeScene({
    width: 12,
    height: 12,
    features: [
      { polygon: rect(1, 5, 2, 1), kind: "channel" }, // stub on left
      { polygon: rect(7, 5, 2, 1), kind: "channel" }, // stub on right
    ],
    markers: [
      { position: { x: 1.5, y: 5.5 }, channel: "blue", label: "A" },
      { position: { x: 8.5, y: 5.5 }, channel: "blue", label: "B" },
    ],
  });
  // Initially: not solved (gap from x=3..7).
  ok(!checkConnectivity(s).allSolved, "before bridge: not solved");

  // Place a photo that paints a channel strip from x=3..7 at y=5.
  // Photo's capture: a 4x4 with a horizontal channel strip spanning local (-2..2, -0.5..0.5).
  addLayer(s, {
    capture: {
      size: 4,
      features: [{ polygon: rect(-2, -0.5, 4, 1), kind: "channel" }],
    },
    transform: { position: { x: 5, y: 5.5 }, rotation: 0 },
    order: 1,
  });

  const r = checkConnectivity(s);
  const blue = r.byChannel.get("blue")!;
  ok(blue.solved, `after bridge: solved (touched=${blue.componentsTouched}, grounded=${blue.groundedMarkers})`);
  ok(r.allSolved, "after bridge: allSolved");
}

// ─────────────────────────────────────────────────────────────────────────
console.log(`\n=== Connectivity tests ===`);
console.log(`PASS: ${pass}`);
console.log(`FAIL: ${fail}`);
for (const f of failures) console.log("  -", f);
if (fail > 0) process.exit(1);
