/**
 * Layer 1 of the stage: the living space backdrop.
 *
 * Everything expensive (radial backdrop with nebulae, galaxies, planets, star and comet
 * glows) is baked into offscreen sprites on init / resize. A frame is a series of
 * `drawImage` blits driven by typed arrays: no gradients, no `shadowBlur` and no
 * allocations inside the loop.
 */
import type { StarLayerStyle, VisualTheme } from '@/config/visualStyle';
import { bakeGalaxy } from './space/galaxy';
import { bakePlanet } from './space/planets';
import type { PlanetSprite } from './space/planets';
import {
  FLARE_DRAW_SCALE,
  STAR_DRAW_SCALE,
  bakeBackdrop,
  bakeComet,
  bakeStarSprite,
  createRandom,
} from './space/sprites';
import type { Sprite } from './space/sprites';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const STAR_SEED = 0x5eed;
const GALAXY_SEED = 0x9a1a;
/** `StarLayerStyle.density` is given per this many CSS px². */
const DENSITY_AREA = 10_000;
/** Longest time step, so a tab returning from the background does not jump ahead. */
const MAX_FRAME_DT = 0.1;
/** Comet flight direction, degrees below the horizontal. */
const COMET_ANGLE_DEG: readonly [number, number] = [20, 50];

/** Bit flags of the star sprite index. */
const SPRITE_GOLD = 1;
const SPRITE_FLARE = 2;

interface StarField {
  count: number;
  parallax: number;
  twinkle: number;
  x: Float32Array;
  y: Float32Array;
  drawSize: Float32Array;
  alpha: Float32Array;
  phase: Float32Array;
  speed: Float32Array;
  sprite: Uint8Array;
}

interface CometState {
  active: boolean;
  /** Seconds until the next launch while inactive. */
  wait: number;
  age: number;
  duration: number;
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  /** Flight direction on screen, radians. */
  heading: number;
}

function lerp(range: readonly [number, number], k: number): number {
  return range[0] + (range[1] - range[0]) * k;
}

export class SpaceBackgroundRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  /** Indexed by `SPRITE_GOLD | SPRITE_FLARE`. */
  private readonly starSprites: readonly Sprite[];

  private width = 0;
  private height = 0;
  private pixelRatio = 1;
  /** Shorter viewport side the size-dependent sprites were baked for. */
  private bakedSide = 0;

  private backdrop: Sprite | null = null;
  private galaxySprites: Sprite[] = [];
  private planetSprites: PlanetSprite[] = [];
  private cometSprite: Sprite | null = null;
  private starFields: StarField[] = [];

  private time = 0;
  private lastFrameMs = 0;
  private frameId = 0;

  /** Cursor position, -1..1 from the viewport centre: where it is and where the sky has eased to. */
  private pointerTargetX = 0;
  private pointerTargetY = 0;
  private pointerX = 0;
  private pointerY = 0;

  private readonly comet: CometState = {
    active: false,
    wait: 0,
    age: 0,
    duration: 0,
    x: 0,
    y: 0,
    velocityX: 0,
    velocityY: 0,
    heading: 0,
  };

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly theme: VisualTheme,
  ) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      throw new Error('2D canvas context is unavailable');
    }
    this.ctx = ctx;

    const { starSilver, goldBright } = theme.palette;
    this.starSprites = [
      bakeStarSprite(starSilver, false),
      bakeStarSprite(goldBright, false),
      bakeStarSprite(starSilver, true),
      bakeStarSprite(goldBright, true),
    ];
    this.comet.wait = lerp(theme.space.comets.intervalSec, Math.random());
  }

  /** Sizes the backing store, rebuilds the caches that depend on it and repaints. */
  resize(cssWidth: number, cssHeight: number, devicePixelRatio: number): void {
    const { space, lines } = this.theme;
    const pixelRatio = Math.min(devicePixelRatio, space.maxPixelRatio);
    const pixelWidth = Math.round(cssWidth * pixelRatio);
    const pixelHeight = Math.round(cssHeight * pixelRatio);
    if (pixelWidth < 1 || pixelHeight < 1) {
      return;
    }

    const side = Math.min(cssWidth, cssHeight);
    if (side !== this.bakedSide || pixelRatio !== this.pixelRatio) {
      this.galaxySprites = space.galaxies.map((galaxy, index) =>
        bakeGalaxy(galaxy, galaxy.radius * side * pixelRatio, createRandom(GALAXY_SEED + index)),
      );
      this.planetSprites = space.planets.map((planet) =>
        bakePlanet(planet, planet.radius * side * pixelRatio, lines.thin * pixelRatio),
      );
      this.cometSprite = bakeComet(
        space.comets,
        space.comets.length * side * pixelRatio,
        (space.comets.headSize / 2) * pixelRatio,
      );
      this.bakedSide = side;
    }

    this.width = cssWidth;
    this.height = cssHeight;
    this.pixelRatio = pixelRatio;
    this.canvas.width = pixelWidth;
    this.canvas.height = pixelHeight;
    this.backdrop = bakeBackdrop(this.theme, pixelWidth, pixelHeight);
    this.starFields = space.starLayers.map((layer, index) => this.buildStarField(layer, index));
    this.drawFrame(0);
  }

  /** Cursor position in CSS px relative to the canvas; drives the parallax. */
  setPointer(x: number, y: number): void {
    if (this.width === 0 || this.height === 0) {
      return;
    }
    this.pointerTargetX = Math.max(-1, Math.min(1, (x / this.width) * 2 - 1));
    this.pointerTargetY = Math.max(-1, Math.min(1, (y / this.height) * 2 - 1));
  }

  start(): void {
    if (this.frameId !== 0) {
      return;
    }
    this.lastFrameMs = performance.now();
    this.frameId = requestAnimationFrame(this.tick);
  }

  stop(): void {
    if (this.frameId === 0) {
      return;
    }
    cancelAnimationFrame(this.frameId);
    this.frameId = 0;
  }

  private buildStarField(layer: StarLayerStyle, index: number): StarField {
    const random = createRandom(STAR_SEED + index);
    // The field overhangs the viewport by the parallax shift, so no edge is ever exposed.
    const spanX = this.width + layer.parallax * 2;
    const spanY = this.height + layer.parallax * 2;
    const count = Math.min(
      layer.maxCount,
      Math.round((spanX * spanY * layer.density) / DENSITY_AREA),
    );
    const field: StarField = {
      count,
      parallax: layer.parallax,
      twinkle: layer.twinkle,
      x: new Float32Array(count),
      y: new Float32Array(count),
      drawSize: new Float32Array(count),
      alpha: new Float32Array(count),
      phase: new Float32Array(count),
      speed: new Float32Array(count),
      sprite: new Uint8Array(count),
    };
    for (let i = 0; i < count; i++) {
      const gold = random() < layer.goldShare;
      const flare = random() < layer.flareShare;
      field.x[i] = random() * spanX - layer.parallax;
      field.y[i] = random() * spanY - layer.parallax;
      field.drawSize[i] = lerp(layer.size, random()) * (flare ? FLARE_DRAW_SCALE : STAR_DRAW_SCALE);
      field.alpha[i] = lerp(layer.alpha, random());
      field.phase[i] = random() * TAU;
      field.speed[i] = lerp(layer.twinkleSpeed, random());
      field.sprite[i] = (gold ? SPRITE_GOLD : 0) | (flare ? SPRITE_FLARE : 0);
    }
    return field;
  }

  private updateComet(dt: number): void {
    const comet = this.comet;
    if (!comet.active) {
      comet.wait -= dt;
      if (comet.wait <= 0) {
        this.launchComet();
      }
      return;
    }
    comet.age += dt;
    comet.x += comet.velocityX * dt;
    comet.y += comet.velocityY * dt;
    if (comet.age >= comet.duration) {
      comet.active = false;
      comet.wait = lerp(this.theme.space.comets.intervalSec, Math.random());
    }
  }

  private launchComet(): void {
    const comet = this.comet;
    const style = this.theme.space.comets;
    const speed = lerp(style.speed, Math.random()) * Math.min(this.width, this.height);
    const descent = lerp(COMET_ANGLE_DEG, Math.random()) * DEG;
    // Falls from the upper part of the sky towards the lower left or lower right.
    comet.heading = Math.random() < 0.5 ? descent : Math.PI - descent;
    comet.velocityX = Math.cos(comet.heading) * speed;
    comet.velocityY = Math.sin(comet.heading) * speed;
    comet.x = this.width * (0.2 + 0.6 * Math.random());
    comet.y = this.height * (0.05 + 0.3 * Math.random());
    comet.duration = lerp(style.durationSec, Math.random());
    comet.age = 0;
    comet.active = true;
  }

  private drawComet(): void {
    const comet = this.comet;
    const sprite = this.cometSprite;
    if (!comet.active || !sprite) {
      return;
    }
    const ctx = this.ctx;
    const style = this.theme.space.comets;
    const length = style.length * Math.min(this.width, this.height);
    const glowRadius = style.headSize / 2;
    ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
    ctx.translate(comet.x, comet.y);
    ctx.rotate(comet.heading);
    // Fades in and melts away over the flight.
    ctx.globalAlpha = style.opacity * Math.sin((Math.PI * comet.age) / comet.duration);
    ctx.drawImage(sprite, -length, -glowRadius, length + glowRadius, glowRadius * 2);
  }

  private readonly tick = (nowMs: number): void => {
    // A frame timestamp can precede the `performance.now()` taken in `start()`.
    const dt = Math.min(Math.max((nowMs - this.lastFrameMs) / 1000, 0), MAX_FRAME_DT);
    this.lastFrameMs = nowMs;
    this.drawFrame(dt);
    this.frameId = requestAnimationFrame(this.tick);
  };

  private drawFrame(dt: number): void {
    const backdrop = this.backdrop;
    if (!backdrop) {
      return;
    }
    const ctx = this.ctx;
    this.time += dt;
    const ease = 1 - Math.exp(-this.theme.space.pointerEasing * dt);
    this.pointerX += (this.pointerTargetX - this.pointerX) * ease;
    this.pointerY += (this.pointerTargetY - this.pointerY) * ease;
    this.updateComet(dt);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(backdrop, 0, 0);

    // Far to near: galaxies, comet, stars, planets. The opaque planets cover what is behind them.
    this.drawGalaxies();
    this.drawComet();
    ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
    for (let i = 0; i < this.starFields.length; i++) {
      this.drawStars(this.starFields[i]);
    }
    ctx.globalAlpha = 1;
    this.drawPlanets();
  }

  private drawGalaxies(): void {
    const ctx = this.ctx;
    const galaxies = this.theme.space.galaxies;
    const side = Math.min(this.width, this.height);
    for (let i = 0; i < galaxies.length; i++) {
      const galaxy = galaxies[i];
      const radius = galaxy.radius * side;
      ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
      ctx.translate(
        galaxy.x * this.width - this.pointerX * galaxy.parallax,
        galaxy.y * this.height - this.pointerY * galaxy.parallax,
      );
      // Spin the face-on sprite in its own plane, then squash and tilt that plane.
      ctx.rotate(galaxy.tilt);
      ctx.scale(1, galaxy.flatten);
      ctx.rotate((this.time * TAU) / galaxy.spinPeriodSec);
      ctx.globalAlpha = galaxy.opacity;
      ctx.drawImage(this.galaxySprites[i], -radius, -radius, radius * 2, radius * 2);
    }
  }

  private drawStars(field: StarField): void {
    const ctx = this.ctx;
    const time = this.time;
    const sprites = this.starSprites;
    const offsetX = -this.pointerX * field.parallax;
    const offsetY = -this.pointerY * field.parallax;
    for (let i = 0; i < field.count; i++) {
      const dim = 0.5 + 0.5 * Math.sin(time * field.speed[i] + field.phase[i]);
      const size = field.drawSize[i];
      ctx.globalAlpha = field.alpha[i] * (1 - field.twinkle * dim);
      ctx.drawImage(
        sprites[field.sprite[i]],
        field.x[i] + offsetX - size / 2,
        field.y[i] + offsetY - size / 2,
        size,
        size,
      );
    }
  }

  private drawPlanets(): void {
    const planets = this.theme.space.planets;
    for (let i = 0; i < planets.length; i++) {
      const planet = planets[i];
      const sprite = this.planetSprites[i];
      const half = sprite.halfSize / this.pixelRatio;
      this.ctx.drawImage(
        sprite.canvas,
        planet.x * this.width - this.pointerX * planet.parallax - half,
        planet.y * this.height - this.pointerY * planet.parallax - half,
        half * 2,
        half * 2,
      );
    }
  }
}
