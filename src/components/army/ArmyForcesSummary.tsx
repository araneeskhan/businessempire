/**
 * One view of the empire's whole military: the home army (offline, fed by
 * supplies from properties and fleet) and the World army (online, funded from
 * the Treasury with business cash). Both are paid for by the business — this
 * strip says so in one place instead of leaving two disconnected screens.
 *
 * Primitive selectors only (rounded numbers), so it re-renders when a power
 * figure actually moves, not on every income tick.
 */
import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Panel, T3D, Caption, Label, Icon3D } from '../ui3d';
import { useGameStore } from '../../store/gameStore';
import { useWorldInbox } from '../../store/worldStore';
import { t } from '../../i18n';

export const ArmyForcesSummary = memo(function ArmyForcesSummary() {
  const home = useGameStore(s => Math.round(s.armyPower()));
  const world = useWorldInbox(s => (s.snapshot?.account ? Math.round(s.snapshot.account.power) : null));
  return <Panel padding={10} radius={8}>
    <Label localize>Your forces</Label>
    <View style={st.row}>
      <View style={st.cell}>
        <Icon3D name="army" size={20} material="red" />
        <View style={st.copy}><Caption localize size={10} ink="soft">Home army</Caption><T3D variant="value" size={15}>{home.toLocaleString()}</T3D></View>
      </View>
      <View style={st.cell}>
        <Icon3D name="globe" size={20} material="blue" />
        <View style={st.copy}><Caption localize size={10} ink="soft">World army</Caption>
          <T3D variant="value" size={15}>{world === null ? t('Sign in to join') : world.toLocaleString()}</T3D></View>
      </View>
    </View>
    <Caption localize size={10} ink="muted">Your businesses pay for both: properties feed the home army, and the Treasury turns business cash into World credits.</Caption>
  </Panel>;
});

const st = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, marginVertical: 8 },
  cell: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  copy: { flex: 1, minWidth: 0 },
});
