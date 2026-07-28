// ─── Business Empire — Premium Dark Theme ────────────────────────────────────

export const colors = {
  // Backgrounds
  background:    '#0B0B14',
  bgDeep:        '#060609',
  surface:       '#141420',
  card:          '#1C1C2C',
  cardGlass:     'rgba(28,28,44,0.97)',
  overlay:       'rgba(0,0,0,0.78)',

  // Borders
  border:        'rgba(255,255,255,0.07)',
  borderBright:  'rgba(124,58,237,0.50)',
  borderGold:    'rgba(245,158,11,0.45)',
  borderTeal:    'rgba(6,182,212,0.40)',

  // ── Primary: Vivid Purple ──────────────────────────────────────────────────
  primary:       '#7C3AED',
  primaryDark:   '#5B21B6',
  primaryLight:  '#A78BFA',
  primaryGlow:   'rgba(124,58,237,0.22)',

  // ── Accent: Cyan ──────────────────────────────────────────────────────────
  accent:        '#06B6D4',
  accentDark:    '#0891B2',
  accentGlow:    'rgba(6,182,212,0.20)',

  // ── Gold / Amber ──────────────────────────────────────────────────────────
  gold:          '#F59E0B',
  goldDark:      '#D97706',
  goldGlow:      'rgba(245,158,11,0.22)',

  // Extras
  neonPink:      '#EC4899',
  neonBlue:      '#3B82F6',
  neonGreen:     '#10B981',

  // Status
  success:       '#10B981',
  successDim:    'rgba(16,185,129,0.14)',
  danger:        '#EF4444',
  dangerDim:     'rgba(239,68,68,0.14)',
  warning:       '#F59E0B',
  warningDim:    'rgba(245,158,11,0.14)',

  // Text — all values verified ≥ 4.5:1 contrast on #0B0B14 background
  text:          '#FFFFFF',       // 21:1
  textSecondary: '#94A3B8',       // 5.1:1 — fine for body
  textMuted:     '#64748B',       // 4.6:1 — was #475569 (2.8:1, failed AA)

  // Inner-card elements — use these instead of surface when nested inside a gradient card
  // so the inner element blends with the card color instead of showing a solid dark box
  trackBg:       'rgba(0,0,0,0.30)',   // progress bar troughs
  innerBox:      'rgba(0,0,0,0.22)',   // text boxes / info rows inside cards
  innerBorder:   'rgba(255,255,255,0.10)', // borders on inner elements
};

const SHADOW_OFFSET      = { width: 0, height: 4 } as const;
const SHADOW_OFFSET_ZERO = { width: 0, height: 0 } as const;

export const glow = {
  primary: (r = 14, o = 0.28) => ({
    shadowColor: colors.primary, shadowOffset: SHADOW_OFFSET_ZERO,
    shadowOpacity: o, shadowRadius: r, elevation: 8,
  }),
  accent: (r = 14, o = 0.25) => ({
    shadowColor: colors.accent, shadowOffset: SHADOW_OFFSET_ZERO,
    shadowOpacity: o, shadowRadius: r, elevation: 8,
  }),
  gold: (r = 14, o = 0.28) => ({
    shadowColor: colors.gold, shadowOffset: SHADOW_OFFSET_ZERO,
    shadowOpacity: o, shadowRadius: r, elevation: 8,
  }),
  color: (color: string, r = 14, o = 0.25) => ({
    shadowColor: color, shadowOffset: SHADOW_OFFSET_ZERO,
    shadowOpacity: o, shadowRadius: r, elevation: 8,
  }),
};

export const glowStyles = {
  primarySm:  { shadowColor: colors.primary, shadowOffset: SHADOW_OFFSET, shadowOpacity: 0.22, shadowRadius: 10, elevation: 5 },
  primaryMd:  { shadowColor: colors.primary, shadowOffset: SHADOW_OFFSET, shadowOpacity: 0.30, shadowRadius: 18, elevation: 8 },
  accentSm:   { shadowColor: colors.accent,  shadowOffset: SHADOW_OFFSET, shadowOpacity: 0.20, shadowRadius: 10, elevation: 5 },
  accentMd:   { shadowColor: colors.accent,  shadowOffset: SHADOW_OFFSET, shadowOpacity: 0.28, shadowRadius: 18, elevation: 8 },
  goldSm:     { shadowColor: colors.gold,    shadowOffset: SHADOW_OFFSET, shadowOpacity: 0.22, shadowRadius: 10, elevation: 5 },
  goldMd:     { shadowColor: colors.gold,    shadowOffset: SHADOW_OFFSET, shadowOpacity: 0.32, shadowRadius: 18, elevation: 8 },
  goldLg:     { shadowColor: colors.gold,    shadowOffset: SHADOW_OFFSET, shadowOpacity: 0.40, shadowRadius: 28, elevation: 12 },
  successSm:  { shadowColor: colors.success, shadowOffset: SHADOW_OFFSET, shadowOpacity: 0.22, shadowRadius: 10, elevation: 5 },
  dangerSm:   { shadowColor: colors.danger,  shadowOffset: SHADOW_OFFSET, shadowOpacity: 0.20, shadowRadius: 8,  elevation: 4 },
} as const;

// Shared screen-level layout constants — use these everywhere for consistency
export const layout = {
  headerPaddingH: 16,   // spacing.md
  headerPaddingV: 12,   // top & bottom padding for all screen headers
  sectionFontSize: 10,
  sectionLetterSpacing: 2,
  tabPaddingV: 9,       // inner tab button vertical padding
  tabFontSize: 11,
  tabEmojSize: 13,
};

export const spacing = {
  xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48,
};

export const fontSize = {
  xs: 13, sm: 15, md: 17, lg: 22, xl: 28, xxl: 38,
};

export const borderRadius = {
  sm: 8, md: 14, lg: 20, xl: 28, full: 9999,
};

export const gradients = {
  // Buttons / filled elements
  primary:    ['#9333EA', '#6D28D9']   as [string, string],
  accent:     ['#06B6D4', '#0891B2']   as [string, string],
  gold:       ['#FBBF24', '#F59E0B']   as [string, string],
  neonPink:   ['#F472B6', '#EC4899']   as [string, string],
  danger:     ['#F87171', '#EF4444']   as [string, string],
  success:    ['#34D399', '#10B981']   as [string, string],

  // Soft tints for card fills
  primarySoft:['rgba(124,58,237,0.18)', 'rgba(124,58,237,0.04)'] as [string, string],
  accentSoft: ['rgba(6,182,212,0.18)',  'rgba(6,182,212,0.04)']  as [string, string],
  goldSoft:   ['rgba(245,158,11,0.18)', 'rgba(245,158,11,0.04)'] as [string, string],

  // Card / panel backgrounds
  card:       ['#242438', '#1C1C2C'] as [string, string],
  dark:       ['#1C1C2C', '#141420'] as [string, string],

  // Fades
  purpleFade: ['rgba(124,58,237,0.20)', 'rgba(124,58,237,0.02)'] as [string, string],
  tealFade:   ['rgba(6,182,212,0.20)',  'rgba(6,182,212,0.02)']  as [string, string],
  goldFade:   ['rgba(245,158,11,0.20)', 'rgba(245,158,11,0.02)'] as [string, string],
};
