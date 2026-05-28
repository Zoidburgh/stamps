/**
 * Canvas renderer. Disposable shell.
 *
 * Two layers of rendering, separated by cost:
 *
 *   - `renderSceneToOffscreen` — HEAVY. Per-pixel samples the resolver into
 *     ImageData + draws each placed layer's rotated capture-square outline +
 *     labels. Rebuild only when the scene's solid content changes (Place,
 *     Reset, etc.). Returns a fresh offscreen canvas.
 *
 *   - `blitSceneCache` + `renderCursor` — CHEAP. Per-frame work. Copies the
 *     cached scene to the main canvas, then overlays the held-capture ghost
 *     (translucent fill of its features at the cursor with current rotation)
 *     and the snapped-position crosshair.
 *
 * The resolver is still the single source of truth for SCENE FILLS. The
 * ghost is presentation only — it's a preview of what WOULD be added to the
 * scene if the player clicks, not yet part of the scene. Rendering the
 * ghost via direct polygon fill is allowed because no physics/render call
 * will ever ask "is the ghost solid here?" — only the committed scene.
 */

import {
  type Scene,
  type Vec2,
  type SurfaceKind,
  type GameState,
  type Transform,
  type ConnectivityResult,
  type Marker,
  localToWorld,
  resolveAtAlong,
  topDownOrder,
} from "../core/index.js";
import {
  COLORS,
  colorForKind,
  colorForLayerOutline,
  hexToRgb,
} from "./palette.js";

export interface ViewTransform {
  world: { x: number; y: number; w: number; h: number };
  pixel: { w: number; h: number };
}

export function worldToPixel(v: ViewTransform, p: Vec2): Vec2 {
  return {
    x: ((p.x - v.world.x) / v.world.w) * v.pixel.w,
    y: ((p.y - v.world.y) / v.world.h) * v.pixel.h,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Scene cache rebuild (heavy).
// ─────────────────────────────────────────────────────────────────────────────

export function renderSceneToOffscreen(
  scene: Scene,
  view: ViewTransform,
): HTMLCanvasElement {
  const off = document.createElement("canvas");
  off.width = view.pixel.w;
  off.height = view.pixel.h;
  const ctx = off.getContext("2d");
  if (!ctx) throw new Error("offscreen 2d context unavailable");
  ctx.imageSmoothingEnabled = false;

  ctx.fillStyle = COLORS.background;
  ctx.fillRect(0, 0, view.pixel.w, view.pixel.h);

  drawResolvedFills(ctx, scene, view);
  drawLayerOverlays(ctx, scene, view);

  return off;
}

function drawResolvedFills(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  view: ViewTransform,
): void {
  const W = view.pixel.w;
  const H = view.pixel.h;
  const bg = hexToRgb(COLORS.background);
  const kindRgb: Record<SurfaceKind, [number, number, number]> = {
    ground: hexToRgb(colorForKind("ground")),
    wall: hexToRgb(colorForKind("wall")),
    obstacle: hexToRgb(colorForKind("obstacle")),
    channel: hexToRgb(colorForKind("channel")),
    filler: hexToRgb(colorForKind("filler")),
    red: hexToRgb(colorForKind("red")),
    blue: hexToRgb(colorForKind("blue")),
    white: hexToRgb(colorForKind("white")),
  };

  const order = topDownOrder(scene);
  const img = ctx.createImageData(W, H);
  const data = img.data;
  const worldX0 = view.world.x;
  const worldY0 = view.world.y;
  const sx = view.world.w / W;
  const sy = view.world.h / H;
  const pt: Vec2 = { x: 0, y: 0 };

  for (let py = 0; py < H; py++) {
    pt.y = worldY0 + (py + 0.5) * sy;
    for (let px = 0; px < W; px++) {
      pt.x = worldX0 + (px + 0.5) * sx;
      const r = resolveAtAlong(scene, order, pt);
      const i = (py * W + px) * 4;
      const rgb = r.solid && r.source ? kindRgb[r.source.feature.kind] : bg;
      data[i] = rgb[0];
      data[i + 1] = rgb[1];
      data[i + 2] = rgb[2];
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function drawLayerOverlays(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  view: ViewTransform,
): void {
  ctx.save();
  ctx.lineWidth = 1.25;
  ctx.font = "11px ui-monospace, monospace";
  ctx.textBaseline = "top";
  for (let i = 0; i < scene.layers.length; i++) {
    const layer = scene.layers[i];
    const half = layer.capture.size / 2;
    const corners: Vec2[] = [
      { x: -half, y: -half },
      { x: half, y: -half },
      { x: half, y: half },
      { x: -half, y: half },
    ].map((c) => worldToPixel(view, localToWorld(layer.transform, c)));
    const color = colorForLayerOutline(i);
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    for (let j = 1; j < corners.length; j++) ctx.lineTo(corners[j].x, corners[j].y);
    ctx.closePath();
    ctx.stroke();

    const anchor = worldToPixel(
      view,
      localToWorld(layer.transform, { x: -half, y: -half }),
    );
    const label = `L${i} ord=${layer.order} r=${Math.round(layer.transform.rotation)}°`;
    const metrics = ctx.measureText(label);
    const padX = 3;
    const padY = 2;
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(anchor.x + 2, anchor.y + 2, metrics.width + padX * 2, 14);
    ctx.fillStyle = color;
    ctx.fillText(label, anchor.x + 2 + padX, anchor.y + 2 + padY);
  }
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
// Per-frame work (cheap): blit + cursor/ghost overlay.
// ─────────────────────────────────────────────────────────────────────────────

export function blitSceneCache(
  ctx: CanvasRenderingContext2D,
  cache: HTMLCanvasElement,
): void {
  ctx.drawImage(cache, 0, 0);
}

/**
 * Endpoint markers (GDD-CONNECT §3.3). Drawn AFTER the scene-cache blit, so
 * they sit on top of any fills. A connected channel's markers get a green
 * ring; otherwise a yellow ring. Labels render in the dot's center.
 */
export function renderMarkers(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  view: ViewTransform,
  connectivity: ConnectivityResult | null,
): void {
  const markers: Marker[] = scene.base.markers ?? [];
  if (markers.length === 0) return;
  ctx.save();
  ctx.font = "bold 11px ui-monospace, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const m of markers) {
    const px = worldToPixel(view, m.position);
    const status = connectivity?.byChannel.get(m.channel);
    const isSolved = status?.solved ?? false;
    const ringColor = isSolved ? COLORS.markerRingSolved : COLORS.markerRing;
    ctx.beginPath();
    ctx.arc(px.x, px.y, 9, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.channel;
    ctx.fill();
    ctx.lineWidth = isSolved ? 3 : 2;
    ctx.strokeStyle = ringColor;
    ctx.stroke();
    if (m.label) {
      ctx.fillStyle = "#0e1116";
      ctx.fillText(m.label, px.x, px.y + 0.5);
    }
  }
  ctx.restore();
}

/**
 * Win banner overlay. Drawn last (above everything except HUD).
 */
export function renderWinBanner(
  ctx: CanvasRenderingContext2D,
  view: ViewTransform,
): void {
  ctx.save();
  const text = "SOLVED";
  ctx.font = "bold 42px ui-monospace, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const metrics = ctx.measureText(text);
  const padX = 24;
  const padY = 14;
  const cx = view.pixel.w / 2;
  const cy = view.pixel.h / 2;
  const w = metrics.width + padX * 2;
  const h = 56;
  ctx.fillStyle = "rgba(0,0,0,0.7)";
  ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
  ctx.lineWidth = 2;
  ctx.strokeStyle = COLORS.winBanner;
  ctx.strokeRect(cx - w / 2 + 0.5, cy - h / 2 + 0.5, w - 1, h - 1);
  ctx.fillStyle = COLORS.winBanner;
  ctx.fillText(text, cx, cy + 2);
  ctx.restore();
  void padY;
}

/**
 * Draws the cursor crosshair, capture-square outline, and (if a capture is
 * held) the ghost preview of that capture's features at the snapped cursor
 * position with the current preview rotation. Cheap — no resolver sampling.
 *
 * `hideGhost` (right mouse held): the fill is suppressed so the player can
 * see what's currently beneath the placement footprint. Outline and
 * crosshair still draw so the footprint is unambiguous.
 */
export function renderCursor(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cursorSnappedWorld: Vec2 | null,
  captureSize: number,
  view: ViewTransform,
  hideGhost: boolean = false,
): void {
  if (!cursorSnappedWorld) return;
  ctx.save();
  const size = state.held ? state.held.capture.size : captureSize;
  const rotation = state.held ? state.held.rotation : 0;
  const transform: Transform = { position: cursorSnappedWorld, rotation };
  const half = size / 2;

  // Ghost fills for the held capture's features — fully opaque so the
  // preview is identical to the eventual placement. Suppressed while the
  // player holds right mouse (peek mode).
  //
  // Iterate features REVERSED. The resolver returns the first feature in
  // the list that contains the point ("first-hit wins"), so a feature
  // earlier in the list is semantically ON TOP. With painter's-algorithm
  // overdraw we have to paint the LAST feature first and the FIRST feature
  // last — otherwise filler (added last by createCapture) overdraws channel
  // and the preview lies about what the placement will be.
  if (state.held && !hideGhost) {
    const feats = state.held.capture.features;
    for (let i = feats.length - 1; i >= 0; i--) {
      const f = feats[i];
      ctx.fillStyle = colorForKind(f.kind);
      const polyPx = f.polygon.map((p) => worldToPixel(view, localToWorld(transform, p)));
      if (polyPx.length < 3) continue;
      ctx.beginPath();
      ctx.moveTo(polyPx[0].x, polyPx[0].y);
      for (let j = 1; j < polyPx.length; j++) ctx.lineTo(polyPx[j].x, polyPx[j].y);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Capture-square outline (rotated). Dashed when holding (ghost), solid when
  // not (next-capture footprint).
  const corners: Vec2[] = [
    { x: -half, y: -half },
    { x: half, y: -half },
    { x: half, y: half },
    { x: -half, y: half },
  ].map((c) => worldToPixel(view, localToWorld(transform, c)));
  ctx.strokeStyle = state.held ? COLORS.ball : "#9aa0a8";
  ctx.lineWidth = 1.5;
  ctx.setLineDash(state.held ? [4, 3] : []);
  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);
  for (let i = 1; i < corners.length; i++) ctx.lineTo(corners[i].x, corners[i].y);
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);

  // Snapped-position crosshair (+).
  const c = worldToPixel(view, cursorSnappedWorld);
  ctx.strokeStyle = COLORS.ball;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(c.x - 4, c.y);
  ctx.lineTo(c.x + 4, c.y);
  ctx.moveTo(c.x, c.y - 4);
  ctx.lineTo(c.x, c.y + 4);
  ctx.stroke();
  ctx.restore();
}
