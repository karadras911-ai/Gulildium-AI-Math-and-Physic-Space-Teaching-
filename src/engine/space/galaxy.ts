/**
 * Spiral galaxy baked once as a face-on sprite; the renderer tilts and spins it.
 */
import { hexToRgba } from '@/config/visualStyle';
import type { GalaxyStyle } from '@/config/visualStyle';
import { createSurface } from './sprites';
import type { Sprite } from './sprites';

const TAU = Math.PI * 2;
const WHITE_HOT = '#FFFFFF';
const PUFF_PX = 64;

/** Arms are logarithmic spirals, r = inner * e^(pitch * angle): a smaller pitch winds tighter. */
const ARM_PITCH = 0.3;
/** Arm extent as fractions of the galaxy radius. */
const ARM_INNER = 0.1;
const ARM_OUTER = 0.88;
/** Angular half-width of an arm, radians. */
const ARM_SPREAD = 0.3;
/** Dust lanes follow the inner edge of an arm, this far from its ridge, radians. */
const DUST_LAG = 0.3;
/** Particle counts per arm. */
const ARM_PUFFS = 700;
const ARM_DUST = 160;
const ARM_STARS = 900;
const ARM_KNOTS = 12;
/** Field stars of the disc, not tied to an arm. */
const DISC_STARS = 700;

/** Soft round brush. Stamping it with `drawImage` is far cheaper than a gradient per particle. */
function bakePuff(color: string): Sprite {
  const { canvas, ctx } = createSurface(PUFF_PX, PUFF_PX);
  const center = PUFF_PX / 2;
  const glow = ctx.createRadialGradient(center, center, 0, center, center, center);
  glow.addColorStop(0, hexToRgba(color, 1));
  glow.addColorStop(0.35, hexToRgba(color, 0.45));
  glow.addColorStop(1, hexToRgba(color, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, PUFF_PX, PUFF_PX);
  return canvas;
}

/** Arm brightness along its length (0 at the bulge .. 1 at the tip): eases in, then fades out. */
function armGlow(along: number): number {
  const easeIn = Math.min(1, along / 0.08);
  const tipFade = Math.min(1, (1 - along) / 0.15);
  return easeIn * tipFade * (0.25 + 0.75 * (1 - along));
}

export function bakeGalaxy(style: GalaxyStyle, radius: number, random: () => number): Sprite {
  const { canvas, ctx } = createSurface(radius * 2, radius * 2);
  const center = radius;
  const corePuff = bakePuff(style.coreColor);
  const armPuff = bakePuff(style.armColor);
  const starSize = Math.max(1, radius * 0.004);
  /** Zero-centred scatter in -1..1 that favours small offsets. */
  const scatter = () => random() + random() - 1;
  // Arms trail the rotation, as in real galaxies, so the winding mirrors the spin direction.
  const winding = style.spinPeriodSec > 0 ? -1 : 1;

  /** Point near the ridge of an arm; `lag` shifts it towards the inner edge. */
  const armPoint = (arm: number, along: number, spread: number, lag: number): [number, number] => {
    const ridge = ARM_INNER + (ARM_OUTER - ARM_INNER) * along;
    const turn = Math.log(ridge / ARM_INNER) / ARM_PITCH + lag;
    const angle = (arm * TAU) / style.arms + winding * turn + scatter() * ARM_SPREAD * spread;
    const distance = radius * ridge * (1 + scatter() * 0.1 * spread);
    return [center + Math.cos(angle) * distance, center + Math.sin(angle) * distance];
  };
  const stamp = (brush: Sprite, x: number, y: number, size: number, alpha: number) => {
    ctx.globalAlpha = alpha;
    ctx.drawImage(brush, x - size, y - size, size * 2, size * 2);
  };
  const star = (x: number, y: number, alpha: number) => {
    ctx.globalAlpha = alpha;
    ctx.fillRect(x - starSize / 2, y - starSize / 2, starSize, starSize);
  };

  ctx.globalCompositeOperation = 'lighter';
  const disc = ctx.createRadialGradient(center, center, 0, center, center, radius);
  disc.addColorStop(0, hexToRgba(style.armColor, 0.22));
  disc.addColorStop(0.5, hexToRgba(style.armColor, 0.08));
  disc.addColorStop(1, hexToRgba(style.armColor, 0));
  ctx.fillStyle = disc;
  ctx.fillRect(0, 0, radius * 2, radius * 2);

  for (let arm = 0; arm < style.arms; arm++) {
    for (let i = 0; i < ARM_PUFFS; i++) {
      const along = random();
      const [x, y] = armPoint(arm, along, 1, 0);
      const size = radius * (0.03 + 0.07 * random()) * (0.6 + along);
      // Warm near the bulge, turning to the arm colour further out.
      stamp(random() > along * 2.2 ? corePuff : armPuff, x, y, size, 0.09 * armGlow(along));
    }
  }

  // Dust lanes: erase part of the glow along the inner edge of each arm.
  ctx.globalCompositeOperation = 'destination-out';
  for (let arm = 0; arm < style.arms; arm++) {
    for (let i = 0; i < ARM_DUST; i++) {
      const along = 0.05 + 0.85 * random();
      const [x, y] = armPoint(arm, along, 0.45, DUST_LAG);
      const size = radius * (0.015 + 0.03 * random()) * (0.6 + along);
      stamp(armPuff, x, y, size, 0.15 + 0.25 * random());
    }
  }
  ctx.globalCompositeOperation = 'lighter';

  ctx.globalAlpha = 1;
  const bulgeRadius = radius * 0.3;
  const bulge = ctx.createRadialGradient(center, center, 0, center, center, bulgeRadius);
  bulge.addColorStop(0, WHITE_HOT);
  bulge.addColorStop(0.12, hexToRgba(style.coreColor, 0.85));
  bulge.addColorStop(0.45, hexToRgba(style.coreColor, 0.22));
  bulge.addColorStop(1, hexToRgba(style.coreColor, 0));
  ctx.fillStyle = bulge;
  ctx.fillRect(center - bulgeRadius, center - bulgeRadius, bulgeRadius * 2, bulgeRadius * 2);

  for (let i = 0; i < DISC_STARS; i++) {
    // The exponent crowds the field stars towards the centre.
    const distance = radius * 0.95 * Math.pow(random(), 0.8);
    const angle = random() * TAU;
    ctx.fillStyle = random() < 0.5 ? WHITE_HOT : style.coreColor;
    star(
      center + Math.cos(angle) * distance,
      center + Math.sin(angle) * distance,
      (0.1 + 0.4 * random()) * (1 - distance / radius),
    );
  }
  for (let arm = 0; arm < style.arms; arm++) {
    for (let i = 0; i < ARM_STARS; i++) {
      const along = random();
      const [x, y] = armPoint(arm, along, 1.5, 0);
      ctx.fillStyle = random() < 0.5 ? WHITE_HOT : style.armColor;
      star(x, y, (0.15 + 0.45 * random()) * (0.3 + 0.7 * armGlow(along)));
    }
    // Bright star-forming knots strung along the ridge.
    for (let i = 0; i < ARM_KNOTS; i++) {
      const [x, y] = armPoint(arm, 0.12 + 0.75 * random(), 0.5, 0);
      stamp(armPuff, x, y, radius * (0.015 + 0.02 * random()), 0.35 + 0.4 * random());
      ctx.fillStyle = WHITE_HOT;
      star(x, y, 0.9);
    }
  }
  return canvas;
}
