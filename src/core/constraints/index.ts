/**
 * Constraint subsystem public API.
 *
 * Use `checkAll(scene, defs)` once per scene-dirty. Returns one result per
 * constraint, plus an `allSatisfied` flag. The result list is the order of
 * the input defs — so the HUD can render them stably.
 */

import type { Scene } from "../scene/Scene.js";
import { extractCellGrid } from "./cellGrid.js";
import { CONSTRAINT_REGISTRY } from "./registry.js";
import type { ConstraintDef, ConstraintResult } from "./types.js";

export * from "./types.js";
export { extractCellGrid, cellsOfTarget, boundingBox } from "./cellGrid.js";
export { CONSTRAINT_REGISTRY } from "./registry.js";

export interface ConstraintCheckSummary {
  results: ConstraintResult[];
  allSatisfied: boolean;
}

export function checkAll(
  scene: Scene,
  defs: ConstraintDef[],
): ConstraintCheckSummary {
  const grid = extractCellGrid(scene);
  const results: ConstraintResult[] = [];
  let allSatisfied = defs.length > 0;
  for (const def of defs) {
    const fn = CONSTRAINT_REGISTRY[def.type];
    if (!fn) {
      results.push({
        def,
        satisfied: false,
        diagnosis: `unknown constraint type "${def.type}"`,
      });
      allSatisfied = false;
      continue;
    }
    const r = fn(grid, def);
    results.push({ def, ...r });
    if (!r.satisfied) allSatisfied = false;
  }
  return { results, allSatisfied };
}
