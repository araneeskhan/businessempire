import React from 'react';
import type { ViewStyle } from 'react-native';
import { Btn3D } from '../ui3d';
import type { MaterialName } from '../../theme/skin';

export type GameButtonColor = 'blue' | 'green' | 'red' | 'gray' | 'gold' | 'purple' | 'teal';

export interface GameButtonProps {
  label: string;
  onPress: () => void;
  color?: GameButtonColor;
  style?: ViewStyle;
  fullWidth?: boolean;
  disabled?: boolean;
}

const COLOR_MATERIAL: Record<GameButtonColor, MaterialName> = {
  blue: 'blue',
  green: 'green',
  red: 'red',
  gray: 'slate',
  gold: 'gold',
  purple: 'purple',
  teal: 'teal',
};

/**
 * GameButton — compatibility shim over <Btn3D>.
 *
 * Same props as before; the old bespoke implementation (which faked depth with
 * a flat navy `borderBottomWidth`) is gone. Prefer <Btn3D> in new code — it has
 * sizes, sublabels, glow, muted/disabled states and the full material set.
 */
export function GameButton({
  label, onPress, color = 'blue', style, fullWidth, disabled,
}: GameButtonProps) {
  return (
    <Btn3D
      label={label}
      onPress={onPress}
      material={COLOR_MATERIAL[color]}
      size="md"
      fullWidth={fullWidth}
      disabled={disabled}
      style={style}
    />
  );
}
