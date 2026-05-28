/**
 * `isolated` constraint.
 *
 * No two cells of the target color are 4-adjacent. Also requires at least
 * one cell of the target (else the constraint is vacuously true, which
 * isn't what we want — players need at least one cell to "have isolated
 * pieces").
 *
 * `params.minCount` (optional, default 1).
 */

import type { ConstraintChecker } from "../types.js";
import { cellsOfTarget } from "../cellGrid.js";

/**
 * "All cells of the target color are isolated" — no two cells of the
 * target are 4-adjacent. Requires at least one cell (vacuous-true is not
 * what we want).
 */
export const checkIsolated: ConstraintChecker = (grid, def) => {
  const cells = cellsOfTarget(grid, def.target);
  const t = def.target;
  const count = cells.length;

  if (count < 1) {
    return {
      satisfied: false,
      diagnosis: `${t} isolated: have 0 ${t} cells, need ≥1`,
    };
  }

  const occupied = new Set(cells.map((c) => `${c.cx},${c.cy}`));
  const touching: { cx: number; cy: number }[] = [];
  for (const c of cells) {
    const neighbors = [
      { cx: c.cx + 1, cy: c.cy },
      { cx: c.cx - 1, cy: c.cy },
      { cx: c.cx, cy: c.cy + 1 },
      { cx: c.cx, cy: c.cy - 1 },
    ];
    for (const n of neighbors) {
      if (occupied.has(`${n.cx},${n.cy}`)) {
        touching.push(c);
        break;
      }
    }
  }

  if (touching.length > 0) {
    return {
      satisfied: false,
      diagnosis: `${t} isolated: ${touching.length} ${t} cell${touching.length === 1 ? "" : "s"} touching another ${t}`,
      offending: touching,
    };
  }
  return { satisfied: true, diagnosis: `${t} isolated ✓` };
};
