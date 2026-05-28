/**
 * Build a 2D `CellGrid` from the current `Scene` by sampling the resolver at
 * each cell's CENTER (cx + 0.5, cy + 0.5). The resolver is the single source
 * of truth; this is the bridge into discrete-grid constraint world.
 *
 * `cells[cy][cx]` = the resolved SurfaceKind at that cell, or `null` if the
 * resolver returned empty. Constraint checkers operate on this grid; they
 * do not import the resolver.
 *
 * Future "transparency rule" extension point: empty cells are represented
 * as `null`. A constraint with `target: "empty"` reads the `null` entries.
 */

import type { Scene } from "../scene/Scene.js";
import { resolveAt } from "../scene/resolver.js";
import type { CellGrid } from "./types.js";

export function extractCellGrid(scene: Scene): CellGrid {
  const W = Math.floor(scene.base.width);
  const H = Math.floor(scene.base.height);
  const cells: (CellGrid["cells"][number][number])[][] = [];
  for (let cy = 0; cy < H; cy++) {
    const row: (CellGrid["cells"][number][number])[] = new Array(W);
    for (let cx = 0; cx < W; cx++) {
      const r = resolveAt(scene, { x: cx + 0.5, y: cy + 0.5 });
      row[cx] = r.solid && r.source ? r.source.feature.kind : null;
    }
    cells.push(row);
  }
  return { width: W, height: H, cells };
}

/** Collect every cell whose value matches `target`. Helper for checkers. */
export function cellsOfTarget(
  grid: CellGrid,
  target: string,
): { cx: number; cy: number }[] {
  const out: { cx: number; cy: number }[] = [];
  for (let cy = 0; cy < grid.height; cy++) {
    for (let cx = 0; cx < grid.width; cx++) {
      const v = grid.cells[cy][cx];
      const match = target === "empty" ? v === null : v === target;
      if (match) out.push({ cx, cy });
    }
  }
  return out;
}

/** Bounding box for a set of cells. Returns null for empty input. */
export function boundingBox(
  cells: { cx: number; cy: number }[],
): { minX: number; maxX: number; minY: number; maxY: number } | null {
  if (cells.length === 0) return null;
  let minX = cells[0].cx;
  let maxX = cells[0].cx;
  let minY = cells[0].cy;
  let maxY = cells[0].cy;
  for (let i = 1; i < cells.length; i++) {
    const c = cells[i];
    if (c.cx < minX) minX = c.cx;
    if (c.cx > maxX) maxX = c.cx;
    if (c.cy < minY) minY = c.cy;
    if (c.cy > maxY) maxY = c.cy;
  }
  return { minX, maxX, minY, maxY };
}

/**
 * 4-connected components of cells matching the target. Two components are
 * by definition NOT 4-adjacent to each other (otherwise they'd be one
 * component). Used by shape constraints that allow multiple separate groups
 * as long as each group on its own satisfies the shape.
 */
export function componentsOfTarget(
  grid: CellGrid,
  target: string,
): { cx: number; cy: number }[][] {
  const W = grid.width;
  const H = grid.height;
  const matches = (cx: number, cy: number): boolean => {
    if (cx < 0 || cy < 0 || cx >= W || cy >= H) return false;
    const v = grid.cells[cy][cx];
    return target === "empty" ? v === null : v === target;
  };
  const visited = new Uint8Array(W * H);
  const components: { cx: number; cy: number }[][] = [];

  for (let cy = 0; cy < H; cy++) {
    for (let cx = 0; cx < W; cx++) {
      if (!matches(cx, cy)) continue;
      if (visited[cy * W + cx]) continue;
      const group: { cx: number; cy: number }[] = [];
      const stack: { cx: number; cy: number }[] = [{ cx, cy }];
      visited[cy * W + cx] = 1;
      while (stack.length > 0) {
        const c = stack.pop()!;
        group.push(c);
        const neighbors = [
          { cx: c.cx + 1, cy: c.cy },
          { cx: c.cx - 1, cy: c.cy },
          { cx: c.cx, cy: c.cy + 1 },
          { cx: c.cx, cy: c.cy - 1 },
        ];
        for (const n of neighbors) {
          if (!matches(n.cx, n.cy)) continue;
          const idx = n.cy * W + n.cx;
          if (visited[idx]) continue;
          visited[idx] = 1;
          stack.push(n);
        }
      }
      components.push(group);
    }
  }
  return components;
}
