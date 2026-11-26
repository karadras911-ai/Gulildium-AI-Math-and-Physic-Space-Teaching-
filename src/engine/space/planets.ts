/**
 * Planets drawn once as thin-line "scientific engravings" and cached as sprites.
 */
import { hexToRgba } from '@/config/visualStyle';
import type { PlanetStyle } from '@/config/visualStyle';
import { createSurface } from './sprites';
import type { Sprite } from './sprites';

export interface PlanetSprite {
  canvas: Sprite;
  /** Half of the sprite side, in the same units as the radius passed to `bakePlanet`. */
  halfSize: number;
}

type Ctx = OffscreenCanvasRenderingContext2D;

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

/** Screen-space direction towards the light: upper left. Unit vector. */
const LIGHT_X = -0.62;
const LIGHT_Y = -0.78;

/** Short / long axis of the ring ellipses: how far the ring plane opens towards the viewer. */
const RING_OPENING = 0.3;
const RING_INNER = 1.45;
const RING_OUTER = 2.25;
/** [radius in planet radii, opacity]; the wider step in the middle reads as a ring gap. */
const RING_LINES: readonly (readonly [number, number])[] = [
  [RING_INNER, 0.7],
  [1.6, 0.35],
  [1.72, 0.55],
  [1.95, 0.3],
  [2.08, 0.5],
  [RING_OUTER, 0.75],
];
const BAND_LATITUDES = [-62, -42, -24, -8, 10, 28, 48, 66];

const ASTROLABE_INNER = 1.5;
const ASTROLABE_OUTER = 1.62;
const ASTROLABE_TICKS = 72;
const MERIDIAN_LONGITUDES = [22.5, 45, 67.5];
const PARALLEL_LATITUDES = [-60, -30, 0, 30, 60];

export function bakePlanet(style: PlanetStyle, radius: number, lineWidth: number): PlanetSprite {
  const reach = style.kind === 'ringed_giant' ? RING_OUTER : ASTROLABE_OUTER;
  const halfSize = Math.ceil(radius * reach + lineWidth * 2);
  const { canvas, ctx } = createSurface(halfSize * 2, halfSize * 2);
  ctx.translate(halfSize, halfSize);
  ctx.lineWidth = lineWidth;
  if (style.kind === 'ringed_giant') {
    drawRingedGiant(ctx, style, radius);
  } else {
    drawEngravedGlobe(ctx, style, radius);
  }
  return { canvas, halfSize };
}

function drawRingedGiant(ctx: Ctx, style: PlanetStyle, r: number): void {
  ctx.rotate(style.tilt);
  // Whole ring first; the opaque body then hides the part that passes behind the planet.
  drawRings(ctx, style.line, r, 0, TAU);

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = style.body;
  ctx.fill();

  ctx.save();
  ctx.clip();
  // Cloud bands are circles of latitude seen at the same inclination as the rings.
  const foreshortening = Math.sqrt(1 - RING_OPENING * RING_OPENING);
  ctx.strokeStyle = hexToRgba(style.line, 0.35);
  for (const latitude of BAND_LATITUDES) {
    const halfWidth = r * Math.cos(latitude * DEG);
    const y = -r * Math.sin(latitude * DEG) * foreshortening;
    ctx.beginPath();
    ctx.ellipse(0, y, halfWidth, halfWidth * RING_OPENING, 0, 0, Math.PI);
    ctx.stroke();
  }
  // The context is rotated by the tilt, so the light direction is rotated back.
  shadeNightSide(ctx, style, r, -style.tilt);
  ctx.restore();

  strokeLimb(ctx, style, r);
  // Near half of the ring passes in front of the body.
  drawRings(ctx, style.line, r, 0, Math.PI);
}

function drawRings(ctx: Ctx, color: string, r: number, start: number, end: number): void {
  ctx.beginPath();
  ctx.ellipse(0, 0, r * RING_OUTER, r * RING_OUTER * RING_OPENING, 0, start, end);
  ctx.ellipse(0, 0, r * RING_INNER, r * RING_INNER * RING_OPENING, 0, end, start, true);
  ctx.closePath();
  ctx.fillStyle = hexToRgba(color, 0.07);
  ctx.fill();

  for (const [ringRadius, alpha] of RING_LINES) {
    ctx.beginPath();
    ctx.ellipse(0, 0, r * ringRadius, r * ringRadius * RING_OPENING, 0, start, end);
    ctx.strokeStyle = hexToRgba(color, alpha);
    ctx.stroke();
  }
}

function drawEngravedGlobe(ctx: Ctx, style: PlanetStyle, r: number): void {
  const haloRadius = r * 1.35;
  const halo = ctx.createRadialGradient(0, 0, r * 0.9, 0, 0, haloRadius);
  halo.addColorStop(0, hexToRgba(style.line, 0.22));
  halo.addColorStop(1, hexToRgba(style.line, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, haloRadius, 0, TAU);
  ctx.fill();

  // Graduated astrolabe ring around the globe.
  ctx.strokeStyle = hexToRgba(style.line, 0.55);
  ctx.beginPath();
  ctx.arc(0, 0, r * ASTROLABE_INNER, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = hexToRgba(style.line, 0.3);
  ctx.beginPath();
  ctx.arc(0, 0, r * ASTROLABE_OUTER, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = hexToRgba(style.line, 0.5);
  ctx.beginPath();
  for (let tick = 0; tick < ASTROLABE_TICKS; tick++) {
    const angle = (tick * TAU) / ASTROLABE_TICKS;
    const reach = tick % 6 === 0 ? ASTROLABE_OUTER : (ASTROLABE_INNER + ASTROLABE_OUTER) / 2;
    ctx.moveTo(Math.cos(angle) * r * ASTROLABE_INNER, Math.sin(angle) * r * ASTROLABE_INNER);
    ctx.lineTo(Math.cos(angle) * r * reach, Math.sin(angle) * r * reach);
  }
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = style.body;
  ctx.fill();

  ctx.save();
  ctx.clip();
  ctx.save();
  // Orthographic graticule with the axis in the picture plane:
  // meridians project to ellipses and parallels to straight chords.
  ctx.rotate(style.tilt);
  ctx.strokeStyle = hexToRgba(style.line, 0.4);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(0, r);
  for (const longitude of MERIDIAN_LONGITUDES) {
    const halfWidth = r * Math.sin(longitude * DEG);
    ctx.moveTo(halfWidth, 0);
    ctx.ellipse(0, 0, halfWidth, r, 0, 0, TAU);
  }
  for (const latitude of PARALLEL_LATITUDES) {
    const halfWidth = r * Math.cos(latitude * DEG);
    const y = -r * Math.sin(latitude * DEG);
    ctx.moveTo(-halfWidth, y);
    ctx.lineTo(halfWidth, y);
  }
  ctx.stroke();
  ctx.restore();
  shadeNightSide(ctx, style, r, 0);
  ctx.restore();

  strokeLimb(ctx, style, r);
}

/** Soft highlight towards the light and a dark crescent away from it. Expects a clipped disc. */
function shadeNightSide(ctx: Ctx, style: PlanetStyle, r: number, rotation: number): void {
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  const x = (LIGHT_X * cos - LIGHT_Y * sin) * r * 0.45;
  const y = (LIGHT_X * sin + LIGHT_Y * cos) * r * 0.45;

  const highlight = ctx.createRadialGradient(x, y, 0, x, y, r);
  highlight.addColorStop(0, hexToRgba(style.line, 0.2));
  highlight.addColorStop(1, hexToRgba(style.line, 0));
  ctx.fillStyle = highlight;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  const shade = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 1.5);
  shade.addColorStop(0, hexToRgba(style.shade, 0));
  shade.addColorStop(0.5, hexToRgba(style.shade, 0.35));
  shade.addColorStop(1, hexToRgba(style.shade, 0.95));
  ctx.fillStyle = shade;
  ctx.fillRect(-r, -r, r * 2, r * 2);
}

function strokeLimb(ctx: Ctx, style: PlanetStyle, r: number): void {
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.strokeStyle = hexToRgba(style.line, 0.9);
  ctx.stroke();
}
