/**
 * Color rule (GDD §8): readability instrument, not aesthetics.
 *
 * Fills are keyed off SurfaceKind (the resolver's answer), so a placed-photo
 * "ground" looks identical to a base-board "ground". Layer identity is
 * carried by OUTLINE color, not by fill — overlaps must stay legible without
 * forcing the player to memorize which photo painted which pixel.
 *
 * One color for ramps/ground, one for walls — GDD §8 requires this even
 * before slopes exist, so the rule is wired here from day one.
 */

import type { SurfaceKind } from "../core/index.js";

export const COLORS = {
  background: "#0e1116",
  ground: "#d9b878", // climbable / rampable
  wall: "#5a5f6b", // too-steep / wall
  obstacle: "#7aa3ff", // generic solid placed material
  channel: "#5cd6c7", // connectable medium (single color for v0)
  filler: "#7a2b2b", // default fill — gets in the way
  // Constraint-puzzle palette.
  red: "#e85a5a",
  blue: "#5a9be8",
  white: "#e6e6e6",
  hole: "#1f6f3a",
  ball: "#ffd866",
  trail: "#9fb3d9",
  markerRing: "#ffd866",
  markerRingSolved: "#5cff8f",
  hudPanel: "rgba(0,0,0,0.62)",
  hudText: "#e6e6e6",
  hudDim: "#9aa0a8",
  winBanner: "#5cff8f",
} as const;

/** Stable palette of outline hues — cycled by layer index. */
const LAYER_OUTLINES = [
  "#ff9aa2",
  "#ffb78c",
  "#fbe79b",
  "#a8e6cf",
  "#a1c4fd",
  "#cdb4db",
];

export function colorForKind(kind: SurfaceKind): string {
  switch (kind) {
    case "ground":
      return COLORS.ground;
    case "wall":
      return COLORS.wall;
    case "obstacle":
      return COLORS.obstacle;
    case "channel":
      return COLORS.channel;
    case "filler":
      return COLORS.filler;
    case "red":
      return COLORS.red;
    case "blue":
      return COLORS.blue;
    case "white":
      return COLORS.white;
  }
}

export function colorForLayerOutline(layerIndex: number): string {
  return LAYER_OUTLINES[layerIndex % LAYER_OUTLINES.length];
}

/** Parse "#rrggbb" → [r,g,b] tuple. Used once per render for ImageData fill. */
export function hexToRgb(hex: string): [number, number, number] {
  const m = hex.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return [255, 0, 255];
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}
