/**
 * One recessed strip of KPI numbers with hairline dividers — the shape the
 * district maps' `DistrictStats` already use. It replaces rows of three or four
 * separately boxed tiles ("cells") that each drew their own well: four borders,
 * four gradients and four inner shadows to say four numbers, which read as four
 * buttons that do nothing.
 *
 * Children are the cells (plain content: a value and a label). Falsy children
 * (`{cond && <Cell/>}`, comments) are dropped before dividers are placed.
 */
import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Well } from '../ui3d/Surface3D';
import { useSurface } from '../ui3d/SurfaceContext';

export function StatStrip({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <Well style={style} contentStyle={s.row}>
      <Cells items={items} />
    </Well>
  );
}

/** Inside the Well so the divider colour follows the well's own tone. */
function Cells({ items }: { items: React.ReactNode[] }) {
  const line = useSurface().tone === 'light' ? 'rgba(30,52,66,0.16)' : 'rgba(255,255,255,0.14)';
  return <>{items.map((item, index) => (
    <View key={index} testID="stat-strip-cell"
      style={[s.cell, index > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: line }]}>
      {item}
    </View>
  ))}</>;
}

/** Content style every screen's `Cell` uses inside a strip. */
export const statCellStyle: ViewStyle = { alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 4, minWidth: 0 };

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'stretch', paddingVertical: 9 },
  cell: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
});
