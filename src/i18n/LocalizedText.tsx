import React, { forwardRef } from 'react';
import { Text, StyleSheet, type TextProps } from 'react-native';
import { localizedFont, t, translateLabel, useLanguage } from './index';

export interface LocalizedTextProps extends TextProps {
  /** Opt in only at callsites proven to contain UI copy. */
  localize?: boolean;
}

/** Values are opaque: a player called "Empire" must never become "Imperio". */
export function LocalizedMessage({ message, values, translateValues = [] }: {
  message: string;
  values?: Record<string, string | number | boolean | null | undefined>;
  /** Explicitly approved game-definition slots only, never player names or chat. */
  translateValues?: readonly string[];
}) {
  useLanguage();
  // Match JSX child semantics: optional fields and booleans render no text.
  const localizedValues: Record<string, string | number> = Object.fromEntries(Object.entries(values ?? {})
    .map(([key, value]) => [key, typeof value === 'string' || typeof value === 'number' ? value : '']));
  for (const key of translateValues) {
    if (typeof localizedValues[key] === 'string') localizedValues[key] = translateLabel(localizedValues[key]);
  }
  return <>{t(message, { ...localizedValues, interpolation: { escapeValue: false, skipOnVariables: true } })}</>;
}

/** A native Text, with translation explicitly enabled by its UI-only caller. */
export const LocalizedText = forwardRef<React.ElementRef<typeof Text>, LocalizedTextProps>(
  function LocalizedText({ localize = false, children, style, ...props }, ref) {
    const language = useLanguage();
    // Never descend into elements, arrays or fragments: they may contain player data.
    const content = localize && typeof children === 'string' ? translateLabel(children) : children;
    const flat = StyleSheet.flatten(style);
    return <Text {...props} ref={ref} style={!localize ? style : [
      style,
      localizedFont(language.code,flat),
      language.rtl && { writingDirection: flat?.writingDirection ?? 'auto', textAlign: flat?.textAlign ?? 'right' },
    ]}>{content}</Text>;
  },
);
