import React from 'react';
import { View, StyleSheet, type ViewStyle } from 'react-native';
import { Panel, Slot3D, Btn3D, IconBtn3D, Icon3D, Value, Caption, T3D } from '../ui3d';
import { Icons, type IconName } from '../../theme/icons';
import { useScreenNow } from '../../context/ClockContext';
import { fmtTime } from '../../theme/tokens';
import type { MaterialName } from '../../theme/skin';
import type { ButtonVariant } from './Button';

export type BannerSeverity = 'positive' | 'negative' | 'warning' | 'info';

export interface BannerAction {
  label: string;
  variant?: ButtonVariant;
  onPress: () => void;
}

interface InlineBannerProps {
  severity: BannerSeverity;
  icon?: IconName;
  title: string;
  subtitle?: string;
  countdownEndsAt?: number;
  actions?: BannerAction[];
  onDismiss?: () => void;
  style?: ViewStyle;
}

const SEVERITY_MATERIAL: Record<BannerSeverity, MaterialName> = {
  positive: 'green',
  negative: 'red',
  warning: 'gold',
  info: 'blue',
};

/** InlineBanner — compatibility shim: an icon medallion + copy inside a Panel. */
export function InlineBanner({
  severity, icon, title, subtitle, countdownEndsAt, actions, onDismiss, style,
}: InlineBannerProps) {
  const Ic = Icons[icon ?? 'warning'];
  const material = SEVERITY_MATERIAL[severity];

  return (
    <Panel padding={12} style={style}>
      <View style={s.row}>
        <Slot3D size={40} material={material} icon={<Ic size={19} color="#FFFFFF" />} />

        <View style={s.body}>
          <Value localize size={14} numberOfLines={2}>{title}</Value>
          {!!subtitle && <Caption localize size={11}>{subtitle}</Caption>}
        </View>

        {countdownEndsAt !== undefined && <Countdown endsAt={countdownEndsAt} />}

        {onDismiss && (
          <IconBtn3D
            icon={<Icon3D name="close" size={11} material="slate" />}
            material="slate"
            size={26}
            depth={3}
            accessibilityLabel="Dismiss"
            onPress={onDismiss}
          />
        )}
      </View>

      {!!actions?.length && (
        <View style={s.actions}>
          {actions.map(a => (
            <Btn3D
              key={a.label}
              label={a.label}
              size="sm"
              material={a.variant === 'secondary' ? 'slate' : material}
              style={s.flex1}
              onPress={a.onPress}
            />
          ))}
        </View>
      )}
    </Panel>
  );
}

/**
 * Isolated so the clock subscription lives in the smallest possible component.
 * The banner around it re-renders only when its own props change.
 */
function Countdown({ endsAt }: { endsAt: number }) {
  const now = useScreenNow();
  return <Value size={13} ink="money">{fmtTime(Math.max(0, endsAt - now))}</Value>;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  body: { flex: 1, minWidth: 0, gap: 2 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  flex1: { flex: 1 },
});
