/**
 * The one HUD material for anything that floats over a 3D scene (docs/UI_BRIEF.md,
 * rule 2): dark translucent glass with a lit top rim. Cream "paper" cards are for
 * content screens; over the map they read as pasted on. Theme-independent on
 * purpose — the scene behind it is what varies, and glass reads over both.
 */
import type { ViewStyle } from 'react-native';

export const GLASS: ViewStyle = {
  backgroundColor: 'rgba(12,30,24,0.80)',
  borderWidth: 1,
  borderColor: 'rgba(255,255,255,0.10)',
  borderTopColor: 'rgba(255,255,255,0.26)',
  borderRadius: 14,
};

/** Text colours on glass. Say what the text means; these are the only five. */
export const GLASS_INK = {
  primary: '#F6EFDA',
  soft: '#AFC4B6',
  money: '#F4CF7E',
  good: '#98E0AE',
  bad: '#F3A58C',
} as const;
