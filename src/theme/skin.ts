/**
 * Business Empire — 3D Game Skin  ("skin v1")
 * ────────────────────────────────────────────────────────────────────────────
 * The visual language for the chunky, glossy, extruded casual-game look.
 *
 * This file is PURELY presentational. It sits alongside `tokens.ts` (which stays
 * the source of truth for spacing / semantics / number formatting) and adds the
 * one thing tokens.ts has no vocabulary for: MATERIALS.
 *
 * ── The core idea ──────────────────────────────────────────────────────────
 * Every 3D surface in the reference art is the same 5-layer sandwich:
 *
 *      ┌─ stroke ──────────────────┐   2px dark outline, same hue family
 *      │ ┌─ gloss ──────────────┐  │   white → transparent, top ~50%
 *      │ │  face (gradient)     │  │   light top → dark bottom
 *      │ └──────────────────────┘  │
 *      │   edge                    │   HARD (no blur) extrusion, darker hue
 *      └───────────────────────────┘
 *
 * A `Material` describes exactly that. Never hand-roll colours in a component —
 * pick a material, and the primitives in `components/ui3d/` do the rest.
 *
 * ── Rules ──────────────────────────────────────────────────────────────────
 * 1. The extrusion (`edge`) is ALWAYS a darker shade of the face's own hue.
 *    Never a neutral navy. This is the #1 thing that separates "3D" from "flat
 *    with a border".
 * 2. `stroke` is a near-black version of the hue, not pure black.
 * 3. Text on a coloured material is white + dark stroke + drop shadow. Always.
 * 4. Depth is a physical constant per size — see `depth`. Pressing a button
 *    translates the face down by exactly `depth`, never scales it.
 * 5. NEVER use 'transparent' with expo-linear-gradient — use 'rgba(0,0,0,0)'.
 */

import type { TextStyle } from 'react-native';

// ─────────────────────────────────────────────────────────────────────────────
// MATERIAL
// ─────────────────────────────────────────────────────────────────────────────
/**
 * Which ink palette reads on this surface.
 *   'dark'  → the surface is dark/saturated, so text must be LIGHT
 *   'light' → the surface is pale, so text must be DARK
 *
 * Every primitive publishes its material through SurfaceContext, and <T3D>
 * resolves its colour from it. That makes "white text on a white panel" or
 * "green text on green" structurally impossible rather than a review item.
 */
export type Tone = 'dark' | 'light';

export interface Material {
  /** Face gradient, top → bottom. */
  face: [string, string];
  /** Hard extrusion beneath the face. Darker shade of the same hue. */
  edge: string;
  /** Outline around the whole silhouette. Near-black version of the hue. */
  stroke: string;
  /** Inner hairline along the top of the face — the "lit edge". */
  rim: string;
  /** Strength of the white gloss sweep over the top half. 0 disables it. */
  gloss: number;
  /** Foreground colour for text/icons sitting on this material. */
  ink: string;
  /** Stroke colour for outlined text sitting on this material. */
  inkStroke: string;
  /** Drives which semantic ink palette descendants inherit. */
  tone: Tone;
}

const mat = (m: Material) => m;

export const materials = {
  // ── Primary action / headers ────────────────────────────────────────────
  blue: mat({
    face: ['#5FA8F5', '#2F79D8'],
    edge: '#1D57A8',
    stroke: '#12386E',
    rim: 'rgba(255,255,255,0.45)',
    gloss: 0.34,
    ink: '#FFFFFF',
    inkStroke: '#123A72',
    tone: 'dark',
  }),

  // ── Panel body on the dark canvas ───────────────────────────────────────
  steel: mat({
    face: ['#557EBE', '#33507F'],
    edge: '#24395E',
    stroke: '#131F38',
    rim: 'rgba(255,255,255,0.26)',
    gloss: 0.16,
    ink: '#FFFFFF',
    inkStroke: '#16294A',
    tone: 'dark',
  }),

  // ── Recessed wells, tracks, inset content areas ─────────────────────────
  well: mat({
    face: ['#22334F', '#2B3F60'], // NOTE: inverted (dark top) — reads as carved-in
    edge: '#4E6E9E',
    stroke: '#15243C',
    rim: 'rgba(0,0,0,0.35)',
    gloss: 0,
    ink: '#C8DBF2',
    inkStroke: '#0E1B30',
    tone: 'dark',
  }),

  // ── Light modal / dialog body ───────────────────────────────────────────
  paper: mat({
    face: ['#E4EFFA', '#C2D8ED'],
    edge: '#9DBAD8',
    stroke: '#3F6799',
    rim: 'rgba(255,255,255,0.90)',
    gloss: 0.20,
    ink: '#1E3153',
    inkStroke: 'rgba(255,255,255,0.85)',
    tone: 'light',
  }),

  // ── Light inset inside a paper panel ────────────────────────────────────
  paperWell: mat({
    face: ['#CBDCEE', '#E6F0FA'],
    edge: '#FFFFFF',
    stroke: '#9BB8D8',
    rim: 'rgba(0,0,0,0.10)',
    gloss: 0,
    ink: '#28405F',
    inkStroke: 'rgba(255,255,255,0.85)',
    tone: 'light',
  }),

  // ── Premium / currency / "the good one" ─────────────────────────────────
  gold: mat({
    face: ['#FFD771', '#F0A81F'],
    edge: '#C67A0C',
    stroke: '#7A4405',
    rim: 'rgba(255,255,255,0.62)',
    gloss: 0.40,
    ink: '#FFFFFF',
    inkStroke: '#8A4E06',
    tone: 'dark',
  }),

  // ── Confirm / claim / positive ──────────────────────────────────────────
  green: mat({
    face: ['#7EDC55', '#3FA524'],
    edge: '#2A7A17',
    stroke: '#13470A',
    rim: 'rgba(255,255,255,0.50)',
    gloss: 0.34,
    ink: '#FFFFFF',
    inkStroke: '#155009',
    tone: 'dark',
  }),

  // ── Destructive / heat / wanted ─────────────────────────────────────────
  red: mat({
    face: ['#FF7C6E', '#E23B2E'],
    edge: '#B3231A',
    stroke: '#6E110C',
    rim: 'rgba(255,255,255,0.48)',
    gloss: 0.32,
    ink: '#FFFFFF',
    inkStroke: '#75130E',
    tone: 'dark',
  }),

  // ── Crime / underground ─────────────────────────────────────────────────
  purple: mat({
    face: ['#B98CF7', '#7C3AED'],
    edge: '#5B21B6',
    stroke: '#2F0C69',
    rim: 'rgba(255,255,255,0.45)',
    gloss: 0.32,
    ink: '#FFFFFF',
    inkStroke: '#33107A',
    tone: 'dark',
  }),

  // ── Neutral / cancel / disabled-but-tappable ────────────────────────────
  slate: mat({
    face: ['#A8BBD2', '#7A93B2'],
    edge: '#5D7593',
    stroke: '#2E4462',
    rim: 'rgba(255,255,255,0.42)',
    gloss: 0.24,
    ink: '#FFFFFF',
    inkStroke: '#33496A',
    tone: 'dark',
  }),

  // ── Locked / unaffordable ───────────────────────────────────────────────
  dim: mat({
    face: ['#54637E', '#3E4C63'],
    edge: '#2E3A4D',
    stroke: '#1A2333',
    rim: 'rgba(255,255,255,0.14)',
    gloss: 0.08,
    ink: '#95A6BF',
    inkStroke: '#1A2333',
    tone: 'dark',
  }),

  // ── Teal / portfolio ────────────────────────────────────────────────────
  teal: mat({
    face: ['#5EEAD4', '#14B8A6'],
    edge: '#0D8478',
    stroke: '#053F39',
    rim: 'rgba(255,255,255,0.50)',
    gloss: 0.32,
    ink: '#FFFFFF',
    inkStroke: '#064B43',
    tone: 'dark',
  }),

  // ── Amber / auctions, live events ───────────────────────────────────────
  orange: mat({
    face: ['#FFB067', '#F2761B'],
    edge: '#C25708',
    stroke: '#7A3403',
    rim: 'rgba(255,255,255,0.52)',
    gloss: 0.34,
    ink: '#FFFFFF',
    inkStroke: '#7E3704',
    tone: 'dark',
  }),

  // ── Indigo / real estate ────────────────────────────────────────────────
  indigo: mat({
    face: ['#909CFF', '#5B63E8'],
    edge: '#3E45B8',
    stroke: '#1E2470',
    rim: 'rgba(255,255,255,0.46)',
    gloss: 0.32,
    ink: '#FFFFFF',
    inkStroke: '#232878',
    tone: 'dark',
  }),

  // ── Raised panel for the LIGHT theme ────────────────────────────────────
  // On a light canvas, `paper` doesn't separate enough — a near-white face
  // with a strong blue outline is what reads as "raised" against sky blue.
  paperRaised: mat({
    face: ['#FFFFFF', '#DCE9F7'],
    edge: '#A9C4E0',
    stroke: '#3A628F',
    rim: 'rgba(255,255,255,1)',
    gloss: 0.26,
    ink: '#1E3153',
    inkStroke: 'rgba(255,255,255,0.92)',
    tone: 'light',
  }),

  // ── Pink / empire ───────────────────────────────────────────────────────
  pink: mat({
    face: ['#FBA6D0', '#EC4899'],
    edge: '#BE2A72',
    stroke: '#6D0F3D',
    rim: 'rgba(255,255,255,0.50)',
    gloss: 0.32,
    ink: '#FFFFFF',
    inkStroke: '#7A1244',
    tone: 'dark',
  }),
} as const;

export type MaterialName = keyof typeof materials;

/** Resolve a material by name, or pass a custom one straight through. */
export function resolveMaterial(m: MaterialName | Material): Material {
  return typeof m === 'string' ? materials[m] : m;
}

/**
 * Map an arbitrary colour to the nearest material.
 *
 * The pre-skin screens pass raw hex accents around (`accentColor`, `color`,
 * per-card identity colours from game data). Rather than hunt down every one,
 * the compatibility wrappers in `components/ui/` funnel them through here so a
 * red accent becomes the red material, a teal accent the teal material, and so
 * on. New code should name a material directly and never call this.
 */
export function materialForColor(color?: string | null, fallback: MaterialName = 'blue'): MaterialName {
  if (!color) return fallback;

  const hex = color.trim().replace('#', '');
  if (hex.length < 6) return fallback;

  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  if ([r, g, b].some(Number.isNaN)) return fallback;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const lightness = (max + min) / 2;

  // Near-greys carry no hue signal — decide on lightness alone.
  if (delta < 0.10) return lightness < 0.30 ? 'dim' : 'slate';

  let hue: number;
  if (max === r)      hue = ((g - b) / delta) % 6;
  else if (max === g) hue = (b - r) / delta + 2;
  else                hue = (r - g) / delta + 4;
  hue = (hue * 60 + 360) % 360;

  if (hue < 15)  return 'red';
  if (hue < 45)  return 'orange';
  if (hue < 70)  return 'gold';
  if (hue < 160) return 'green';
  if (hue < 195) return 'teal';
  if (hue < 240) return 'blue';
  if (hue < 270) return 'indigo';
  if (hue < 320) return 'purple';
  return 'pink';
}

/**
 * The material an `Icon3D` should wear so it reads ON a given surface.
 *
 * ⚠️ `T3D` flips its own ink off `SurfaceProvider`; **`Icon3D` does not.** A
 * `paper` glyph reads on a purple header band and vanishes on a gold one, which
 * is the trap the Profile ID card's `avMat.tone === 'light'` line documents.
 * Three files had each grown their own private copy of this two-line function
 * (FloorTab, StashTab, SeasonCard) — it lives here now, beside the material
 * table it reads.
 */
export function glyphOn(m: MaterialName | Material): MaterialName {
  return resolveMaterial(m).tone === 'light' ? 'steel' : 'paper';
}

/**
 * The material an icon wears so it AGREES with the number it sits beside.
 *
 * The neutral inks all map to `slate` on purpose: an icon is never the thing
 * that carries "primary vs muted" — the text does that — so a neutral mark just
 * needs to be legible in both themes. The semantic inks map to their own accent
 * so a red figure never gets a blue mark.
 */
export const INK_MATERIAL: Record<InkRole, MaterialName> = {
  primary: 'slate', soft: 'slate', muted: 'slate',
  good: 'green', bad: 'red', warn: 'orange', money: 'gold',
};

// ─────────────────────────────────────────────────────────────────────────────
// CANVAS — the app background beneath every panel
// ─────────────────────────────────────────────────────────────────────────────
export interface CanvasSpec {
  /** Vertical gradient stops for the app background. */
  gradient: [string, string, string];
  locations: [number, number, number];
  /** Colour of the radial key light high on the screen. */
  glow: string;
  /** Peak opacity of that key light at its centre. */
  glowOpacity: number;
  /** Edge vignette drawn over the gradient (top-down + bottom-up pair). */
  vignette: string;
  /** Backdrop behind modals. */
  scrim: string;
}

/**
 * Deep navy. The default.
 *
 * The top stop is deliberately much lighter than the bottom — the wide
 * light-to-dark falloff is what makes panels feel lit rather than pasted on.
 */
export const canvas: CanvasSpec = {
  gradient: ['#3A5A8C', '#1C2E4D', '#0A1220'],
  locations: [0, 0.42, 1],
  glow: '#6FA8E8',
  glowOpacity: 0.30,
  vignette: 'rgba(4,9,18,0.62)',
  scrim: 'rgba(6,12,24,0.74)',
};

/**
 * Sky blue. Panels go near-white on top of it.
 *
 * Note this is a MEDIUM blue, not near-white — in this art style the canvas is
 * normally a rendered scene, and panels are the light element. A pale canvas
 * under pale panels loses all separation and the extrusions stop reading.
 */
export const canvasLight: CanvasSpec = {
  gradient: ['#C6DEF6', '#8DB3DD', '#5E88BC'],
  locations: [0, 0.5, 1],
  glow: '#FFFFFF',
  glowOpacity: 0.42,
  vignette: 'rgba(34,62,102,0.30)',
  scrim: 'rgba(28,50,84,0.58)',
};

// ─────────────────────────────────────────────────────────────────────────────
// THEMES — which material fills each structural role
// ─────────────────────────────────────────────────────────────────────────────
export interface SkinTheme {
  name: 'dark' | 'light';
  canvas: CanvasSpec;
  /** Default <Panel> body. */
  panel: MaterialName;
  /** Default <Well>. */
  well: MaterialName;
  /** The bottom tab bar's surface. */
  bar: MaterialName;
}

export const themes: Record<'dark' | 'light', SkinTheme> = {
  dark: { name: 'dark', canvas, panel: 'steel', well: 'well', bar: 'steel' },
  light: { name: 'light', canvas: canvasLight, panel: 'paperRaised', well: 'paperWell', bar: 'paperRaised' },
};

// ─────────────────────────────────────────────────────────────────────────────
// GEOMETRY — the physical constants of the style
// ─────────────────────────────────────────────────────────────────────────────

/** Extrusion depth in px, per component size. */
export const depth = {
  xs: 3,
  sm: 4,
  md: 5,
  lg: 6,
  xl: 7,
} as const;

/** Outline width in px, per component size. */
export const strokeWidth = {
  xs: 1.5,
  sm: 2,
  md: 2,
  lg: 2.5,
  xl: 3,
} as const;

/** Corner radii. Chunkier than a typical app — that's the point. */
export const round = {
  chip: 10,
  btn: 16,
  btnSm: 12,
  panel: 20,
  panelLg: 26,
  well: 14,
  pill: 999,
  circle: 999,
} as const;

/** Height of the tappable face (excludes the extrusion). */
export const controlHeight = {
  xs: 30,
  sm: 38,
  md: 48,
  lg: 56,
  xl: 64,
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// TYPOGRAPHY — chunky rounded, always outlined on coloured surfaces
// ─────────────────────────────────────────────────────────────────────────────
export const face = {
  regular: 'Fredoka_400Regular',
  medium: 'Fredoka_500Medium',
  semiBold: 'Fredoka_600SemiBold',
  bold: 'Fredoka_700Bold',
} as const;

const tabular = ['tabular-nums'] as ['tabular-nums'];

/**
 * Type ramp. `stroke` is consumed by <T3D>/<OutlinedText> — it is NOT a
 * React Native style property, so these objects are split at the call site.
 */
export const type3d = {
  /** Screen titles — "Alliance", "Welcome Back" */
  display: { fontFamily: face.bold, fontSize: 26, letterSpacing: 0.4, stroke: 2.5 },
  /** Panel / modal titles */
  title: { fontFamily: face.bold, fontSize: 20, letterSpacing: 0.3, stroke: 2 },
  /** Section headers inside a panel */
  heading: { fontFamily: face.bold, fontSize: 16, letterSpacing: 0.2, stroke: 1.5 },
  /** Button labels */
  button: { fontFamily: face.bold, fontSize: 16, letterSpacing: 0.5, stroke: 1.5 },
  buttonSm: { fontFamily: face.bold, fontSize: 13, letterSpacing: 0.4, stroke: 0 },
  /** Big numbers — money, counters */
  hero: { fontFamily: face.bold, fontSize: 32, letterSpacing: 0, stroke: 2.5, fontVariant: tabular },
  value: { fontFamily: face.bold, fontSize: 18, letterSpacing: 0, stroke: 1.5, fontVariant: tabular },
  valueSm: { fontFamily: face.bold, fontSize: 14, letterSpacing: 0, stroke: 0, fontVariant: tabular },
  /** Body copy inside light panels — no stroke, it hurts legibility at size */
  body: { fontFamily: face.medium, fontSize: 14, letterSpacing: 0, stroke: 0 },
  bodyBold: { fontFamily: face.semiBold, fontSize: 14, letterSpacing: 0, stroke: 0 },
  caption: { fontFamily: face.medium, fontSize: 12, letterSpacing: 0.1, stroke: 0 },
  /** All-caps micro labels — "CONTRIBUTION REWARDS" */
  label: {
    fontFamily: face.bold,
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase' as const,
    stroke: 0,
  },
  /** Badge counters */
  badge: { fontFamily: face.bold, fontSize: 11, letterSpacing: 0, stroke: 0, fontVariant: tabular },
} as const;

export type TypeName = keyof typeof type3d;

/** Split a type3d entry into a RN TextStyle + the stroke width. */
export function splitType(name: TypeName): { style: TextStyle; stroke: number } {
  const { stroke, ...style } = type3d[name] as any;
  return { style: style as TextStyle, stroke: stroke ?? 0 };
}

/** The drop shadow that sits under outlined text. */
export const inkShadow = {
  textShadowColor: 'rgba(0,0,0,0.38)',
  textShadowOffset: { width: 0, height: 2 },
  textShadowRadius: 0,
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// INK — text colours for use on the dark canvas / inside panels
// ─────────────────────────────────────────────────────────────────────────────
/**
 * Two complete ink palettes — one per tone. Same semantic keys in both, so a
 * component can say `role="good"` and get a green that is actually legible on
 * whichever surface it landed on. Never reach for a raw hex in a screen.
 *
 * Contrast checked against the surfaces each palette is used on:
 *   onDark  vs steel #3A5686 — primary 8.9:1, soft 5.4:1, muted 3.6:1(large),
 *                              good 5.9:1, bad 4.3:1(large), money 6.5:1
 *   onLight vs paperRaised #DCE9F7 — primary 11.2:1, soft 4.9:1, muted 4.5:1,
 *                              good 5.1:1, bad 4.6:1, money 4.9:1
 */
export const inkOnDark = {
  primary: '#FFFFFF',
  soft: '#BBD0EA',
  muted: '#8AA3C4',
  good: '#5EE07A',
  bad: '#FF7A6B',
  warn: '#FFD24A',
  money: '#FFD24A',
  /** Outline colour for stroked text. */
  stroke: '#12233D',
  /** Multiplier on the type ramp's stroke width. */
  strokeScale: 1,
} as const;

export const inkOnLight = {
  primary: '#1E3153',
  soft: '#4A6488',
  // Darkened from the original #7C93B0 / #12833B / #A56A00: those cleared 4.5:1
  // on `paper` (#C2D8ED) but only managed ~3.4–3.9:1 on the brighter
  // `paperRaised` (#DCE9F7) that the light theme uses for panels.
  muted: '#56698A',
  good: '#0E6E31',
  bad: '#C42B1C',
  warn: '#8A5800',
  money: '#8A5800',
  /** A light halo, not a dark outline — a dark stroke on dark text is mud. */
  stroke: 'rgba(255,255,255,0.90)',
  /** Dark-on-light text does not want an outline by default. */
  strokeScale: 0,
} as const;

export type InkRole = 'primary' | 'soft' | 'muted' | 'good' | 'bad' | 'warn' | 'money';

export function inkFor(tone: Tone) {
  return tone === 'light' ? inkOnLight : inkOnDark;
}

/**
 * Legacy flat palette. Prefer `role` on <T3D>, which picks the right value for
 * the surface automatically.
 */
export const ink = {
  onDark: inkOnDark.primary,
  onDarkSoft: inkOnDark.soft,
  onDarkMuted: inkOnDark.muted,
  onLight: inkOnLight.primary,
  onLightSoft: inkOnLight.soft,
  onLightMuted: inkOnLight.muted,
  good: inkOnDark.good,
  bad: inkOnDark.bad,
  warn: inkOnDark.warn,
  money: inkOnDark.money,
  stroke: inkOnDark.stroke,
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// SHADOWS — cast shadows (separate from the hard `edge` extrusion)
// ─────────────────────────────────────────────────────────────────────────────
export const cast = {
  none: {},
  sm: {
    shadowColor: '#050C18',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.30,
    shadowRadius: 5,
    elevation: 4,
  },
  md: {
    shadowColor: '#050C18',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.36,
    shadowRadius: 12,
    elevation: 9,
  },
  lg: {
    shadowColor: '#050C18',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.46,
    shadowRadius: 24,
    elevation: 18,
  },
} as const;

/** Coloured outer glow, for "ready to claim" states. */
export function glowOf(color: string, intensity = 0.55) {
  return {
    shadowColor: color,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: intensity,
    shadowRadius: 14,
    elevation: 10,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// MOTION — press physics
// ─────────────────────────────────────────────────────────────────────────────
export const press = {
  /** Fast, no bounce on the way down. */
  down: { damping: 26, stiffness: 700, mass: 0.6 },
  /** Slight overshoot on release — the "pop". */
  up: { damping: 12, stiffness: 420, mass: 0.7 },
} as const;

/**
 * Delay (ms) before a Pressable's press-in visual fires, passed as
 * `unstable_pressDelay`. Without this, dragging a finger across a card while
 * flinging a ScrollView triggers the press-down animation on every card the
 * finger crosses, which reads as animation jank during scroll. RN's own
 * scroll-responder heuristic resolves scroll-vs-tap within roughly this
 * window, so waiting this long before animating means a real scroll never
 * shows a false press.
 */
export const PRESS_DELAY_MS = 80;

export const skin = {
  materials,
  canvas,
  depth,
  strokeWidth,
  round,
  controlHeight,
  type3d,
  inkShadow,
  ink,
  cast,
  press,
  face,
} as const;

export default skin;
