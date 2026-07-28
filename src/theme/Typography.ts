import { StyleSheet, TextStyle } from 'react-native';
import { text, fontFamily, gold } from './tokens';

/**
 * Typography - Fredoka game-feel styles
 *
 * Provides specialized text styles for standard game UI elements.
 */
export const Typography = StyleSheet.create({
  // Large, bold, white, with a dark text shadow for game headers/titles
  gameTitle: {
    fontFamily: fontFamily.bold,
    fontSize: 28,
    color: '#FFFFFF',
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
    letterSpacing: 1,
  } as TextStyle,

  // Medium, bold, dark navy for section dividers or headers inside cards
  sectionHeader: {
    fontFamily: fontFamily.bold,
    fontSize: 18,
    color: '#1E293B',
    letterSpacing: 0.5,
  } as TextStyle,

  // Small, semi-bold, dark gray for standard labels/subtitles inside cards
  cardLabel: {
    fontFamily: fontFamily.semiBold,
    fontSize: 13,
    color: text.secondary,
  } as TextStyle,

  // Medium, bold, gold color for all currency/reward displays
  currency: {
    fontFamily: fontFamily.bold,
    fontSize: 16,
    color: gold.base,
    fontVariant: ['tabular-nums'],
  } as TextStyle,
});
