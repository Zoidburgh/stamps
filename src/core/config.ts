/**
 * Core configuration constants. THIS IS THE KNOBS FILE — change these to
 * resize, rebalance, or restage the game. Nothing else should hardcode
 * these numbers; if a file needs one, it imports from here.
 */

// ── Rotation generality (GDD §3.4, §7.1) ────────────────────────────────────
/**
 * THE rotation-generality seam. The ONLY place rotation granularity is
 * declared. All rotation math elsewhere — in transform.ts, the resolver,
 * future physics, future renderer — must compute generally from the angle.
 * No `if (rotation === 90)` branches anywhere. Flipping this constant must
 * change behaviour everywhere automatically.
 *
 *   - Stage 1 / current:  90
 *   - Stage 2 target:     45
 *   - Debug smoke test:   1   (effectively continuous)
 */
export const ROTATION_INCREMENT_DEG = 90;

// ── Capture / placement ─────────────────────────────────────────────────────
/** Side length of a captured square in world units. Smaller = surgical; larger = sweeping. */
export const CAPTURE_SIZE = 2;

/** Grid snapping step for placement positions (capture CENTERS, per GDD §3.5). */
export const GRID_STEP = 1;

// ── Budget ──────────────────────────────────────────────────────────────────
/** Default photo budget. `Infinity` = no cap (current experimental phase). */
export const PHOTO_BUDGET_DEFAULT = Infinity;

// ── Level generation ────────────────────────────────────────────────────────
/** Board dimensions in world units. */
export const WORLD_WIDTH = 6;
export const WORLD_HEIGHT = 6;

/** How many endpoint markers a generated level has by default. */
export const MARKER_COUNT_DEFAULT = 3;

/** How many scattered channel fragments a generated level has by default. */
export const FRAGMENT_COUNT_DEFAULT = 4;

/** Minimum distance between any two markers, in world units. */
export const MIN_MARKER_DISTANCE = 3;
