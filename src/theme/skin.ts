/**
 * Business Empire — 3D Game Skin  ("skin v1")
 * ────────────────────────────────────────────────────────────────────────────
 * Illustrated town skin: vellum ledgers, carved evergreen frames, and enamel accents.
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
  /** Neutral materials can render clean type without decorative stroke copies. */
  inkStrokeScale?: number;
  /** Drives which semantic ink palette descendants inherit. */
  tone: Tone;
  finish?: 'vellum' | 'carved';
}

const mat = (m: Material) => m;

export const materials = {
  // ── Primary action / headers ────────────────────────────────────────────
  blue: mat({
    face: ['#29667D', '#20546B'],
    edge: '#17465E',
    stroke: '#173D48',
    rim: 'rgba(255,255,255,0.45)',
    gloss: 0.08,
    ink: '#FFFFFF',
    inkStroke: '#123A72',
    tone: 'dark',
  }),

  // ── Panel body on the dark canvas ───────────────────────────────────────
  steel: mat({
    face: ['#344A42', '#263A35'],
    edge: '#182C27',
    stroke: '#12251F',
    rim: 'rgba(255,255,255,0.16)',
    gloss: 0.06,
    ink: '#F4F7F8',
    inkStroke: '#11191E',
    inkStrokeScale: 0,
    tone: 'dark',
    finish: 'carved',
  }),

  // ── Recessed wells, tracks, inset content areas ─────────────────────────
  well: mat({
    face: ['#1B302B', '#263F37'],
    edge: '#567164',
    stroke: '#142820',
    rim: 'rgba(0,0,0,0.18)',
    gloss: 0,
    ink: '#D5DFE5',
    inkStroke: '#11191E',
    inkStrokeScale: 0,
    tone: 'dark',
  }),

  // ── Light modal / dialog body ───────────────────────────────────────────
  paper: mat({
    face: ['#FFF9EA', '#F5ECD6'],
    edge: '#AAB59F',
    stroke: '#7D8D75',
    rim: 'rgba(255,255,255,0.90)',
    gloss: 0.08,
    ink: '#24353F',
    inkStroke: 'rgba(255,255,255,0.85)',
    tone: 'light',
    finish: 'vellum',
  }),

  // ── Light inset inside a paper panel ────────────────────────────────────
  paperWell: mat({
    face: ['#E9E3CF', '#F5F0DE'],
    edge: '#FFFAE9',
    stroke: '#B4BBA1',
    rim: 'rgba(0,0,0,0.06)',
    gloss: 0,
    ink: '#344A57',
    inkStroke: 'rgba(255,255,255,0.85)',
    tone: 'light',
  }),

  // ── Premium / currency / "the good one" ─────────────────────────────────
  gold: mat({
    face: ['#F8CF6C', '#DFA035'],
    edge: '#A46A1C',
    stroke: '#694415',
    rim: 'rgba(255,255,255,0.62)',
    gloss: 0.18,
    ink: '#49300A',
    inkStroke: '#FFF2CE',
    tone: 'light',
  }),

  // ── Confirm / claim / positive ──────────────────────────────────────────
  green: mat({
    face: ['#3C7033', '#31632F'],
    edge: '#2E6231',
    stroke: '#214B28',
    rim: 'rgba(255,255,255,0.50)',
    gloss: 0.14,
    ink: '#FFFFFF',
    inkStroke: '#155009',
    tone: 'dark',
  }),

  // ── Destructive / heat / wanted ─────────────────────────────────────────
  red: mat({
    face: ['#A24635', '#8D352C'],
    edge: '#8D352B',
    stroke: '#632B24',
    rim: 'rgba(255,255,255,0.48)',
    gloss: 0.14,
    ink: '#FFFFFF',
    inkStroke: '#75130E',
    tone: 'dark',
  }),

  // ── Crime / underground ─────────────────────────────────────────────────
  purple: mat({
    face: ['#775382', '#5F3F6C'],
    edge: '#543E60',
    stroke: '#382B43',
    rim: 'rgba(255,255,255,0.45)',
    gloss: 0.14,
    ink: '#FFFFFF',
    inkStroke: '#33107A',
    tone: 'dark',
  }),

  // ── Neutral / cancel / disabled-but-tappable ────────────────────────────
  slate: mat({
    face: ['#4D6372', '#3E5261'],
    edge: '#3A4E5D',
    stroke: '#263A48',
    rim: 'rgba(255,255,255,0.24)',
    gloss: 0.10,
    ink: '#FFFFFF',
    inkStroke: '#33496A',
    tone: 'dark',
  }),

  // ── Locked / unaffordable ───────────────────────────────────────────────
  dim: mat({
    face: ['#4B5962', '#394750'],
    edge: '#293740',
    stroke: '#1D2A32',
    rim: 'rgba(255,255,255,0.10)',
    gloss: 0.04,
    ink: '#B2C0C9',
    inkStroke: '#1A2333',
    inkStrokeScale: 0,
    tone: 'dark',
  }),

  dimLight: mat({
    face: ['#E9EFF2', '#D8E3E8'],
    edge: '#BCCBD2',
    stroke: '#A9BBC4',
    rim: 'rgba(255,255,255,0.70)',
    gloss: 0.03,
    ink: '#536A77',
    inkStroke: 'rgba(255,255,255,0.70)',
    inkStrokeScale: 0,
    tone: 'light',
  }),

  // ── Teal / portfolio ────────────────────────────────────────────────────
  teal: mat({
    face: ['#286D5D', '#1E5C50'],
    edge: '#1D6253',
    stroke: '#194336',
    rim: 'rgba(255,255,255,0.50)',
    gloss: 0.14,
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
    gloss: 0.14,
    ink: '#4B2407',
    inkStroke: '#FFF0D6',
    tone: 'light',
  }),

  // ── Indigo / real estate ────────────────────────────────────────────────
  indigo: mat({
    face: ['#4D57A1', '#3D468A'],
    edge: '#3E45B8',
    stroke: '#1E2470',
    rim: 'rgba(255,255,255,0.46)',
    gloss: 0.14,
    ink: '#FFFFFF',
    inkStroke: '#232878',
    tone: 'dark',
  }),

  // ── Raised panel for the LIGHT theme ────────────────────────────────────
  // On a light canvas, `paper` doesn't separate enough — a near-white face
  // with a strong blue outline is what reads as "raised" against sky blue.
  paperRaised: mat({
    face: ['#FFFCF2', '#FCF5E6'],
    edge: '#CFC4A8',
    stroke: '#B6AD96',
    rim: 'rgba(255,255,255,1)',
    gloss: 0.08,
    ink: '#24353F',
    inkStroke: 'rgba(255,255,255,0.92)',
    tone: 'light',
    finish: 'vellum',
  }),

  // ── Pink / empire ───────────────────────────────────────────────────────
  pink: mat({
    face: ['#FBA6D0', '#EC4899'],
    edge: '#BE2A72',
    stroke: '#6D0F3D',
    rim: 'rgba(255,255,255,0.50)',
    gloss: 0.14,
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
  primary: 'slate', soft: 'slate', muted: 'slate', ambient: 'slate',
  good: 'green', bad: 'red', warn: 'orange', money: 'gold',
};

// ─────────────────────────────────────────────────────────────────────────────
// CANVAS — the app background beneath every panel
// ─────────────────────────────────────────────────────────────────────────────
export interface CanvasSpec {
  /** Vertical gradient stops for the app background. */
  gradient: [string, string, string];
  locations: [number, number, number];
  /** Colour of the directional light across the canvas. */
  glow: string;
  /** Strength of the directional light. */
  glowOpacity: number;
  /** Edge vignette drawn over the gradient (top-down + bottom-up pair). */
  vignette: string;
  /** Backdrop behind modals. */
  scrim: string;
  /** Static micro-grain, kept faint enough to preserve text contrast. */
  textureOpacity: number;
}

/** Graphite canvas for the dark theme. */
export const canvas: CanvasSpec = {
  gradient: ['#293F38', '#1F332D', '#142720'],
  locations: [0, 0.42, 1],
  glow: '#C7E3ED',
  glowOpacity: 0.06,
  vignette: 'rgba(9,16,21,0.24)',
  scrim: 'rgba(9,16,21,0.76)',
  textureOpacity: 0.06,
};

/** Cool porcelain canvas, with enough separation from white panel faces. */
export const canvasLight: CanvasSpec = {
  gradient: ['#F5F1E4', '#ECE7D7', '#DDD7BE'],
  locations: [0, 0.5, 1],
  glow: '#FFFFFF',
  glowOpacity: 0.14,
  vignette: 'rgba(47,79,53,0.09)',
  scrim: 'rgba(24,43,55,0.58)',
  textureOpacity: 0.045,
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
  xs: 2,
  sm: 3,
  md: 3,
  lg: 4,
  xl: 5,
} as const;

/** Outline width in px, per component size. */
export const strokeWidth = {
  xs: 1,
  sm: 1,
  md: 1.25,
  lg: 1.5,
  xl: 2,
} as const;

/** Compact radii for controls and panels; dialogs keep a softer frame. */
export const round = {
  chip: 6,
  btn: 12,
  btnSm: 8,
  panel: 16,
  panelLg: 20,
  well: 11,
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
  display: { fontFamily: 'Nunito_900Black', fontSize: 26, letterSpacing: 0, stroke: 0 },
  /** Panel / modal titles */
  title: { fontFamily: 'Nunito_800ExtraBold', fontSize: 20, letterSpacing: 0, stroke: 0 },
  /** Section headers inside a panel */
  heading: { fontFamily: 'Nunito_800ExtraBold', fontSize: 16, letterSpacing: 0, stroke: 0 },
  /** Button labels */
  button: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, letterSpacing: 0, stroke: 0 },
  buttonSm: { fontFamily: 'Nunito_800ExtraBold', fontSize: 13, letterSpacing: 0, stroke: 0 },
  /** Big numbers — money, counters */
  hero: { fontFamily: 'Nunito_900Black', fontSize: 32, letterSpacing: 0, stroke: 0, fontVariant: tabular },
  value: { fontFamily: 'Nunito_800ExtraBold', fontSize: 18, letterSpacing: 0, stroke: 0, fontVariant: tabular },
  valueSm: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, letterSpacing: 0, stroke: 0, fontVariant: tabular },
  /** Body copy inside light panels — no stroke, it hurts legibility at size */
  body: { fontFamily: 'Nunito_600SemiBold', fontSize: 14, letterSpacing: 0, stroke: 0 },
  bodyBold: { fontFamily: 'Nunito_700Bold', fontSize: 14, letterSpacing: 0, stroke: 0 },
  caption: { fontFamily: 'Nunito_600SemiBold', fontSize: 12, letterSpacing: 0, stroke: 0 },
  /** All-caps micro labels — "CONTRIBUTION REWARDS" */
  label: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0,
    stroke: 0,
  },
  /** Badge counters */
  badge: { fontFamily: 'Nunito_800ExtraBold', fontSize: 11, letterSpacing: 0, stroke: 0, fontVariant: tabular },
} as const;

export type TypeName = keyof typeof type3d;

/** Split a type3d entry into a RN TextStyle + the stroke width. */
export function splitType(name: TypeName): { style: TextStyle; stroke: number } {
  const { stroke, ...style } = type3d[name] as any;
  return { style: style as TextStyle, stroke: stroke ?? 0 };
}

/** The drop shadow that sits under outlined text. */
export const inkShadow = {
  textShadowColor: 'rgba(0,0,0,0.24)',
  textShadowOffset: { width: 0, height: 1 },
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
 * Neutral inks follow the surface tone; accent inks retain their game meaning.
 */
export const inkOnDark = {
  primary: '#FFFFFF',
  soft: '#D1DDE3',
  muted: '#A7B9C4',
  ambient: '#798F9D',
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
  primary: '#24353F',
  soft: '#455F70',
  muted: '#526B7D',
  ambient: '#8EA1B9',
  good: '#0E6E31',
  bad: '#C42B1C',
  warn: '#8A5800',
  money: '#8A5800',
  /** A light halo, not a dark outline — a dark stroke on dark text is mud. */
  stroke: 'rgba(255,255,255,0.90)',
  /** Dark-on-light text does not want an outline by default. */
  strokeScale: 0,
} as const;

export type InkRole = 'primary' | 'soft' | 'muted' | 'ambient' | 'good' | 'bad' | 'warn' | 'money';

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
  ambient: inkOnDark.ambient,
  stroke: inkOnDark.stroke,
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// SHADOWS — cast shadows (separate from the hard `edge` extrusion)
// ─────────────────────────────────────────────────────────────────────────────
export const cast = {
  none: {},
  sm: { shadowColor: '#0C1820', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 3, elevation: 2 },
  md: { shadowColor: '#0C1820', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.10, shadowRadius: 6, elevation: 3 },
  lg: { shadowColor: '#0C1820', shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.14, shadowRadius: 10, elevation: 5 },
} as const;

/** Coloured outer glow, for "ready to claim" states. */
export function glowOf(color: string, intensity = 0.55) {
  return { borderWidth: 1, borderColor: color };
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

/**
 * The city map's ground (grass, roads, trees). A scene palette, not a surface
 * material: the map is painted, and the HUD over it is glass in both themes.
 */
export interface CityGroundPalette {
  grassTop: string; grassBottom: string; light: string; road: string; kerb: string; paving: string;
  shadow: string; treeDark: string; treeLight: string;
}
export const CITY_GROUND: Record<'light' | 'dark', CityGroundPalette> = {
  light: { grassTop: '#7FA45A', grassBottom: '#557A3C', light: '#FFF3C4', road: '#C8B087', kerb: '#B89C70', paving: '#D9C49B',
    shadow: 'rgba(0,0,0,0.18)', treeDark: '#3F6B34', treeLight: '#5C8E45' },
  dark: { grassTop: '#3D5A33', grassBottom: '#243A22', light: '#C9D8FF', road: '#7D7158', kerb: '#665B45', paving: '#8C7F62',
    shadow: 'rgba(0,0,0,0.32)', treeDark: '#21391E', treeLight: '#355A2C' },
};
