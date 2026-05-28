/**
 * Scene: the ordered layer stack plus the immutable base board.
 *
 * The base board is the bottom of the stack — it's what gets resolved if no
 * placed layer claims a point. Base-board features are in WORLD coordinates
 * (no transform). Placed layers carry their own transforms.
 *
 * Layers are kept in insertion order in the array. The resolver sorts by
 * `.order` at query time. Keeping insertion order stable means callers can
 * use the array index as a permanent layer identity (useful for the trail /
 * "what layer did the ball hit" later in step 4).
 */

import type { SolidFeature } from "./surface.js";
import type { PlacedPhoto } from "./PlacedPhoto.js";
import type { Vec2 } from "../geometry/types.js";

/**
 * Endpoint marker (GDD-CONNECT §3.3). Not a feature — does not participate in
 * the resolver or capture. The connectivity oracle queries the resolver at the
 * marker's cell to decide whether it's "in" a connected component of the
 * matching channel.
 *
 * `channel` is a free-form string for forward-compat with multi-color levels;
 * v0 uses a single channel name (e.g. "blue").
 */
export interface Marker {
  position: Vec2;
  channel: string;
  label?: string;
}

export interface BaseBoard {
  width: number;
  height: number;
  features: SolidFeature[]; // world coordinates
  /** Endpoint markers for the connectivity puzzle. Optional for legacy callers; treat absent as []. */
  markers?: Marker[];
}

export interface Scene {
  base: BaseBoard;
  layers: PlacedPhoto[];
}

export function makeScene(base: BaseBoard): Scene {
  return { base, layers: [] };
}

/** Append a layer. The resolver will sort by `.order` on query. */
export function addLayer(scene: Scene, layer: PlacedPhoto): number {
  scene.layers.push(layer);
  return scene.layers.length - 1;
}
