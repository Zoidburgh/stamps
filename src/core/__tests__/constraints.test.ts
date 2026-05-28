/**
 * Constraint checker tests. Positive and negative cases for each of the
 * three v0 checkers: shape:L, isolated, shape:2x2.
 */

import process from "node:process";
import type { CellGrid } from "../constraints/types.js";
import { checkLShape } from "../constraints/checkers/lShape.js";
import { checkIsolated } from "../constraints/checkers/isolated.js";
import { checkSquare2x2 } from "../constraints/checkers/square2x2.js";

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

/** Build a CellGrid from a string mosaic. `.` = empty, others = SurfaceKind first letter or `?` mapping. */
function grid(rows: string[]): CellGrid {
  const H = rows.length;
  const W = Math.max(...rows.map((r) => r.length));
  const cells: (CellGrid["cells"][number][number])[][] = [];
  for (let cy = 0; cy < H; cy++) {
    const row: (CellGrid["cells"][number][number])[] = new Array(W).fill(null);
    for (let cx = 0; cx < rows[cy].length; cx++) {
      const ch = rows[cy][cx];
      if (ch === "R") row[cx] = "red";
      else if (ch === "B") row[cx] = "blue";
      else if (ch === "W") row[cx] = "white";
      // anything else (incl '.') stays null
    }
    cells.push(row);
  }
  return { width: W, height: H, cells };
}

// ─── shape:L ────────────────────────────────────────────────────────────────

// 1. Valid 3-cell L.
{
  const g = grid([
    "R..",
    "RR.",
    "...",
  ]);
  const r = checkLShape(g, { type: "shape:L", target: "red" });
  ok(r.satisfied, `valid 3-cell L: ${r.diagnosis}`);
}

// 2. Larger L (3 vert + 2 horiz = 5 cells, R+C-1 = 3+3-1=5).
{
  const g = grid([
    "R..",
    "R..",
    "RRR",
  ]);
  const r = checkLShape(g, { type: "shape:L", target: "red" });
  ok(r.satisfied, `valid 5-cell L (3x3 bbox): ${r.diagnosis}`);
}

// 3. Straight line (no bend) — should fail.
{
  const g = grid([
    "RRR",
    "...",
  ]);
  const r = checkLShape(g, { type: "shape:L", target: "red" });
  ok(!r.satisfied, "3-cell straight line: not an L");
}

// 4. T-shape: 4 cells with a branch — should fail.
{
  const g = grid([
    "RRR",
    ".R.",
  ]);
  const r = checkLShape(g, { type: "shape:L", target: "red" });
  ok(!r.satisfied, "T-shape: not an L");
}

// 5. Too few cells.
{
  const g = grid([
    "RR.",
    "...",
  ]);
  const r = checkLShape(g, { type: "shape:L", target: "red" });
  ok(!r.satisfied, "2 cells: too few for L");
}

// 6. Valid L + a single stray cell (separate component) — stray cell isn't an L.
{
  const g = grid([
    "RR.",
    "R..",
    "..R",
  ]);
  const r = checkLShape(g, { type: "shape:L", target: "red" });
  ok(!r.satisfied, "L + stray single cell: stray group fails L check");
}

// 6b. Two separate valid L's that don't touch — should PASS.
{
  const g = grid([
    "R..RR",
    "RR..R",
    ".....",
  ]);
  const r = checkLShape(g, { type: "shape:L", target: "red" });
  ok(r.satisfied, `two separate L's: ${r.diagnosis}`);
}

// 6c. Two separate valid 2x2 blocks that don't touch — should PASS.
{
  const g = grid([
    "WW..WW",
    "WW..WW",
    "......",
  ]);
  const r = checkSquare2x2(g, { type: "shape:2x2", target: "white" });
  ok(r.satisfied, `two separate 2x2s: ${r.diagnosis}`);
}

// 7. L rotated to another corner — 4 cells (1 + 3).
{
  const g = grid([
    "..R",
    "RRR",
  ]);
  const r = checkLShape(g, { type: "shape:L", target: "red" });
  ok(r.satisfied, `rotated L (elbow top-right): ${r.diagnosis}`);
}

// ─── isolated ───────────────────────────────────────────────────────────────

// 8. All isolated.
{
  const g = grid([
    "B.B",
    "...",
    ".B.",
  ]);
  const r = checkIsolated(g, { type: "isolated", target: "blue" });
  ok(r.satisfied, `3 isolated blues: ${r.diagnosis}`);
}

// 9. Two adjacent blues — fail.
{
  const g = grid([
    "BB.",
    "...",
  ]);
  const r = checkIsolated(g, { type: "isolated", target: "blue" });
  ok(!r.satisfied, "adjacent blues: not isolated");
}

// 10. Diagonal adjacency is OK (we use 4-neighbor).
{
  const g = grid([
    "B..",
    ".B.",
  ]);
  const r = checkIsolated(g, { type: "isolated", target: "blue" });
  ok(r.satisfied, `diagonal adjacency OK: ${r.diagnosis}`);
}

// 11. No blues at all — fails minCount default.
{
  const g = grid(["...", "..."]);
  const r = checkIsolated(g, { type: "isolated", target: "blue" });
  ok(!r.satisfied, "no blues: fails minCount=1");
}

// ─── shape:2x2 ──────────────────────────────────────────────────────────────

// 12. Valid 2x2.
{
  const g = grid([
    "WW.",
    "WW.",
    "...",
  ]);
  const r = checkSquare2x2(g, { type: "shape:2x2", target: "white" });
  ok(r.satisfied, `valid 2x2: ${r.diagnosis}`);
}

// 13. Three cells — fail.
{
  const g = grid([
    "WW.",
    "W..",
  ]);
  const r = checkSquare2x2(g, { type: "shape:2x2", target: "white" });
  ok(!r.satisfied, "3 cells: not 2x2");
}

// 14. Five cells — fail (too many).
{
  const g = grid([
    "WW.",
    "WW.",
    "W..",
  ]);
  const r = checkSquare2x2(g, { type: "shape:2x2", target: "white" });
  ok(!r.satisfied, "5 cells: too many for 2x2");
}

// 15. 4 cells but in an L bbox 2x3 — fail.
{
  const g = grid([
    "WW.",
    "W..",
    "W..",
  ]);
  const r = checkSquare2x2(g, { type: "shape:2x2", target: "white" });
  ok(!r.satisfied, "4 cells but bbox not 2x2");
}

// 16. 4 cells in 2x2 bbox but at corners (would need diagonals) — actually 4 corners of a 2x2 IS a 2x2 fill, this is the satisfied case.
//     The "fail" case would be e.g. 4 cells whose bbox is 3x3 with 5 missing in middle.
{
  const g = grid([
    "W.W",
    "...",
    "W.W",
  ]);
  const r = checkSquare2x2(g, { type: "shape:2x2", target: "white" });
  ok(!r.satisfied, "4 corner cells of a 3x3: bbox is 3x3, not 2x2");
}

console.log(`\n=== Constraint tests ===`);
console.log(`PASS: ${pass}`);
console.log(`FAIL: ${fail}`);
for (const f of failures) console.log("  -", f);
if (fail > 0) process.exit(1);
