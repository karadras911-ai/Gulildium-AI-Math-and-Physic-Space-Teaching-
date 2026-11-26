/**
 * One-off bakes for the space backdrop. Everything here runs on init / resize only;
 * the frame loop just blits the results with `drawImage`.
 */
import { hexToRgba } from '@/config/visualStyle';
import type { CometStyle, VisualTheme } from '@/config/visualStyle';

export type Sprite = OffscreenCanvas;

export interface SpriteSurface {
  canvas: Sprite;
  ctx: OffscreenCanvasRenderingContext2D;
}

const TAU = Math.PI * 2;
const WHITE_HOT = '#FFFFFF';

/** A star sprite spans this many core radii, leaving room for the soft glow. */
export const STAR_DRAW_SCALE = 8;
/** Stars with diffraction spikes need a wider sprite for the spikes. */
export const FLARE_DRAW_SCALE = 18;
const STAR_SPRITE_PX = 64;

const NEBULA_SEED = 0x0eb1;
/** Offset lobes per nebula; they break the round base haze into an uneven cloud. */
const NEBULA_LOBES = 6;

export function createSurface(width: number, height: number): SpriteSurface {
  const canvas = new OffscreenCanvas(Math.max(1, Math.ceil(width)), Math.max(1, Math.ceil(height)));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context is unavailable');
  }
  return { canvas, ctx };
}

/** Deterministic PRNG (mulberry32), so the sky keeps its layout across resizes and reloads. */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 15), z | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

/** Radial deep-space gradient with the nebula haze baked in. Sizes are device pixels. */
export function bakeBackdrop(theme: VisualTheme, width: number, height: number): Sprite {
  const { canvas, ctx } = createSurface(width, height);
  const cx = width / 2;
  const cy = height / 2;

  const base = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(cx, cy));
  base.addColorStop(0, theme.palette.spaceCenter);
  base.addColorStop(1, theme.palette.spaceEdge);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  const side = Math.min(width, height);
  const random = createRandom(NEBULA_SEED);
  for (const nebula of theme.space.nebulae) {
    const x = nebula.x * width;
    const y = nebula.y * height;
    const radius = nebula.radius * side;
    fillHaze(ctx, x, y, radius, nebula.color, nebula.alpha * 0.6);
    for (let lobe = 0; lobe < NEBULA_LOBES; lobe++) {
      const angle = random() * TAU;
      const distance = radius * (0.15 + 0.4 * random());
      fillHaze(
        ctx,
        x + Math.cos(angle) * distance,
        y + Math.sin(angle) * distance,
        radius * (0.2 + 0.25 * random()),
        nebula.color,
        nebula.alpha * (0.3 + 0.5 * random()),
      );
    }
  }
  return canvas;
}

function fillHaze(
  ctx: OffscreenCanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha: number,
): void {
  const haze = ctx.createRadialGradient(x, y, 0, x, y, radius);
  haze.addColorStop(0, hexToRgba(color, alpha));
  haze.addColorStop(0.5, hexToRgba(color, alpha * 0.35));
  haze.addColorStop(1, hexToRgba(color, 0));
  ctx.fillStyle = haze;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

/** Pre-baked star glow, so the frame loop never needs `shadowBlur`. */
export function bakeStarSprite(color: string, withSpikes: boolean): Sprite {
  const size = STAR_SPRITE_PX;
  const center = size / 2;
  const coreRadius = size / (withSpikes ? FLARE_DRAW_SCALE : STAR_DRAW_SCALE);
  const glowRadius = coreRadius * (STAR_DRAW_SCALE / 2);
  const { canvas, ctx } = createSurface(size, size);

  const glow = ctx.createRadialGradient(center, center, 0, center, center, glowRadius);
  glow.addColorStop(0, WHITE_HOT);
  glow.addColorStop(0.25, hexToRgba(color, 0.6));
  glow.addColorStop(0.5, hexToRgba(color, 0.12));
  glow.addColorStop(1, hexToRgba(color, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  if (withSpikes) {
    const halfWidth = coreRadius * 0.45;
    for (const vertical of [false, true]) {
      const spike = vertical
        ? ctx.createLinearGradient(0, 0, 0, size)
        : ctx.createLinearGradient(0, 0, size, 0);
      spike.addColorStop(0, hexToRgba(color, 0));
      spike.addColorStop(0.5, hexToRgba(color, 0.85));
      spike.addColorStop(1, hexToRgba(color, 0));
      ctx.fillStyle = spike;
      ctx.beginPath();
      if (vertical) {
        ctx.moveTo(center, 0);
        ctx.lineTo(center + halfWidth, center);
        ctx.lineTo(center, size);
        ctx.lineTo(center - halfWidth, center);
      } else {
        ctx.moveTo(0, center);
        ctx.lineTo(center, center - halfWidth);
        ctx.lineTo(size, center);
        ctx.lineTo(center, center + halfWidth);
      }
      ctx.closePath();
      ctx.fill();
    }
  }
  return canvas;
}

/**
 * Comet flying along +x: tail tip at x = 0, head centre at (length, glowRadius).
 * The sprite is `length + glowRadius` wide and `2 * glowRadius` tall.
 */
export function bakeComet(style: CometStyle, length: number, glowRadius: number): Sprite {
  const { canvas, ctx } = createSurface(length + glowRadius, glowRadius * 2);
  const axis = glowRadius;
  ctx.globalCompositeOperation = 'lighter';

  const tail = ctx.createLinearGradient(0, 0, length, 0);
  tail.addColorStop(0, hexToRgba(style.tailFar, 0));
  tail.addColorStop(0.5, hexToRgba(style.tailFar, 0.28));
  tail.addColorStop(0.85, hexToRgba(style.tailNear, 0.6));
  tail.addColorStop(1, hexToRgba(style.core, 0.95));
  ctx.fillStyle = tail;
  // Two stacked wedges: a wide faint one and a narrow bright one give a soft-edged tail.
  for (const halfWidth of [glowRadius * 0.35, glowRadius * 0.15]) {
    ctx.beginPath();
    ctx.moveTo(0, axis);
    ctx.lineTo(length, axis - halfWidth);
    ctx.lineTo(length, axis + halfWidth);
    ctx.closePath();
    ctx.fill();
  }

  const head = ctx.createRadialGradient(length, axis, 0, length, axis, glowRadius);
  head.addColorStop(0, WHITE_HOT);
  head.addColorStop(0.15, hexToRgba(style.core, 0.9));
  head.addColorStop(0.45, hexToRgba(style.tailNear, 0.25));
  head.addColorStop(1, hexToRgba(style.tailNear, 0));
  ctx.fillStyle = head;
  ctx.fillRect(length - glowRadius, 0, glowRadius * 2, glowRadius * 2);
  return canvas;
}
