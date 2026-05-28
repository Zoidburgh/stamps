/**
 * Procedural level generator (GDD-CONNECT §3 v0).
 *
 * Hands you a `BaseBoard` with:
 *   - N markers (single channel, "blue" for v0), each sitting on a 1×1
 *     channel cell so it counts as "grounded" by the connectivity oracle.
 *   - K extra channel fragments scattered around the board (small rects of
 *     channel material) for the player to capture and rearrange.
 *
 * Determinism: a seeded PRNG (mulberry32). Same seed → bit-identical board.
 * Same seed across machines too — important for sharing interesting layouts
 * later.
 *
 * Tuning knobs are all in `LevelGenParams`. Reasonable defaults are
 * deliberately picked to produce a board that is *usually* solvable in 2–4
 * photos for the v0 experimentation phase. We'll learn what to tighten by
 * playing.
 */

import type { BaseBoard, Marker } from "../scene/Scene.js";
import type { SolidFeature } from "../scene/surface.js";
import { rect } from "../scene/surface.js";
import {
  WORLD_WIDTH,
  WORLD_HEIGHT,
  MARKER_COUNT_DEFAULT,
  FRAGMENT_COUNT_DEFAULT,
  MIN_MARKER_DISTANCE,
  PHOTO_BUDGET_DEFAULT,
} from "../config.js";

export interface LevelGenParams {
  width: number;
  height: number;
  markerCount: number;
  fragmentCount: number;
  budget: number;
  minMarkerDistance: number;
  channel: string;
  seed: number;
}

const DEFAULTS: LevelGenParams = {
  width: WORLD_WIDTH,
  height: WORLD_HEIGHT,
  markerCount: MARKER_COUNT_DEFAULT,
  fragmentCount: FRAGMENT_COUNT_DEFAULT,
  budget: PHOTO_BUDGET_DEFAULT,
  minMarkerDistance: MIN_MARKER_DISTANCE,
  channel: "blue",
  seed: 0,
};

export interface GeneratedLevel {
  board: BaseBoard;
  budget: number;
  seed: number;
}

export function generateLevel(params: Partial<LevelGenParams> = {}): GeneratedLevel {
  const p: LevelGenParams = { ...DEFAULTS, ...params };
  if (params.seed === undefined) p.seed = Date.now() & 0x7fffffff;
  const rng = mulberry32(p.seed);

  const features: SolidFeature[] = [];
  const markers: Marker[] = [];
  /** Cells already claimed by a marker patch or fragment. Cell key = `cy*W+cx`. */
  const occupied = new Set<number>();
  const W = p.width;
  const H = p.height;
  const key = (cx: number, cy: number): number => cy * W + cx;

  // ── markers ──────────────────────────────────────────────────────────────
  let attempts = 0;
  while (markers.length < p.markerCount && attempts++ < 500) {
    const cx = 1 + Math.floor(rng() * (W - 2));
    const cy = 1 + Math.floor(rng() * (H - 2));
    if (occupied.has(key(cx, cy))) continue;
    if (
      markers.some(
        (m) =>
          Math.hypot(m.position.x - (cx + 0.5), m.position.y - (cy + 0.5)) <
          p.minMarkerDistance,
      )
    ) {
      continue;
    }
    // 1×1 channel patch under the marker so connectivity has somewhere to start.
    features.push({ polygon: rect(cx, cy, 1, 1), kind: "channel" });
    occupied.add(key(cx, cy));
    markers.push({
      position: { x: cx + 0.5, y: cy + 0.5 },
      channel: p.channel,
      label: String.fromCharCode(65 + markers.length), // A, B, C, …
    });
  }

  // ── scattered fragments ──────────────────────────────────────────────────
  // Each fragment is a small rectangle of channel material (1×1, 1×2, 2×1,
  // 1×3, or 3×1 — never larger than a 4×4 capture can contain whole). We
  // refuse to place over already-occupied cells so fragments don't
  // accidentally extend existing material into solved networks.
  // v0: starting groups must be ≤ 2 connected cells. To enforce this we
  // require each new fragment to be NON-ADJACENT (in 4-neighborhood) to any
  // existing channel cell — its own cells may touch each other (a 2×1 is
  // allowed) but never any pre-existing one. Player assembles longer runs
  // via captures, not pre-built corridors.
  const shapes: ReadonlyArray<readonly [number, number]> = [
    [1, 1],
    [1, 2],
    [2, 1],
  ];
  attempts = 0;
  let placed = 0;
  while (placed < p.fragmentCount && attempts++ < 2000) {
    const [w, h] = shapes[Math.floor(rng() * shapes.length)];
    const cx = 1 + Math.floor(rng() * (W - 1 - w));
    const cy = 1 + Math.floor(rng() * (H - 1 - h));
    // Collect the cells this fragment would cover.
    const newCells: number[] = [];
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        newCells.push(key(cx + dx, cy + dy));
      }
    }
    // Reject if any new cell is already occupied OR is 4-adjacent to any
    // existing occupied cell (which would merge groups beyond size 2).
    const newSet = new Set(newCells);
    let blocked = false;
    for (const k of newCells) {
      if (occupied.has(k)) {
        blocked = true;
        break;
      }
      const kx = k % W;
      const ky = (k - kx) / W;
      const neighbors = [
        kx + 1 < W ? k + 1 : -1,
        kx - 1 >= 0 ? k - 1 : -1,
        ky + 1 < H ? k + W : -1,
        ky - 1 >= 0 ? k - W : -1,
      ];
      for (const n of neighbors) {
        if (n >= 0 && !newSet.has(n) && occupied.has(n)) {
          blocked = true;
          break;
        }
      }
      if (blocked) break;
    }
    if (blocked) continue;
    // Commit.
    for (const k of newCells) occupied.add(k);
    features.push({ polygon: rect(cx, cy, w, h), kind: "channel" });
    placed++;
  }

  // ── filler ───────────────────────────────────────────────────────────────
  // One big rectangle covering the whole board, added LAST so the resolver
  // (which iterates features in order) only reaches it where no channel
  // feature claimed the point. Captures clip it down to a single 4×4 filler
  // polygon, which is what creates the placement-overwrites-channel tension.
  features.push({ polygon: rect(0, 0, W, H), kind: "filler" });

  return {
    board: { width: W, height: H, features, markers },
    budget: p.budget,
    seed: p.seed,
  };
}

/**
 * Mulberry32 — small, fast, deterministic 32-bit PRNG. Good enough for
 * level generation; not suitable for cryptography.
 */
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
