import React from 'react';
import { View, StyleSheet, type ViewStyle } from 'react-native';
import { Header3D, IconBtn3D, Badge3D, T3D, SurfaceProvider } from '../ui3d';
import { Icons, type IconName } from '../../theme/icons';
import { haptics } from '../../theme/haptics';

export type ScreenHeaderVariant = 'root' | 'nested' | 'avatar';

interface RightAction {
  icon?: IconName;
  label?: string;
  badge?: number;
  onPress: () => void;
}

interface ScreenHeaderProps {
  variant?: ScreenHeaderVariant;
  title: string;
  eyebrow?: string;
  accentColor?: string;
  onBack?: () => void;
  subtitle?: string;
  avatar?: React.ReactNode;
  rightAction?: RightAction;
  style?: ViewStyle;
}

/**
 * ScreenHeader — compatibility shim over <Header3D>.
 *
 * The 'avatar' variant keeps its own layout (avatar + title + subtitle); 'root'
 * and 'nested' delegate straight to Header3D. Prefer <Header3D> in new code.
 */
export function ScreenHeader({
  variant = 'root', title, eyebrow, onBack, subtitle, avatar, rightAction, style,
}: ScreenHeaderProps) {
  const actions = rightAction ? <RightBtn action={rightAction} /> : undefined;

  if (variant === 'avatar') {
    return (
      <SurfaceProvider material="steel">
        <View style={[s.avatarRow, style]}>
          {avatar}
          <View style={s.titles}>
            <T3D localize variant="title" size={18} numberOfLines={1}>{title}</T3D>
            {!!subtitle && <T3D localize variant="caption" ink="soft" numberOfLines={1}>{subtitle}</T3D>}
          </View>
          {actions}
        </View>
      </SurfaceProvider>
    );
  }

  return (
    <Header3D
      title={title}
      eyebrow={variant === 'root' ? eyebrow : undefined}
      onBack={variant === 'nested' ? onBack : undefined}
      actions={actions}
      style={style}
    />
  );
}

function RightBtn({ action }: { action: RightAction }) {
  const Ic = action.icon ? Icons[action.icon] : null;

  if (!Ic && action.label) {
    return (
      <SurfaceProvider material="steel">
        <T3D localize variant="buttonSm" onPress={() => { haptics.tap(); action.onPress(); }}>
          {action.label}
        </T3D>
      </SurfaceProvider>
    );
  }

  return (
    <IconBtn3D
      icon={Ic ? <Ic size={18} color="#FFFFFF" /> : null}
      material="steel"
      size={40}
      shape="squircle"
      badge={action.badge && action.badge > 0 ? action.badge : undefined}
      accessibilityLabel={action.label ?? action.icon}
      onPress={action.onPress}
    />
  );
}

const s = StyleSheet.create({
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 10,
  },
  titles: { flex: 1, minWidth: 0, gap: 2 },
});
