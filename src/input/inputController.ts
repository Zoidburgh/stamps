/**
 * Input controller. Disposable shell — translates DOM events into core
 * Commands and tracks cursor position for ghost rendering.
 *
 * The mapping is intentionally direct: each key/button is one command, no
 * input combos beyond Shift+R, no modal state inside this file. State
 * (held vs not held, out-of-budget, etc.) lives in GameState; whether a
 * command is accepted is decided by `applyCommand` in core. The input layer
 * just ISSUES commands.
 *
 * Keys / mouse:
 *   Mouse move  — tracks cursor in world coords
 *   Click       — capture if not holding, place if holding (cursor position)
 *   C           — capture from cursor
 *   R           — rotate held by ONE ROTATION_INCREMENT_DEG (CW)
 *   Shift+R     — rotate held one increment CCW
 *   Space       — place held at cursor
 *   Escape      — discard held
 *   X           — reset (clear all placed photos)
 */

import {
  type Command,
  type CommandResult,
  type GameState,
  type Vec2,
  applyCommand,
  snapCaptureCenter,
  clampCaptureCenter,
  CAPTURE_SIZE,
} from "../core/index.js";

/**
 * Subset of the renderer's ViewTransform that this layer needs. Duplicated
 * here so `input/` doesn't import from `render/` (both are shell, but they
 * shouldn't depend on each other).
 */
export interface InputViewMap {
  world: { x: number; y: number; w: number; h: number };
  pixel: { w: number; h: number };
}

export interface InputState {
  /** Continuous cursor position in world coordinates. Null when off-canvas. */
  cursorWorld: Vec2 | null;
  /** True while the user is holding the right mouse button (peek behind ghost). */
  ghostHidden: boolean;
}

/** Host gets one notification per change — command applied, cursor moved, or "new level" requested. */
export interface ChangeEvent {
  kind: "command" | "cursor" | "newLevel";
  cmd?: Command;
  result?: CommandResult;
}

export type ChangeListener = (event: ChangeEvent) => void;

export function bindInput(
  canvas: HTMLCanvasElement,
  view: InputViewMap,
  state: GameState,
  onChange: ChangeListener,
): { input: InputState; dispose: () => void } {
  const input: InputState = { cursorWorld: null, ghostHidden: false };

  function pixelEventToWorld(e: MouseEvent): Vec2 {
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * view.pixel.w;
    const py = ((e.clientY - rect.top) / rect.height) * view.pixel.h;
    return {
      x: view.world.x + (px / view.pixel.w) * view.world.w,
      y: view.world.y + (py / view.pixel.h) * view.world.h,
    };
  }

  function snappedCursor(): Vec2 | null {
    if (!input.cursorWorld) return null;
    // Held capture's own size wins (it's authoritative for placement); fall
    // back to the configured CAPTURE_SIZE for the "next capture" preview.
    const size = state.held?.capture.size ?? CAPTURE_SIZE;
    const snapped = snapCaptureCenter(input.cursorWorld, size);
    // Clamp so the box stays fully inside the arena — cursor near an edge
    // pins the box at the closest valid center, not off the board.
    return clampCaptureCenter(snapped, size, view.world.w, view.world.h);
  }

  function issue(cmd: Command): void {
    const result = applyCommand(state, cmd);
    onChange({ kind: "command", cmd, result });
  }

  const onPointerMove = (e: PointerEvent): void => {
    input.cursorWorld = pixelEventToWorld(e);
    onChange({ kind: "cursor" });
  };
  const onPointerLeave = (): void => {
    input.cursorWorld = null;
    onChange({ kind: "cursor" });
  };
  const onClick = (e: MouseEvent): void => {
    input.cursorWorld = pixelEventToWorld(e);
    const s = snappedCursor();
    if (!s) return;
    if (state.held) issue({ type: "place", position: s });
    else issue({ type: "capture", center: s });
  };
  const onMouseDown = (e: MouseEvent): void => {
    if (e.button === 2) {
      // Right button: peek behind the held-capture ghost.
      input.ghostHidden = true;
      onChange({ kind: "cursor" });
    }
  };
  const onMouseUp = (e: MouseEvent): void => {
    if (e.button === 2) {
      input.ghostHidden = false;
      onChange({ kind: "cursor" });
    }
  };
  const onContextMenu = (e: Event): void => {
    // Right-click is our "peek" gesture — suppress the browser menu.
    e.preventDefault();
  };
  const onKeyDown = (e: KeyboardEvent): void => {
    const s = snappedCursor();
    switch (e.key) {
      case "c":
      case "C":
        if (s) issue({ type: "capture", center: s });
        break;
      case "r":
      case "R":
        issue({ type: "rotateHeld", increments: e.shiftKey ? -1 : 1 });
        break;
      case " ":
        e.preventDefault();
        if (s) issue({ type: "place", position: s });
        break;
      case "Escape":
        issue({ type: "discardHeld" });
        break;
      case "z":
      case "Z":
        issue({ type: "undo" });
        break;
      case "x":
      case "X":
        issue({ type: "reset" });
        break;
      case "n":
      case "N":
        onChange({ kind: "newLevel" });
        break;
    }
  };

  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerleave", onPointerLeave);
  canvas.addEventListener("click", onClick);
  canvas.addEventListener("mousedown", onMouseDown);
  // mouseup must be on window so we still catch release if the cursor leaves the canvas.
  window.addEventListener("mouseup", onMouseUp);
  canvas.addEventListener("contextmenu", onContextMenu);
  window.addEventListener("keydown", onKeyDown);

  return {
    input,
    dispose: () => {
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("click", onClick);
      canvas.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mouseup", onMouseUp);
      canvas.removeEventListener("contextmenu", onContextMenu);
      window.removeEventListener("keydown", onKeyDown);
    },
  };
}
