/**
 * "Every connected group of the target color is a 2×2 block."
 *
 * Multiple 2×2 blocks are allowed — they just can't be 4-adjacent (which
 * would merge them into one component). Each component is checked
 * independently: must be exactly 4 cells with a 2×2 bbox.
 */

import type { ConstraintChecker } from "../types.js";
import { boundingBox, componentsOfTarget } from "../cellGrid.js";

interface Cell {
  cx: number;
  cy: number;
}

function isValid2x2(cells: Cell[]): boolean {
  if (cells.length !== 4) return false;
  const bb = boundingBox(cells)!;
  return bb.maxY - bb.minY + 1 === 2 && bb.maxX - bb.minX + 1 === 2;
}

function reasonNot2x2(cells: Cell[]): string {
  if (cells.length !== 4) return `${cells.length}-cell group is not 2×2`;
  return `4-cell group is not in 2×2 shape`;
}

export const checkSquare2x2: ConstraintChecker = (grid, def) => {
  const t = def.target;
  const groups = componentsOfTarget(grid, t);

  if (groups.length === 0) {
    return {
      satisfied: false,
      diagnosis: `${t} 2x2: have 0 ${t} cells, need at least one 2×2`,
    };
  }

  for (const group of groups) {
    if (!isValid2x2(group)) {
      return {
        satisfied: false,
        diagnosis: `${t} 2x2: ${reasonNot2x2(group)}`,
        offending: group,
      };
    }
  }

  const n = groups.length;
  return {
    satisfied: true,
    diagnosis: `${t} 2x2 ✓ (${n} block${n === 1 ? "" : "s"})`,
  };
};
