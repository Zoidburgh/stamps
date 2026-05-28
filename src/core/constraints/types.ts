/**
 * Constraint-puzzle type definitions.
 *
 * A `ConstraintDef` is the level-author's declaration ("red must form an L").
 * A `ConstraintResult` is the checker's verdict, with diagnosis text and an
 * optional list of cells to highlight as offenders.
 *
 * `target` is loose-typed (string) so we can constrain on EMPTY cells later
 * — when transparency rules ship, a constraint can target `"empty"` and the
 * checker reads the cell grid's `null` entries as that target.
 */

import type { SurfaceKind } from "../scene/surface.js";

/** Target of a constraint — either a concrete colored kind, or the "empty" pseudo-color. */
export type ConstraintTarget = SurfaceKind | "empty";

export interface ConstraintDef {
  /** Registry key (e.g. "shape:L", "isolated", "shape:2x2", "count:atLeast"). */
  type: string;
  /** Which cells this constraint applies to. */
  target: ConstraintTarget;
  /** Type-specific parameters. Each checker documents what it reads. */
  params?: Record<string, unknown>;
}

export interface OffendingCell {
  cx: number;
  cy: number;
}

export interface ConstraintResult {
  def: ConstraintDef;
  satisfied: boolean;
  /** Human-readable status line for the HUD. */
  diagnosis: string;
  /** Cells the renderer can highlight to show the violation, if any. */
  offending?: OffendingCell[];
}

/**
 * 2D grid sampled from the scene resolver, one cell per world unit.
 * `cells[cy][cx]` is the resolved `SurfaceKind`, or `null` if the cell is empty.
 * `width`/`height` are in cells (not pixels, not world units — same thing for grid=1).
 */
export interface CellGrid {
  width: number;
  height: number;
  cells: (SurfaceKind | null)[][];
}

/**
 * The actual checker. Takes the extracted grid (NOT the scene) so checkers
 * never need to know about the resolver. Returns satisfaction + diagnosis.
 */
export type ConstraintChecker = (
  grid: CellGrid,
  def: ConstraintDef,
) => Omit<ConstraintResult, "def">;
