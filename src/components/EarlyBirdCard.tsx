/**
 * EarlyBirdCard — Dashboard card displaying the 25% Real Estate discount during the first 2 hours.
 */
import React, { memo } from 'react';
import { View, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useGameStore } from '../store/gameStore';
import { useScreenNow } from '../context/ClockContext';
import { requestFocus } from '../lib/navFocus';
import { fmtTime } from '../theme/tokens';
import { haptics } from '../theme/haptics';
import { playSfx } from '../lib/audio';
import {
  Panel, Bar3D, Slot3D, Icon3D, Btn3D,
  Value, ValueSm, Caption, Label,
} from './ui3d';

const DURATION_MS = 2 * 60 * 60 * 1000;

export const EarlyBirdCard = memo(function EarlyBirdCard() {
  const expiry = useGameStore(s => s.earlyBirdDiscountExpiry ?? 0);
  const now = useScreenNow(1000);
  const navigation = useNavigation<any>();

  const remaining = expiry - now;
  if (remaining <= 0) return null;

  const pct = Math.min(Math.max(remaining / DURATION_MS, 0), 1);

  const handlePress = () => {
    haptics.tap();
    playSfx('success');
    requestFocus({ tab: 'Empire', focus: 'properties' });
    navigation.navigate('Empire');
  };

  return (
    <Panel tone="gold" padding={14} style={styles.card}>
      <View style={styles.headerRow}>
        <Slot3D
          size={46}
          material="gold"
          icon={<Icon3D name="property" size={24} material="paper" />}
        />
        <View style={styles.titleWrap}>
          <View style={styles.badgeRow}>
            <Value size={16} ink="primary">25% OFF Real Estate</Value>
          </View>
          <Caption size={11} ink="muted">
            Early Bird Special · First 2 Hours Launch Deal
          </Caption>
        </View>
        <View style={styles.timerBadge}>
          <Label size={9}>ENDS IN</Label>
          <ValueSm size={13} ink="money">{fmtTime(remaining)}</ValueSm>
        </View>
      </View>

      <Bar3D
        value={pct}
        material="gold"
        height={18}
        label={`${fmtTime(remaining)} remaining`}
        style={styles.bar}
      />

      <View style={styles.btnRow}>
        <Btn3D
          label="BROWSE PROPERTIES"
          sublabel="25% DISCOUNT ACTIVE"
          material="gold"
          size="sm"
          fullWidth
          glow
          haptic="success"
          onPress={handlePress}
        />
      </View>
    </Panel>
  );
});

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginVertical: 6,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  titleWrap: {
    flex: 1,
    minWidth: 0,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  timerBadge: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  bar: {
    marginTop: 10,
  },
  btnRow: {
    marginTop: 10,
  },
});
