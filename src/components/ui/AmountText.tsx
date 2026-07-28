import React from 'react';
import type { TextStyle } from 'react-native';
import { T3D } from '../ui3d';
import { fmt } from '../../theme/tokens';
import type { InkRole } from '../../theme/skin';
import type { TypeName } from '../../theme/skin';

type SizeVariant = 'caption' | 'body' | 'emphasized' | 'title' | 'hero';
type ColorMode = 'default' | 'gold' | 'semantic';

interface AmountTextProps {
  value: number;
  size?: SizeVariant;
  mode?: ColorMode;
  noPrefix?: boolean;
  showSign?: boolean;
  style?: TextStyle;
}

const SIZE_VARIANT: Record<SizeVariant, TypeName> = {
  caption: 'valueSm',
  body: 'valueSm',
  emphasized: 'value',
  title: 'value',
  hero: 'hero',
};

const SIZE_PX: Record<SizeVariant, number> = {
  caption: 12, body: 14, emphasized: 15, title: 20, hero: 30,
};

/** AmountText — compatibility shim over <T3D>, tone-aware money colouring. */
export function AmountText({
  value, size = 'body', mode = 'default', noPrefix = false, showSign = false, style,
}: AmountTextProps) {
  const ink: InkRole =
    mode === 'gold'     ? 'money'
    : mode === 'semantic' ? (value >= 0 ? 'good' : 'bad')
    : 'primary';

  const text = fmt(value, { noPrefix });
  return (
    <T3D variant={SIZE_VARIANT[size]} size={SIZE_PX[size]} ink={ink} style={style} numberOfLines={1}>
      {showSign && value >= 0 ? `+${text}` : text}
    </T3D>
  );
}
