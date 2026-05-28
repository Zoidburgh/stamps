/**
 * HUD. Disposable shell. DOM-backed: writes into the `#hud-panel` sidebar
 * (declared in index.html) rather than the canvas. Keeps the canvas clean
 * for the playfield itself.
 *
 * The renderer still owns the WIN BANNER (drawn on the canvas as a
 * celebration overlay); per-state status lives here.
 */

import type {
  ConnectivityResult,
  ConstraintCheckSummary,
  GameState,
  Vec2,
} from "../core/index.js";

export interface HudState {
  game: GameState;
  cursorSnapped?: Vec2 | null;
  flash?: string;
  connectivity?: ConnectivityResult | null;
  constraints?: ConstraintCheckSummary | null;
  seed?: number;
}

let panelEl: HTMLElement | null = null;
function getPanel(): HTMLElement | null {
  if (panelEl) return panelEl;
  panelEl = document.getElementById("hud-panel");
  return panelEl;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function updateHud(state: HudState): void {
  const panel = getPanel();
  if (!panel) return;
  const { game } = state;
  const cap = isFinite(game.budget.available) ? String(game.budget.available) : "∞";

  const parts: string[] = [];
  parts.push(`<div class="row-photos">Photos: ${game.budget.used} / ${cap}</div>`);

  // Connectivity (only if present; will be null in constraint mode).
  if (state.connectivity) {
    parts.push(`<h4>Connectivity</h4>`);
    for (const [channel, status] of state.connectivity.byChannel) {
      const tag = status.solved ? "✓" : "·";
      const cls = status.solved ? "row-constraint ok" : "row-constraint bad";
      const detail = status.solved
        ? "all connected"
        : `${status.groundedMarkers}/${status.totalMarkers} grounded · ${status.componentsTouched} components`;
      parts.push(
        `<div class="${cls}">[${tag}] ${escapeHtml(channel)}: ${escapeHtml(detail)}</div>`,
      );
    }
  }

  // Constraints.
  if (state.constraints) {
    parts.push(`<h4>Constraints</h4>`);
    for (const r of state.constraints.results) {
      const tag = r.satisfied ? "✓" : "✗";
      const cls = r.satisfied ? "row-constraint ok" : "row-constraint bad";
      parts.push(`<div class="${cls}">[${tag}] ${escapeHtml(r.diagnosis)}</div>`);
    }
    if (state.constraints.allSatisfied) {
      parts.push(`<div class="row-constraint ok section"><strong>SOLVED ✓</strong></div>`);
    }
  }

  // Mode hint.
  parts.push(`<h4>Controls</h4>`);
  if (game.held) {
    parts.push(
      `<div class="row-dim">holding capture — rot=${Math.round(game.held.rotation)}°</div>`,
    );
    parts.push(`<div class="row-dim">click/Space: place · R: rotate · Esc: discard</div>`);
  } else {
    parts.push(`<div class="row-dim">click/C: capture · Z: undo · X: reset · N: new level</div>`);
  }
  parts.push(`<div class="row-dim">right-click hold: peek behind ghost</div>`);

  if (state.cursorSnapped) {
    parts.push(
      `<div class="row-dim">cursor: (${state.cursorSnapped.x}, ${state.cursorSnapped.y})</div>`,
    );
  }
  if (state.seed !== undefined) {
    parts.push(`<div class="row-dim">seed: ${state.seed}</div>`);
  }
  if (state.flash) {
    parts.push(`<div class="row-flash">${escapeHtml(state.flash)}</div>`);
  }

  panel.innerHTML = parts.join("");
}
