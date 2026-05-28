/**
 * Constraint puzzle level + generator.
 *
 * A level is just `{ board, constraints }`. The board is a `BaseBoard` (so
 * the resolver works on it unchanged). The constraints are interpreted by
 * the constraint subsystem; this file doesn't import it (decoupled).
 *
 * v0 default scenario (USER-CONFIRMED 2026-05-27):
 *   - red:   shape:L  (single L, ≥3 cells)
 *   - blue:  isolated (no 4-adjacent blue, ≥1 cell)
 *   - white: shape:2x2 (exactly four cells filling a 2×2 bbox)
 *
 * Initial board is **transparent** (no filler). Captures pick up empty cells
 * as empty; placements paint only the solid cells of the captured tile.
 */

import type { BaseBoard } from "../scene/Scene.js";
import type { SolidFeature } from "../scene/surface.js";
import { rect } from "../scene/surface.js";
import type { ConstraintDef } from "../constraints/types.js";
import {
  WORLD_WIDTH,
  WORLD_HEIGHT,
  PHOTO_BUDGET_DEFAULT,
} from "../config.js";

export interface ConstraintLevelParams {
  width: number;
  height: number;
  cellsPerColor: Record<string, number>;
  constraints: ConstraintDef[];
  budget: number;
  seed: number;
}

const DEFAULT_CONSTRAINTS: ConstraintDef[] = [
  { type: "shape:L", target: "red" },
  { type: "isolated", target: "blue" },
  { type: "shape:2x2", target: "white" },
];

const DEFAULTS: ConstraintLevelParams = {
  width: WORLD_WIDTH,
  height: WORLD_HEIGHT,
  cellsPerColor: { red: 3, blue: 4, white: 3 },
  constraints: DEFAULT_CONSTRAINTS,
  budget: PHOTO_BUDGET_DEFAULT,
  seed: 0,
};

export interface GeneratedConstraintLevel {
  board: BaseBoard;
  constraints: ConstraintDef[];
  budget: number;
  seed: number;
}

export function generateConstraintLevel(
  params: Partial<ConstraintLevelParams> = {},
): GeneratedConstraintLevel {
  const p: ConstraintLevelParams = { ...DEFAULTS, ...params };
  if (params.seed === undefined) p.seed = Date.now() & 0x7fffffff;
  const rng = mulberry32(p.seed);

  const W = p.width;
  const H = p.height;
  const features: SolidFeature[] = [];

  // Build the list of all cells, then shuffle deterministically. Take prefixes
  // and assign them to colors round-robin. This gives an EVEN distribution
  // (every color spread across the board) rather than random clusters.
  const allCells: { cx: number; cy: number }[] = [];
  for (let cy = 0; cy < H; cy++) {
    for (let cx = 0; cx < W; cx++) allCells.push({ cx, cy });
  }
  shuffleInPlace(allCells, rng);

  const colors = Object.keys(p.cellsPerColor);
  const remaining: Record<string, number> = { ...p.cellsPerColor };
  let nextColor = 0;
  let consumed = 0;

  while (allCells.length > consumed) {
    // Find next color with remaining quota; bail out if none.
    let tries = 0;
    while (remaining[colors[nextColor]]! <= 0) {
      nextColor = (nextColor + 1) % colors.length;
      if (++tries > colors.length) break;
    }
    if (tries > colors.length) break;
    const c = colors[nextColor];
    const cell = allCells[consumed++];
    features.push({
      polygon: rect(cell.cx, cell.cy, 1, 1),
      kind: c as SolidFeature["kind"],
    });
    remaining[c]!--;
    nextColor = (nextColor + 1) % colors.length;
  }

  return {
    board: { width: W, height: H, features, markers: [] },
    constraints: p.constraints,
    budget: p.budget,
    seed: p.seed,
  };
}

function shuffleInPlace<T>(arr: T[], rng: () => number): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

function mulberry32(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
