/**
 * Connectivity oracle (GDD-CONNECT §3.4).
 *
 * Win rule for v0 (USER-CONFIRMED): **all markers of a given channel must lie
 * in a single connected component.** Not pairwise; not "any two"; ALL. This
 * is the Steiner-tree formulation — you're building one network that touches
 * every dot of that color.
 *
 * Algorithm:
 *   1. Sample the resolver at each 1×1 cell center on a grid covering the
 *      board. A cell is "channel-X" if `resolveAt(cellCenter).feature.kind`
 *      matches the channel kind we care about.
 *   2. Run 4-neighbor BFS over channel-X cells, labelling each with a
 *      component id.
 *   3. For each marker of channel X, look up its cell's component id. The
 *      channel is "solved" iff every marker's cell is channel-X AND they all
 *      share the same component id.
 *
 * The resolver remains the single source of truth — connectivity does not
 * maintain its own notion of "what's solid", it only queries.
 */

import type { Vec2 } from "../geometry/types.js";
import { resolveAt } from "../scene/resolver.js";
import type { Scene } from "../scene/Scene.js";
import type { Marker } from "../scene/Scene.js";

/** Result of running connectivity for a single channel. */
export interface ChannelStatus {
  channel: string;
  /** Total number of markers of this channel. */
  totalMarkers: number;
  /**
   * Markers that sit on a channel-active cell. (A marker whose cell isn't
   * channel material can never be "connected" — it's effectively orphaned
   * until the player paints channel under it.)
   */
  groundedMarkers: number;
  /** Number of distinct components touched by markers of this channel. */
  componentsTouched: number;
  /** True iff totalMarkers === groundedMarkers && componentsTouched === 1. */
  solved: boolean;
  /**
   * Optional: cell-grid coordinates of the cells belonging to the SINGLE
   * winning component if solved, for highlighting. Empty when unsolved.
   */
  pathCells: { cx: number; cy: number }[];
}

export interface ConnectivityResult {
  /** Per-channel status, keyed by channel name. */
  byChannel: Map<string, ChannelStatus>;
  /** True iff every channel present is solved. */
  allSolved: boolean;
}

/**
 * Run connectivity over a scene. The grid resolution is implicit: 1 cell per
 * unit (matches placement grid). Sampling at cell CENTER (`i + 0.5, j + 0.5`)
 * keeps the answer stable against edge-aligned features.
 */
export function checkConnectivity(scene: Scene): ConnectivityResult {
  const W = Math.floor(scene.base.width);
  const H = Math.floor(scene.base.height);
  const markers: Marker[] = scene.base.markers ?? [];

  // Group markers by channel so we only run BFS for channels that have markers.
  const markersByChannel = new Map<string, Marker[]>();
  for (const m of markers) {
    const arr = markersByChannel.get(m.channel) ?? [];
    arr.push(m);
    markersByChannel.set(m.channel, arr);
  }

  const byChannel = new Map<string, ChannelStatus>();
  let allSolved = markersByChannel.size > 0;

  for (const [channel, channelMarkers] of markersByChannel) {
    const status = computeChannelStatus(scene, W, H, channel, channelMarkers);
    byChannel.set(channel, status);
    if (!status.solved) allSolved = false;
  }

  return { byChannel, allSolved };
}

function computeChannelStatus(
  scene: Scene,
  W: number,
  H: number,
  channel: string,
  channelMarkers: Marker[],
): ChannelStatus {
  // Step 1: classify each cell.
  // active[cy * W + cx] = true iff resolver returns channel at the cell's center.
  const active = new Uint8Array(W * H);
  const sample: Vec2 = { x: 0, y: 0 };
  for (let cy = 0; cy < H; cy++) {
    sample.y = cy + 0.5;
    for (let cx = 0; cx < W; cx++) {
      sample.x = cx + 0.5;
      const r = resolveAt(scene, sample);
      if (r.solid && r.source && r.source.feature.kind === "channel") {
        // SurfaceKind is shared across channels in v0; once multi-color ships
        // we'll switch to a per-color kind or a `channel` tag on the feature.
        // Today: there's one channel color, so "kind === 'channel'" is
        // equivalent to "kind === this channel."
        active[cy * W + cx] = 1;
      }
    }
  }

  // Step 2: 4-neighbor BFS to label components.
  // -1 = unlabelled; otherwise component id.
  const comp = new Int32Array(W * H).fill(-1) as Int32Array;
  let nextComp = 0;
  const stack: number[] = [];
  for (let cy = 0; cy < H; cy++) {
    for (let cx = 0; cx < W; cx++) {
      const idx = cy * W + cx;
      if (!active[idx] || comp[idx] !== -1) continue;
      const id = nextComp++;
      comp[idx] = id;
      stack.push(idx);
      while (stack.length > 0) {
        const k = stack.pop()!;
        const kx = k % W;
        const ky = (k - kx) / W;
        // 4 neighbors
        const neighbors = [
          kx + 1 < W ? k + 1 : -1,
          kx - 1 >= 0 ? k - 1 : -1,
          ky + 1 < H ? k + W : -1,
          ky - 1 >= 0 ? k - W : -1,
        ];
        for (const n of neighbors) {
          if (n >= 0 && active[n] && comp[n] === -1) {
            comp[n] = id;
            stack.push(n);
          }
        }
      }
    }
  }

  // Step 3: read each marker's cell.
  const markerComponents = new Set<number>();
  let grounded = 0;
  for (const m of channelMarkers) {
    const cx = Math.floor(m.position.x);
    const cy = Math.floor(m.position.y);
    if (cx < 0 || cy < 0 || cx >= W || cy >= H) continue;
    const idx = cy * W + cx;
    if (!active[idx]) continue; // marker's cell isn't channel material — orphaned
    grounded++;
    markerComponents.add(comp[idx]);
  }

  const solved =
    channelMarkers.length > 0 &&
    grounded === channelMarkers.length &&
    markerComponents.size === 1;

  const pathCells: { cx: number; cy: number }[] = [];
  if (solved) {
    const winId = [...markerComponents][0];
    for (let cy = 0; cy < H; cy++) {
      for (let cx = 0; cx < W; cx++) {
        if (comp[cy * W + cx] === winId) pathCells.push({ cx, cy });
      }
    }
  }

  return {
    channel,
    totalMarkers: channelMarkers.length,
    groundedMarkers: grounded,
    componentsTouched: markerComponents.size,
    solved,
    pathCells,
  };
}
