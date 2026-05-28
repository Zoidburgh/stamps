/**
 * App entry — disposable shell.
 *
 * v0 of the connectivity pivot (GDD-CONNECT).
 *
 *   1. Generate a random level (N markers + K scattered channel fragments).
 *   2. Build GameState from the level's BaseBoard + budget.
 *   3. Bind input. On every command, if scene became dirty: rebuild the
 *      offscreen scene cache AND re-run the connectivity oracle. Cheap
 *      events (cursor move, rotate-held, capture/discard) just redraw.
 *   4. On `newLevel` (key N): mutate the existing state/view objects in
 *      place so input bindings (which hold references) stay valid.
 *
 * Win state = `connectivity.allSolved`. Banner draws over the canvas; HUD
 * shows per-channel progress + the level seed.
 */

import {
  makeGameState,
  makeScene,
  snapCaptureCenter,
  clampCaptureCenter,
  generateConstraintLevel,
  checkAll,
  CAPTURE_SIZE,
  WORLD_WIDTH,
  WORLD_HEIGHT,
  type GameState,
  type Vec2,
  type ConstraintCheckSummary,
  type ConstraintDef,
} from "../core/index.js";

/**
 * Pixel size of one world cell. Single source of truth for the canvas
 * resolution — canvas dimensions are computed from this. Bump for crisper
 * cells; reduce for more on-screen at once.
 */
const CELL_PX = 80;
import {
  renderSceneToOffscreen,
  blitSceneCache,
  renderCursor,
  renderMarkers,
  renderWinBanner,
  type ViewTransform,
} from "../render/canvasRenderer.js";
import { updateHud } from "../ui/hud.js";
import { bindInput } from "../input/inputController.js";

function showError(message: string): void {
  const div = document.createElement("div");
  div.style.cssText =
    "position:fixed;left:8px;bottom:8px;right:8px;padding:10px 12px;background:#3a0e10;color:#ffd2d2;font:12px ui-monospace,monospace;border:1px solid #6a1a1d;white-space:pre-wrap;max-height:40vh;overflow:auto;z-index:99";
  div.textContent = message;
  document.body.appendChild(div);
}

window.addEventListener("error", (e) => {
  showError(`window error: ${e.message}\n${e.filename}:${e.lineno}:${e.colno}`);
});
window.addEventListener("unhandledrejection", (e) => {
  showError(`unhandled promise rejection: ${String(e.reason)}`);
});

function main(): void {
  const canvas = document.getElementById("game-canvas") as HTMLCanvasElement | null;
  if (!canvas) {
    showError("canvas #game-canvas not found");
    return;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    showError("canvas 2d context unavailable");
    return;
  }
  // Size the canvas off the world dimensions × CELL_PX so cells are exactly
  // square regardless of how the constants change.
  canvas.width = WORLD_WIDTH * CELL_PX;
  canvas.height = WORLD_HEIGHT * CELL_PX;
  ctx.imageSmoothingEnabled = false;

  // ── Stable references for the input layer ───────────────────────────────
  // bindInput captures these by reference. We MUTATE their fields on level
  // reload rather than reassign — that way DOM event handlers keep working.
  const gen0 = generateConstraintLevel();
  const state: GameState = makeGameState(gen0.board, gen0.budget);
  const view: ViewTransform = {
    world: { x: 0, y: 0, w: gen0.board.width, h: gen0.board.height },
    pixel: { w: canvas.width, h: canvas.height },
  };
  let sceneCache: HTMLCanvasElement = renderSceneToOffscreen(state.scene, view);
  let activeConstraints: ConstraintDef[] = gen0.constraints;
  let constraintSummary: ConstraintCheckSummary = checkAll(state.scene, activeConstraints);
  let flash: string | null = null;
  let currentSeed: number = gen0.seed;

  function loadLevel(seed?: number): void {
    const gen = generateConstraintLevel(seed === undefined ? {} : { seed });
    // Mutate existing state in place so the input controller's reference
    // stays valid. (state.scene is replaceable; the OUTER state object isn't.)
    state.scene = makeScene(gen.board);
    state.budget = { used: 0, available: gen.budget };
    state.held = null;
    state.nextOrder = 1;
    // World bounds may change if the generator was reconfigured.
    view.world.w = gen.board.width;
    view.world.h = gen.board.height;
    sceneCache = renderSceneToOffscreen(state.scene, view);
    activeConstraints = gen.constraints;
    constraintSummary = checkAll(state.scene, activeConstraints);
    flash = null;
    currentSeed = gen.seed;
  }

  function snappedCursorOrNull(): Vec2 | null {
    if (!inputCtl.input.cursorWorld) return null;
    const size = state.held?.capture.size ?? CAPTURE_SIZE;
    const snapped = snapCaptureCenter(inputCtl.input.cursorWorld, size);
    return clampCaptureCenter(snapped, size, view.world.w, view.world.h);
  }

  function redraw(): void {
    blitSceneCache(ctx!, sceneCache);
    renderMarkers(ctx!, state.scene, view, null);
    const snapped = snappedCursorOrNull();
    renderCursor(ctx!, state, snapped, CAPTURE_SIZE, view, inputCtl.input.ghostHidden);
    if (constraintSummary.allSatisfied) {
      renderWinBanner(ctx!, view);
    }
    updateHud({
      game: state,
      cursorSnapped: snapped,
      flash: flash ?? undefined,
      constraints: constraintSummary,
      seed: currentSeed,
    });
  }

  const inputCtl = bindInput(canvas, view, state, (ev) => {
    if (ev.kind === "newLevel") {
      loadLevel(Date.now() & 0x7fffffff);
      redraw();
      return;
    }
    if (ev.kind === "command") {
      if (ev.result && !ev.result.ok && ev.result.reason) {
        flash = `× ${ev.result.reason}`;
      } else {
        flash = null;
      }
      if (ev.result?.sceneDirty) {
        sceneCache = renderSceneToOffscreen(state.scene, view);
        constraintSummary = checkAll(state.scene, activeConstraints);
      }
    }
    redraw();
  });

  // Silence the noUnusedLocals warning — inputCtl IS used inside snappedCursorOrNull.
  void inputCtl;

  redraw();
}

main();
