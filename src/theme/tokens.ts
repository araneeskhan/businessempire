/**
 * Business Empire — Design Token System v3
 *
 * RULES:
 * 1. Color carries meaning only — never decoration.
 *    Each section has its own accent; use the matching accent.* key.
 * 2. Gold ($FFD700 range) is reserved for currency / achievement display only.
 * 3. Spacing from the 4-pt scale only: 4/8/12/16/20/24/32.
 * 4. Every money/percent/counter value gets fontVariant: ['tabular-nums'].
 * 5. NEVER use 'transparent' with expo-linear-gradient — always 'rgba(0,0,0,0)'.
 */

import type { TextStyle } from 'react-native';

// ─────────────────────────────────────────────────────────────────────────────
// BACKGROUND SURFACES
// ─────────────────────────────────────────────────────────────────────────────
export const surface = {
  bg0:     '#2D3A5C',   // Deep navy app canvas (casual 3D game background)
  bg1:     '#FFFFFF',   // White cards (used in Modals, Overlays)
  bg2:     '#F5F8FB',   // Elevated panels / inset areas inside cards
  bg3:     '#E2E8F0',   // Inputs / inset boxes
  cream:   '#FFF5E4',   // Specific cream/beige for game-feel list cards
  overlay: 'rgba(0,0,0,0.55)',
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// BACKGROUND TOKENS (semantic alias)
// ─────────────────────────────────────────────────────────────────────────────
export const bg = {
  base:          surface.bg0,
  card:          surface.bg1,
  cardCream:     surface.cream,
  cardElevated:  surface.bg2,
  chip:          surface.bg3,
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// TEXT — all values verified ≥ 4.5:1 contrast on bg.card (#13141F)
// ─────────────────────────────────────────────────────────────────────────────
export const text = {
  primary:   '#1E293B',   // Dark slate for white backgrounds
  secondary: '#475569',
  muted:     '#64748B',
  tertiary:  '#94A3B8',
  disabled:  '#CBD5E1',
  inverse:   '#FFFFFF',   // White text on buttons
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// BORDER
// ─────────────────────────────────────────────────────────────────────────────
export const border = {
  subtle:  'rgba(0,0,0,0.06)',
  default: 'rgba(0,0,0,0.12)',
  focus:   'rgba(59,130,246,0.60)',
  active:  'rgba(59,130,246,0.40)',
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// SEMANTIC COLORS — status/meaning only, never decorative
// ─────────────────────────────────────────────────────────────────────────────
export const semantic = {
  positive:     '#4ADE80',
  positiveSoft: 'rgba(74,222,128,0.15)',
  positiveGlow: 'rgba(74,222,128,0.3)',
  success:      '#4ADE80',
  successTint:  'rgba(74,222,128,0.15)',
  successGlow:  'rgba(74,222,128,0.3)',

  negative:     '#F87171',
  negativeSoft: 'rgba(248,113,113,0.15)',
  negativeGlow: 'rgba(248,113,113,0.3)',
  danger:       '#F87171',
  dangerTint:   'rgba(248,113,113,0.15)',
  dangerGlow:   'rgba(248,113,113,0.3)',

  warning:     '#FBBF24',
  warningSoft: 'rgba(251,191,36,0.15)',
  warningGlow: 'rgba(251,191,36,0.3)',
  warningTint: 'rgba(251,191,36,0.15)',

  info:     '#60A5FA',
  infoSoft: 'rgba(96,165,250,0.15)',
  infoGlow: 'rgba(96,165,250,0.3)',
  infoTint: 'rgba(96,165,250,0.15)',
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// SECTION ACCENTS — one accent per tab/section
// main: solid color   soft: 12% alpha bg   gradient: [light, dark] CTA pair
// ─────────────────────────────────────────────────────────────────────────────
export const accent = {
  home: {
    main:     '#60A5FA',
    soft:     'rgba(96,165,250,0.15)',
    glow:     'rgba(96,165,250,0.3)',
    gradient: ['#93C5FD', '#3B82F6'] as [string, string],
  },
  empire: {
    main:     '#F472B6',
    soft:     'rgba(244,114,182,0.15)',
    glow:     'rgba(244,114,182,0.3)',
    gradient: ['#F9A8D4', '#EC4899'] as [string, string],
  },
  portfolio: {
    main:     '#2DD4BF',
    soft:     'rgba(45,212,191,0.15)',
    glow:     'rgba(45,212,191,0.3)',
    gradient: ['#5EEAD4', '#14B8A6'] as [string, string],
  },
  hq: {
    main:     '#3B82F6',
    soft:     'rgba(59,130,246,0.15)',
    glow:     'rgba(59,130,246,0.3)',
    gradient: ['#60A5FA', '#2563EB'] as [string, string],
  },
  crime: {
    main:     '#F87171',
    soft:     'rgba(248,113,113,0.15)',
    glow:     'rgba(248,113,113,0.3)',
    gradient: ['#FCA5A5', '#EF4444'] as [string, string],
  },
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// GOLD — currency / achievement display only
// ─────────────────────────────────────────────────────────────────────────────
export const gold = {
  base:     '#F59E0B',
  bright:   '#FBBF24',
  soft:     'rgba(245,158,11,0.12)',
  tint:     'rgba(245,158,11,0.12)',  // legacy alias for gold.soft
  glow:     'rgba(245,158,11,0.22)',
  gradient: ['#FBBF24', '#D97706'] as [string, string],
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// SPACING — 4-pt scale only. No magic numbers anywhere.
// ─────────────────────────────────────────────────────────────────────────────
export const space = {
  xs:  4,
  sm:  8,
  md:  12,
  base: 16,
  lg:  20,
  xl:  24,
  xxl: 32,
  // legacy numeric keys (used by pre-v3 components)
  1:  4,
  2:  8,
  3:  12,
  4:  16,
  5:  20,
  6:  24,
  8:  32,
  12: 48,
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// RADIUS — only these four values allowed
// ─────────────────────────────────────────────────────────────────────────────
export const radius = {
  sm:   8,
  md:   12,
  lg:   16,
  pill: 999,
  // legacy aliases
  xl:   24,
  full: 9999,
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// FONT FAMILY — Fredoka (chunky, bold, casual game style)
// ─────────────────────────────────────────────────────────────────────────────
export const fontFamily = {
  regular:    'Fredoka_400Regular',
  medium:     'Fredoka_500Medium',
  semiBold:   'Fredoka_600SemiBold',
  bold:       'Fredoka_700Bold',
  extraBold:  'Fredoka_700Bold', // Fredoka has no 800/900 weight, mapping to Bold
  black:      'Fredoka_700Bold', // Mapping black to bold
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// TYPOGRAPHY — exactly 6 semantic styles
// All numeric displays MUST use fontVariant: ['tabular-nums'] to prevent jitter
// ─────────────────────────────────────────────────────────────────────────────
export const typography = {
  label: {
    fontSize: 11,
    fontFamily: fontFamily.bold,
    fontWeight: '700' as const,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.8,
    color: text.muted,
  } satisfies TextStyle,

  caption: {
    fontSize: 12,
    fontFamily: fontFamily.regular,
    fontWeight: '400' as const,
    color: text.secondary,
  } satisfies TextStyle,

  body: {
    fontSize: 14,
    fontFamily: fontFamily.regular,
    fontWeight: '400' as const,
    color: text.primary,
  } satisfies TextStyle,

  emphasized: {
    fontSize: 15,
    fontFamily: fontFamily.semiBold,
    fontWeight: '600' as const,
    color: text.primary,
  } satisfies TextStyle,

  title: {
    fontSize: 20,
    fontFamily: fontFamily.bold,
    fontWeight: '700' as const,
    color: text.primary,
  } satisfies TextStyle,

  heroNumber: {
    fontSize: 30,
    fontFamily: fontFamily.extraBold,
    fontWeight: '700' as const,
    color: text.primary,
    fontVariant: ['tabular-nums'] as ['tabular-nums'],
  } satisfies TextStyle,
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// ELEVATION
// ─────────────────────────────────────────────────────────────────────────────
export const elevation = {
  e0: {},
  e1: { shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.20, shadowRadius: 4,  elevation: 2  },
  e2: { shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.28, shadowRadius: 12, elevation: 6  },
  e3: { shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.40, shadowRadius: 24, elevation: 12 },
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// GRADIENTS
// ─────────────────────────────────────────────────────────────────────────────
export const gradients = {
  brand:       ['#60A5FA', '#3B82F6'] as [string, string],
  brandSoft:   ['rgba(96,165,250,0.18)', 'rgba(96,165,250,0.04)'] as [string, string],
  card:        [surface.bg1, surface.bg2] as [string, string],
  warningSoft: ['rgba(251,191,36,0.16)', 'rgba(251,191,36,0.04)'] as [string, string],
  dangerSoft:  ['rgba(248,113,113,0.16)',  'rgba(248,113,113,0.04)'] as [string, string],
  successSoft: ['rgba(74,222,128,0.16)', 'rgba(74,222,128,0.04)'] as [string, string],
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// NUMBER FORMATTING — single source of truth
// ─────────────────────────────────────────────────────────────────────────────
const TIERS = [
  { threshold: 1e33, suffix: 'Dc' },
  { threshold: 1e30, suffix: 'No' },
  { threshold: 1e27, suffix: 'Oc' },
  { threshold: 1e24, suffix: 'Sp' },
  { threshold: 1e21, suffix: 'Sx' },
  { threshold: 1e18, suffix: 'Qi' },
  { threshold: 1e15, suffix: 'Qa' },
  { threshold: 1e12, suffix: 'T'  },
  { threshold: 1e9,  suffix: 'B'  },
  { threshold: 1e6,  suffix: 'M'  },
  { threshold: 1e3,  suffix: 'K'  },
];

export function fmt(amount: number, opts?: { noPrefix?: boolean; forceDecimals?: number }): string {
  const prefix = opts?.noPrefix ? '' : '$';
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1e36) return `${sign}${prefix}${abs.toExponential(2)}`;
  for (const { threshold, suffix } of TIERS) {
    if (abs >= threshold) {
      const val = abs / threshold;
      const decimals = opts?.forceDecimals ?? (val < 100 ? 1 : 0);
      return `${sign}${prefix}${val.toFixed(decimals)}${suffix}`;
    }
  }
  if (abs < 1) return `${sign}${prefix}${abs.toFixed(2)}`;
  return `${sign}${prefix}${Math.round(abs).toLocaleString()}`;
}

export function fmtDelta(amount: number): string {
  const abs = fmt(Math.abs(amount));
  return amount >= 0 ? `+${abs}` : `-${abs.slice(1)}`;
}

export function fmtIPS(ips: number): string {
  return `+${fmt(ips)}/s`;
}

export function fmtPct(value: number): string {
  return `${value.toFixed(1)}%`;
}

export function fmtMult(value: number): string {
  return `×${value.toFixed(2)}`;
}

export function fmtTime(ms: number): string {
  const s = Math.ceil(ms / 1000);
  if (s <= 0)    return '0s';
  if (s < 60)    return `${s}s`;
  if (s < 3600)  return `${Math.floor(s / 60)}m ${s % 60}s`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
  return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`;
}

// ─────────────────────────────────────────────────────────────────────────────
// LEGACY BRIDGE — keeps existing screens from breaking. New code imports directly.
// ─────────────────────────────────────────────────────────────────────────────
export const brand = {
  50:   '#F5F3FF',
  100:  '#EDE9FE',
  300:  '#C4B5FD',
  500:  '#7C3AED',
  700:  '#5B21B6',
  900:  '#2E1065',
  glow: 'rgba(124,58,237,0.24)',
  tint: 'rgba(124,58,237,0.12)',
} as const;

export const colors = {
  background:    surface.bg0,
  bgDeep:        '#060609',
  surface:       surface.bg1,
  card:          surface.bg2,
  cardGlass:     surface.bg2,
  overlay:       surface.overlay,
  border:        border.subtle,
  borderBright:  border.active,
  borderGold:    gold.glow,
  primary:       brand[500],
  primaryDark:   brand[700],
  primaryLight:  brand[300],
  primaryGlow:   brand.glow,
  accent:        brand[500],
  accentDark:    brand[700],
  accentGlow:    brand.glow,
  gold:          gold.base,
  goldDark:      '#D97706',
  goldGlow:      gold.glow,
  neonPink:      semantic.negative,
  neonBlue:      semantic.info,
  neonGreen:     semantic.positive,
  success:       semantic.positive,
  successDim:    semantic.positiveSoft,
  danger:        semantic.negative,
  dangerDim:     semantic.negativeSoft,
  warning:       semantic.warning,
  warningDim:    semantic.warningSoft,
  text:          text.primary,
  textSecondary: text.secondary,
  textMuted:     text.muted,
  trackBg:       'rgba(0,0,0,0.30)',
  innerBox:      'rgba(0,0,0,0.22)',
  innerBorder:   border.default,
  info:          semantic.info,
} as const;

export const spacing = {
  xs:  space.xs,
  sm:  space.sm,
  md:  space.base,
  lg:  space.xl,
  xl:  space.xxl,
  xxl: 48,
} as const;

export const fontSize = {
  xs: 13,
  sm: 15,
  md: 16,
  lg: 24,
  xl: 28,
  xxl: 32,
} as const;

export const borderRadius = {
  sm:   radius.sm,
  md:   radius.lg,
  lg:   20,
  xl:   24,
  full: radius.pill,
} as const;

export const type = {
  display: 32,
  h1:  24, h2: 20, h3: 16,
  body: 15, caption: 13, micro: 11,
  w400: '400' as const, w500: '500' as const, w600: '600' as const,
  w700: '700' as const, w900: '900' as const,
  tabular: ['tabular-nums'] as const,
} as const;

export const glow = {
  brand:   { shadowColor: brand[500],      shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.30, shadowRadius: 16, elevation: 8 },
  success: { shadowColor: semantic.positive, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.28, shadowRadius: 14, elevation: 7 },
  danger:  { shadowColor: semantic.negative, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.28, shadowRadius: 14, elevation: 7 },
  warning: { shadowColor: semantic.warning, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.28, shadowRadius: 14, elevation: 7 },
  gold:    { shadowColor: gold.base,        shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.30, shadowRadius: 16, elevation: 8 },
} as const;

export { glow as glowStyles };
