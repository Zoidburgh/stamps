/**
 * Constraint registry. Map of type-string → checker function.
 *
 * To add a new constraint type: create a checker in `checkers/`, register
 * it here, done. The rest of the engine doesn't change.
 */

import type { ConstraintChecker } from "./types.js";
import { checkLShape } from "./checkers/lShape.js";
import { checkIsolated } from "./checkers/isolated.js";
import { checkSquare2x2 } from "./checkers/square2x2.js";

export const CONSTRAINT_REGISTRY: Record<string, ConstraintChecker> = {
  "shape:L": checkLShape,
  isolated: checkIsolated,
  "shape:2x2": checkSquare2x2,
};
