import React, { useRef, useState } from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import { useGameStore } from '../store/gameStore';
import { formatMoney } from '../utils/formatMoney';
import { Icons } from '../theme/icons';
import {
  Modal3D, Panel, Well, Btn3D, Slot3D, Bar3D,
  T3D, Value, ValueSm, Body, Caption, Label,
} from './ui3d';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";


interface Props {
  visible: boolean;
  onClose: () => void;
}

const WHAT_RESETS = ['All properties', 'All upgrades', 'All money & income', 'Market events'];
const WHAT_KEEPS  = ['Achievements', 'Prestige multiplier', 'Daily streak', 'Leaderboard rank', 'Taxes & outstanding debt'];

const THRESHOLD = 1_000_000_000_000;

export function PrestigeModal({ visible, onClose }: Props) {
  const netWorth           = useGameStore(s => s.netWorth);
  const prestigeCount      = useGameStore(s => s.prestigeCount);
  const prestigeMultiplier = useGameStore(s => s.prestigeMultiplier);
  const prestige           = useGameStore(s => s.prestige);
  const taxLiability       = useGameStore(s => s.taxBillAmount + s.taxArrears);

  const [confirmed, setConfirmed] = useState(false);
  // Gated on net worth, matching prestige()'s actual check in prestigeSlice.ts
  // — this used to read totalEarned, which let a player who'd earned $1T but
  // spent heavily outside properties/stocks see "Ready" and then have the
  // real prestige() call silently no-op.
  const netWorthNum = netWorth();
  const canPrestige    = netWorthNum >= THRESHOLD;
  // Matches prestigeSlice.ts's linear formula (1 + prestigeCount*1.0)
  const nextMultiplier = 1 + (prestigeCount + 1) * 1.0;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  const handleClose = () => { setConfirmed(false); onClose(); };

  const handlePrestige = () => {
    // Two-tap confirm — this wipes the run, so a single mis-tap must not do it.
    if (!confirmed) {
      setConfirmed(true);
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.05, duration: 150, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1,    duration: 150, useNativeDriver: true }),
      ]).start();
      return;
    }
    prestige();
    handleClose();
  };

  return (
    <Modal3D
      visible={visible}
      onClose={handleClose}
      title="Prestige Reset"
      titleIcon={<Icons.crown size={20} color="#FFFFFF" />}
      headerTone="gold"
      scrollable
      maxWidth={420}
      footer={
        <View style={s.btnRow}>
          <Btn3D
            label={confirmed ? 'Back' : 'Cancel'}
            material="slate"
            size="md"
            style={s.flex1}
            onPress={confirmed ? () => setConfirmed(false) : handleClose}
          />
          <Animated.View style={[s.flex2, { transform: [{ scale: pulseAnim }] }]}>
            <Btn3D
              label={!canPrestige ? 'Not Ready' : confirmed ? 'Confirm Reset' : `Prestige → ${nextMultiplier.toFixed(1)}×`}
              material={confirmed ? 'red' : 'gold'}
              size="md"
              fullWidth
              disabled={!canPrestige}
              glow={canPrestige && !confirmed}
              haptic={confirmed ? 'heavy' : 'tap'}
              onPress={handlePrestige}
            />
          </Animated.View>
        </View>
      }
    >
      {/* Hero */}
      <View style={s.hero}>
        <Slot3D size={64} material="gold" icon={<Icons.crown size={30} color="#FFFFFF" />} />
        <Body localize align="center">Sacrifice your empire for a permanent multiplier boost</Body>
      </View>

      {/* Before -> after */}
      <View style={s.multRow}>
        <Well style={s.flex1} contentStyle={s.multCell}>
          <Label localize size={9}>Current</Label>
          <T3D variant="hero" size={28}>{prestigeMultiplier.toFixed(1)}×</T3D>
        </Well>

        <T3D variant="title" size={22} ink="muted">→</T3D>

        <Well style={s.flex1} contentStyle={s.multCell}>
          <Label localize size={9}>After</Label>
          <T3D variant="hero" size={28} ink="money">{nextMultiplier.toFixed(1)}×</T3D>
        </Well>
      </View>

      {/* Requirement progress */}
      {taxLiability > 0 && <Caption localize size={11} ink="warn"><GameLocalizedMessage message={"{{v1}} in accrued tax and arrears remains payable after prestige."} values={{v1: (formatMoney(taxLiability))}} /></Caption>}
      <Panel flush>
        <Panel.Row first>
          <View style={s.rowBetween}>
            <Caption localize size={13}>Prestige Count</Caption>
            <ValueSm size={14}>#{prestigeCount}</ValueSm>
          </View>
        </Panel.Row>
        <Panel.Row>
          <View style={s.rowBetween}>
            <Caption localize size={13}>Net Worth</Caption>
            <ValueSm size={14} ink={canPrestige ? 'good' : 'bad'}>{formatMoney(netWorthNum)}</ValueSm>
          </View>
        </Panel.Row>
        <Panel.Row>
          <View style={s.rowBetween}>
            <Caption localize size={13}>Required</Caption>
            <ValueSm size={14} ink="muted">{formatMoney(THRESHOLD)}</ValueSm>
          </View>
        </Panel.Row>
      </Panel>

      {!canPrestige && (
        <>
          <Bar3D
            value={Math.min(netWorthNum / THRESHOLD, 1)}
            material="gold"
            height={20}
            label={`${((netWorthNum / THRESHOLD) * 100).toFixed(1)}%`}
          />
          <Caption localize align="center" ink="bad"><GameLocalizedMessage message={"Need {{v1}} more net worth"} values={{v1: (formatMoney(THRESHOLD - netWorthNum))}} /></Caption>
        </>
      )}

      {/* Resets vs kept */}
      <View style={s.twoCol}>
        <Panel
          flush
          title="Resets"
          titleIcon={<Icons.refresh size={15} color="#FFFFFF" />}
          headerTone="red"
          style={s.flex1}
        >
          <View style={s.colBody}>
            {WHAT_RESETS.map(item => (
              <Caption key={item} size={11}>• {item}</Caption>
            ))}
          </View>
        </Panel>

        <Panel
          flush
          title="Kept"
          titleIcon={<Icons.star size={15} color="#FFFFFF" />}
          headerTone="green"
          style={s.flex1}
        >
          <View style={s.colBody}>
            {WHAT_KEEPS.map(item => (
              <Caption key={item} size={11}>• {item}</Caption>
            ))}
          </View>
        </Panel>
      </View>

      {confirmed && canPrestige && (
        <Well contentStyle={s.warnWell}>
          <Icons.warning size={15} color="#FFD24A" />
          <ValueSm localize size={12} ink="warn" containerStyle={s.shrink}>
            This cannot be undone — tap again to confirm
          </ValueSm>
        </Well>
      )}
    </Modal3D>
  );
}

const s = StyleSheet.create({
  flex1:  { flex: 1 },
  flex2:  { flex: 2 },
  shrink: { flex: 1, minWidth: 0 },

  hero:     { alignItems: 'center', gap: 10 },
  multRow:  { flexDirection: 'row', alignItems: 'center', gap: 10 },
  multCell: { alignItems: 'center', paddingVertical: 12, gap: 2 },

  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },

  twoCol:  { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  colBody: { padding: 10, gap: 4 },

  warnWell: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },

  btnRow: { flexDirection: 'row', gap: 10 },
});
