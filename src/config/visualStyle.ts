/**
 * GUILDIUM visual theme.
 *
 * Single source of truth for colours, line weights, glass panels and the density of the
 * living space backdrop. Renderers read tokens from here and CSS receives them as custom
 * properties (see `themeCssVariables`).
 */

/** Inclusive numeric range. */
export type Range = readonly [min: number, max: number];

export interface StarLayerStyle {
  /** Stars per 10 000 CSS px² of viewport. */
  density: number;
  /** Hard cap, so very large screens cannot blow the frame budget. */
  maxCount: number;
  /** Core radius in CSS px. */
  size: Range;
  /** Peak brightness, 0..1. */
  alpha: Range;
  /** Share of the brightness that flickers, 0 (steady) .. 1 (fades out completely). */
  twinkle: number;
  /** Flicker speed in rad/s. */
  twinkleSpeed: Range;
  /** Shift in CSS px when the cursor reaches the edge of the screen. */
  parallax: number;
  /** Share of golden stars; the rest are silver-blue. */
  goldShare: number;
  /** Share of stars drawn with four-point diffraction spikes. */
  flareShare: number;
}

export interface NebulaStyle {
  /** Centre as a fraction of viewport width / height. */
  x: number;
  y: number;
  /** Radius as a fraction of the shorter viewport side. */
  radius: number;
  color: string;
  alpha: number;
}

export interface GalaxyStyle {
  x: number;
  y: number;
  /** Radius as a fraction of the shorter viewport side. */
  radius: number;
  /** Orientation of the long axis on screen, radians. */
  tilt: number;
  /** Short axis / long axis: how far the disc is turned away from the viewer. */
  flatten: number;
  /** Seconds per full turn; a negative value spins the other way. */
  spinPeriodSec: number;
  arms: number;
  coreColor: string;
  armColor: string;
  opacity: number;
  parallax: number;
}

export interface PlanetStyle {
  /** `ringed_giant`: banded gas giant with rings. `engraved_globe`: globe inside an astrolabe ring. */
  kind: 'ringed_giant' | 'engraved_globe';
  x: number;
  y: number;
  /** Radius as a fraction of the shorter viewport side. */
  radius: number;
  /** Inclination of the equator / rings, radians. */
  tilt: number;
  parallax: number;
  /** Engraving line colour. */
  line: string;
  /** Fill of the lit side. */
  body: string;
  /** Fill of the night side. */
  shade: string;
}

export interface CometStyle {
  /** Pause between comets, seconds. */
  intervalSec: Range;
  /** Flight time, seconds. */
  durationSec: Range;
  /** Speed in shorter-viewport-sides per second. */
  speed: Range;
  /** Tail length as a fraction of the shorter viewport side. */
  length: number;
  /** Diameter of the glowing head, CSS px; the tail tapers away from it. */
  headSize: number;
  opacity: number;
  core: string;
  tailNear: string;
  tailFar: string;
}

export interface VisualTheme {
  name: string;
  palette: {
    spaceCenter: string;
    spaceEdge: string;
    gold: string;
    goldBright: string;
    cyan: string;
    cyanBright: string;
    /** Translucent "glass" faces of 2.5D solids. */
    glassFace: string;
    starSilver: string;
    text: string;
    textMuted: string;
  };
  lines: {
    /** CSS px. */
    thin: number;
    regular: number;
    /** Dash pattern of hidden back edges. */
    hiddenEdgeDash: readonly number[];
  };
  panel: {
    background: string;
    border: string;
    blurPx: number;
    radiusPx: number;
  };
  space: {
    /** Backing-store scale cap: the backdrop is soft, so more pixels only cost fill rate. */
    maxPixelRatio: number;
    /** How quickly the parallax follows the cursor, 1/s. */
    pointerEasing: number;
    /** Far, middle and near layer, drawn in this order. */
    starLayers: readonly StarLayerStyle[];
    nebulae: readonly NebulaStyle[];
    galaxies: readonly GalaxyStyle[];
    planets: readonly PlanetStyle[];
    comets: CometStyle;
  };
}

const palette: VisualTheme['palette'] = {
  spaceCenter: '#0B192C',
  spaceEdge: '#03070E',
  gold: '#E5B869',
  goldBright: '#FFD98E',
  cyan: '#38BDF8',
  cyanBright: '#00E5FF',
  glassFace: 'rgba(14, 165, 233, 0.14)',
  starSilver: '#DCE9FF',
  text: '#E8EEF7',
  textMuted: '#8FA3BF',
};

export const guildiumTheme: VisualTheme = {
  name: 'GUILDIUM',
  palette,
  lines: {
    thin: 1,
    regular: 1.5,
    hiddenEdgeDash: [5, 4],
  },
  panel: {
    background: 'rgba(7, 17, 32, 0.72)',
    border: '1px solid rgba(229, 184, 105, 0.28)',
    blurPx: 16,
    radiusPx: 14,
  },
  space: {
    maxPixelRatio: 2,
    pointerEasing: 3.5,
    starLayers: [
      {
        density: 2.2,
        maxCount: 900,
        size: [0.3, 0.7],
        alpha: [0.25, 0.7],
        twinkle: 0.35,
        twinkleSpeed: [0.4, 1.4],
        parallax: 4,
        goldShare: 0.15,
        flareShare: 0,
      },
      {
        density: 0.8,
        maxCount: 350,
        size: [0.5, 1.1],
        alpha: [0.4, 0.85],
        twinkle: 0.45,
        twinkleSpeed: [0.6, 2.0],
        parallax: 10,
        goldShare: 0.25,
        flareShare: 0.04,
      },
      {
        density: 0.22,
        maxCount: 120,
        size: [0.9, 1.7],
        alpha: [0.6, 1],
        twinkle: 0.5,
        twinkleSpeed: [0.8, 2.6],
        parallax: 20,
        goldShare: 0.35,
        flareShare: 0.3,
      },
    ],
    nebulae: [
      { x: 0.85, y: 0.2, radius: 0.6, color: palette.cyan, alpha: 0.1 },
      { x: 0.28, y: 0.08, radius: 0.5, color: '#2B4C9B', alpha: 0.12 },
      { x: 0.1, y: 0.86, radius: 0.45, color: palette.gold, alpha: 0.06 },
    ],
    galaxies: [
      {
        x: 0.85,
        y: 0.2,
        radius: 0.24,
        tilt: -0.5,
        flatten: 0.45,
        spinPeriodSec: 300,
        arms: 2,
        coreColor: '#FFE9BF',
        armColor: palette.cyan,
        opacity: 0.55,
        parallax: 3,
      },
      {
        x: 0.1,
        y: 0.86,
        radius: 0.14,
        tilt: 0.7,
        flatten: 0.38,
        spinPeriodSec: -420,
        arms: 2,
        coreColor: palette.goldBright,
        armColor: palette.gold,
        opacity: 0.4,
        parallax: 2,
      },
    ],
    planets: [
      {
        kind: 'ringed_giant',
        x: 0.14,
        y: 0.26,
        radius: 0.055,
        tilt: -0.35,
        parallax: 26,
        line: palette.gold,
        body: '#3A3350',
        shade: '#0A0F1E',
      },
      {
        kind: 'engraved_globe',
        x: 0.88,
        y: 0.7,
        radius: 0.03,
        tilt: 0.4,
        parallax: 30,
        line: palette.cyan,
        body: '#17466E',
        shade: '#050C1A',
      },
    ],
    comets: {
      intervalSec: [12, 25],
      durationSec: [1.4, 2.4],
      speed: [0.35, 0.6],
      length: 0.22,
      headSize: 18,
      opacity: 0.85,
      core: palette.goldBright,
      tailNear: palette.gold,
      tailFar: palette.cyanBright,
    },
  },
};

/** Converts a `#RRGGBB` token to an `rgba()` string with the given opacity. */
export function hexToRgba(hex: string, alpha: number): string {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) {
    throw new Error(`Expected a #RRGGBB colour token, got "${hex}"`);
  }
  const value = parseInt(match[1], 16);
  return `rgba(${value >> 16}, ${(value >> 8) & 0xff}, ${value & 0xff}, ${alpha})`;
}

/** Theme tokens as CSS custom properties, so stylesheets never duplicate the palette. */
export function themeCssVariables(theme: VisualTheme): Record<string, string> {
  return {
    '--gd-space-center': theme.palette.spaceCenter,
    '--gd-space-edge': theme.palette.spaceEdge,
    '--gd-gold': theme.palette.gold,
    '--gd-gold-bright': theme.palette.goldBright,
    '--gd-cyan': theme.palette.cyan,
    '--gd-cyan-bright': theme.palette.cyanBright,
    '--gd-text': theme.palette.text,
    '--gd-text-muted': theme.palette.textMuted,
    '--gd-panel-bg': theme.panel.background,
    '--gd-panel-border': theme.panel.border,
    '--gd-panel-blur': `${theme.panel.blurPx}px`,
    '--gd-panel-radius': `${theme.panel.radiusPx}px`,
  };
}
