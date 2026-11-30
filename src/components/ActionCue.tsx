import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Btn3D, Caption, Icon3D, Label, Slot3D, ValueSm, Well, glyphOn,
  type GlyphName, type MaterialName } from './ui3d';

interface ActionCueProps {
  eyebrow: string;
  title: string;
  detail: string;
  action: string;
  glyph: GlyphName;
  material: MaterialName;
  onPress: () => void;
}

/** One next step as ONE row: what, why, and the button beside it (UI redesign). */
export function ActionCue({ eyebrow, title, detail, action, glyph, material, onPress }: ActionCueProps) {
  return (
    <Well contentStyle={styles.content}>
      <View style={styles.row}>
        <Slot3D size={36} material={material}
          icon={<Icon3D name={glyph} size={18} material={glyphOn(material)} />} />
        <View style={styles.copy}>
          <Label localize size={9} ink="primary">{eyebrow}</Label>
          <ValueSm localize size={13} numberOfLines={2}>{title}</ValueSm>
          <Caption localize size={11} numberOfLines={2}>{detail}</Caption>
        </View>
        <Btn3D label={action} material={material} size="sm" onPress={onPress} style={styles.button} />
      </View>
    </Well>
  );
}

const styles = StyleSheet.create({
  content: { padding: 10 },
  button: { flexShrink: 0, maxWidth: 140 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  copy: { flex: 1, minWidth: 0, gap: 2 },
});
