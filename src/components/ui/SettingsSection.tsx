/**
 * SettingsSection — titled group wrapping one or more SettingsRows.
 *
 *   SECTION TITLE
 *   ┌─────────────────────────┐
 *   │  Row 1                  │
 *   │  Row 2                  │   ← SettingsRow children
 *   └─────────────────────────┘
 */
import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { Panel, Label } from '../ui3d';

interface SettingsSectionProps {
  title:      string;
  children:   React.ReactNode;
  style?:     ViewStyle;
  cardStyle?: ViewStyle;
}

export function SettingsSection({ title, children, style, cardStyle }: SettingsSectionProps) {
  return (
    <View style={[s.container, style]}>
      <Label localize style={s.heading}>{title}</Label>
      {/* `flush` — SettingsRow supplies its own padding and separator. */}
      <Panel flush style={cardStyle}>
        {children}
      </Panel>
    </View>
  );
}

const s = StyleSheet.create({
  container: { marginBottom: 20 },
  heading:   { marginBottom: 8, marginLeft: 6 },
});
