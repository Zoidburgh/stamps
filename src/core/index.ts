/**
 * Core public API. The shell (render/, input/, ui/, app/) imports ONLY from
 * this module — never from individual core files. This boundary is what keeps
 * `core/` portable (Godot, alternate web shells, headless tests).
 */

export * from "./geometry/types.js";
export * from "./geometry/transform.js";
export * from "./geometry/grid.js";
export * from "./geometry/clip.js";
export * from "./scene/surface.js";
export * from "./scene/Capture.js";
export * from "./scene/PlacedPhoto.js";
export * from "./scene/Scene.js";
export * from "./scene/resolver.js";
export * from "./connectivity/bfs.js";
export * from "./constraints/index.js";
export * from "./level/generator.js";
export * from "./level/constraintLevel.js";
export * from "./game/state.js";
export * from "./game/commands.js";
export * from "./config.js";
