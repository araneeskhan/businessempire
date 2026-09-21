/**
 * Business Empire — Theme Presets Catalog
 *
 * Contains the complete token palettes for all 4 proposed design directions
 * plus the original Executive Sapphire palette for instant preview and rollback.
 */

export interface ThemePalette {
  id: string;
  name: string;
  description: string;
  dark: {
    bg: { base: string; card: string; raised: string };
    text: { primary: string; secondary: string; muted: string };
    brand: { accent: string; bright: string };
  };
  light: {
    bg: { base: string; card: string; raised: string };
    text: { primary: string; secondary: string; muted: string };
    brand: { accent: string; bright: string };
  };
  constants: {
    successDark: string;
    successLight: string;
    dangerDark: string;
    dangerLight: string;
    warningDark: string;
    warningLight: string;
    goldBase: string;
    goldBright: string;
  };
}

export const THEME_PRESETS: Record<string, ThemePalette> = {
  // 1) Neon Syndicate — Magenta Glow
  neonMagenta: {
    id: 'neonMagenta',
    name: 'Neon Syndicate (Magenta Glow)',
    description: 'Nightclub/casino noir with hot magenta & violet glow',
    dark: {
      bg: { base: '#0A0A10', card: '#16141F', raised: '#201C2E' },
      text: { primary: '#F5F3F7', secondary: '#B8A9C9', muted: '#766B85' },
      brand: { accent: '#D946EF', bright: '#F0ABFC' },
    },
    light: {
      bg: { base: '#F7F2F5', card: '#FFFFFF', raised: '#F0E3F0' },
      text: { primary: '#1F1425', secondary: '#6B5A73', muted: '#9C8DA3' },
      brand: { accent: '#A21CAF', bright: '#D946EF' },
    },
    constants: {
      successDark: '#10B981',
      successLight: '#059669',
      dangerDark: '#EF4444',
      dangerLight: '#DC2626',
      warningDark: '#F59E0B',
      warningLight: '#D97706',
      goldBase: '#F59E0B',
      goldBright: '#FBBF24',
    },
  },

  // 2) Neon Syndicate — Violet/Cyan Duo
  neonVioletCyan: {
    id: 'neonVioletCyan',
    name: 'Neon Syndicate (Violet/Cyan Duo)',
    description: 'Vivid violet with electric cyan intel glow',
    dark: {
      bg: { base: '#08070D', card: '#131020', raised: '#1D1830' },
      text: { primary: '#EDEAF5', secondary: '#A79FC2', muted: '#6E6588' },
      brand: { accent: '#8B5CF6', bright: '#06B6D4' },
    },
    light: {
      bg: { base: '#F4F1FB', card: '#FFFFFF', raised: '#EAE3F7' },
      text: { primary: '#191325', secondary: '#574E70', muted: '#8D84A3' },
      brand: { accent: '#6D28D9', bright: '#0891B2' },
    },
    constants: {
      successDark: '#10B981',
      successLight: '#059669',
      dangerDark: '#EF4444',
      dangerLight: '#DC2626',
      warningDark: '#F59E0B',
      warningLight: '#D97706',
      goldBase: '#F59E0B',
      goldBright: '#FBBF24',
    },
  },

  // 3) Fintech Teal — Classic Clean
  fintechClassic: {
    id: 'fintechClassic',
    name: 'Fintech Teal (Classic Clean)',
    description: 'Crisp, airy Stripe/Linear style cyan-teal',
    dark: {
      bg: { base: '#0A1214', card: '#0F1B1E', raised: '#15262A' },
      text: { primary: '#EAF4F5', secondary: '#9BB4B8', muted: '#64797D' },
      brand: { accent: '#06B6D4', bright: '#67E8F9' },
    },
    light: {
      bg: { base: '#F7FAFA', card: '#FFFFFF', raised: '#EEF5F5' },
      text: { primary: '#0F1B1D', secondary: '#4C6165', muted: '#7E9296' },
      brand: { accent: '#0891B2', bright: '#22D3EE' },
    },
    constants: {
      successDark: '#10B981',
      successLight: '#059669',
      dangerDark: '#EF4444',
      dangerLight: '#DC2626',
      warningDark: '#F59E0B',
      warningLight: '#D97706',
      goldBase: '#F59E0B',
      goldBright: '#FBBF24',
    },
  },

  // 4) Fintech Teal — Deep Corporate (CURRENT ACTIVE TEST)
  fintechDeepCorporate: {
    id: 'fintechDeepCorporate',
    name: 'Fintech Teal (Deep Corporate)',
    description: 'Richer, premium private bank slate-teal with deep contrast',
    dark: {
      bg: { base: '#070D0F', card: '#0C1517', raised: '#121F22' },
      text: { primary: '#E4F2F1', secondary: '#8FA8A6', muted: '#5C716F' },
      brand: { accent: '#0E7490', bright: '#22D3EE' },
    },
    light: {
      bg: { base: '#F2F7F6', card: '#FFFFFF', raised: '#E4EFEE' },
      text: { primary: '#0B1615', secondary: '#45605D', muted: '#77908D' },
      brand: { accent: '#155E75', bright: '#0E7490' },
    },
    constants: {
      successDark: '#10B981',
      successLight: '#059669',
      dangerDark: '#EF4444',
      dangerLight: '#DC2626',
      warningDark: '#F59E0B',
      warningLight: '#D97706',
      goldBase: '#F59E0B',
      goldBright: '#FBBF24',
    },
  },

  // Original Baseline — Executive Sapphire
  executiveSapphire: {
    id: 'executiveSapphire',
    name: 'Executive Sapphire (Original)',
    description: 'Casual 3D navy canvas with electric sapphire blue accents',
    dark: {
      bg: { base: '#2D3A5C', card: '#33507F', raised: '#557EBE' },
      text: { primary: '#FFFFFF', secondary: '#BBD0EA', muted: '#8AA3C4' },
      brand: { accent: '#3B82F6', bright: '#60A5FA' },
    },
    light: {
      bg: { base: '#C6DEF6', card: '#FFFFFF', raised: '#DCE9F7' },
      text: { primary: '#1E3153', secondary: '#4A6488', muted: '#56698A' },
      brand: { accent: '#2F79D8', bright: '#5FA8F5' },
    },
    constants: {
      successDark: '#4ADE80',
      successLight: '#0E6E31',
      dangerDark: '#F87171',
      dangerLight: '#C42B1C',
      warningDark: '#FBBF24',
      warningLight: '#8A5800',
      goldBase: '#F59E0B',
      goldBright: '#FFD771',
    },
  },
};
