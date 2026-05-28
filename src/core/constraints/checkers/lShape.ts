/**
 * "Every connected group of the target color is a valid L."
 *
 * Multiple L's are allowed — they just can't be 4-adjacent (which would
 * merge them into one component). Each component is checked independently.
 *
 * A valid L has:
 *   - ≥3 cells
 *   - bounding box with both dimensions ≥2 (so there's a bend)
 *   - count = R + C - 1 (one row + one column - shared elbow)
 *   - cells matching an L-from-corner orientation exactly
 */

import type { ConstraintChecker } from "../types.js";
import { boundingBox, componentsOfTarget } from "../cellGrid.js";

interface Cell {
  cx: number;
  cy: number;
}

function isValidL(cells: Cell[]): boolean {
  if (cells.length < 3) return false;
  const bb = boundingBox(cells)!;
  const R = bb.maxY - bb.minY + 1;
  const C = bb.maxX - bb.minX + 1;
  if (R < 2 || C < 2) return false;
  if (cells.length !== R + C - 1) return false;
  const cellSet = new Set(cells.map((c) => `${c.cx},${c.cy}`));
  const elbows = [
    { ex: bb.minX, ey: bb.minY },
    { ex: bb.maxX, ey: bb.minY },
    { ex: bb.minX, ey: bb.maxY },
    { ex: bb.maxX, ey: bb.maxY },
  ];
  for (const { ex, ey } of elbows) {
    const lCells = new Set<string>();
    for (let cx = bb.minX; cx <= bb.maxX; cx++) lCells.add(`${cx},${ey}`);
    for (let cy = bb.minY; cy <= bb.maxY; cy++) lCells.add(`${ex},${cy}`);
    if (lCells.size !== cellSet.size) continue;
    let match = true;
    for (const k of lCells) {
      if (!cellSet.has(k)) {
        match = false;
        break;
      }
    }
    if (match) return true;
  }
  return false;
}

function reasonNotL(cells: Cell[]): string {
  if (cells.length < 3) return `${cells.length}-cell group too small`;
  const bb = boundingBox(cells)!;
  const R = bb.maxY - bb.minY + 1;
  const C = bb.maxX - bb.minX + 1;
  if (R < 2 || C < 2) return `${cells.length}-cell group is straight (no bend)`;
  return `${cells.length}-cell group is not an L shape`;
}

export const checkLShape: ConstraintChecker = (grid, def) => {
  const t = def.target;
  const groups = componentsOfTarget(grid, t);

  if (groups.length === 0) {
    return {
      satisfied: false,
      diagnosis: `${t} L: have 0 ${t} cells, need at least one L`,
    };
  }

  for (const group of groups) {
    if (!isValidL(group)) {
      return {
        satisfied: false,
        diagnosis: `${t} L: ${reasonNotL(group)}`,
        offending: group,
      };
    }
  }

  const n = groups.length;
  return {
    satisfied: true,
    diagnosis: `${t} L ✓ (${n} L${n === 1 ? "" : "s"})`,
  };
};
