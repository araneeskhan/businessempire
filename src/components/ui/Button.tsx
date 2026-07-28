import React from 'react';
import { ActivityIndicator, type ViewStyle } from 'react-native';
import { Btn3D } from '../ui3d';
import { Icons, type IconName } from '../../theme/icons';
import { materialForColor, type MaterialName } from '../../theme/skin';
import { fmt } from '../../theme/tokens';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md';

export interface ButtonProps {
  label: string;
  subLabel?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  cost?: number;
  accentColor?: string;
  accentGradient?: [string, string];
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  style?: ViewStyle;
}

const VARIANT_MATERIAL: Record<ButtonVariant, MaterialName> = {
  primary: 'blue',
  secondary: 'slate',
  ghost: 'steel',
  danger: 'red',
};

/**
 * Button — compatibility shim over <Btn3D>.
 *
 * `accentColor` / `accentGradient` are honoured by mapping the supplied hex to
 * the nearest material, so pre-skin screens keep their per-action colour
 * identity without anyone editing them. Prefer <Btn3D material="…"> in new code.
 */
export function Button({
  label,
  subLabel,
  variant = 'primary',
  size = 'md',
  icon,
  cost,
  accentColor,
  accentGradient,
  onPress,
  disabled,
  loading,
  fullWidth,
  style,
}: ButtonProps) {
  const Ic = icon ? Icons[icon] : null;
  const tint = accentColor ?? accentGradient?.[1];
  const material = tint
    ? materialForColor(tint, VARIANT_MATERIAL[variant])
    : VARIANT_MATERIAL[variant];

  return (
    <Btn3D
      label={label}
      sublabel={subLabel ?? (cost !== undefined ? fmt(cost) : undefined)}
      material={material}
      size={size === 'sm' ? 'sm' : 'md'}
      onPress={onPress}
      disabled={disabled || loading}
      fullWidth={fullWidth}
      style={style}
      icon={
        loading
          ? <ActivityIndicator size="small" color="#FFFFFF" />
          : Ic ? <Ic size={size === 'sm' ? 14 : 16} color="#FFFFFF" /> : undefined
      }
    />
  );
}
