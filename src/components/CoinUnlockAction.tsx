import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useGameStore } from '../store/gameStore';
import { sinkById, type CoinSinkId } from '../data/goldCoins';
import { haptics } from '../theme/haptics';
import { useToast } from './ui/Toast';
import { Btn3D, Caption } from './ui3d';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";


export function CoinUnlockAction({ id, onNeedCoins }: { id: CoinSinkId; onNeedCoins?: () => void }) {
  const coins = useGameStore(s => s.goldCoins);
  const owned = useGameStore(s => s.unlockedSinks.includes(id));
  const [confirming, setConfirming] = useState(false);
  const toast = useToast();
  const sink = sinkById(id);
  if (owned) return <Caption localize ink="good">Permanently unlocked</Caption>;
  if (!confirming) return (
    <Btn3D label={coins >= sink.cost ? `Unlock for ${sink.cost} coins` : onNeedCoins ? 'Get gold coins' : `${sink.cost - coins} more coins needed`}
      sublabel="One-time unlock" material={coins >= sink.cost ? 'gold' : 'indigo'} fullWidth
      disabled={coins < sink.cost && !onNeedCoins}
      onPress={() => coins >= sink.cost ? setConfirming(true) : onNeedCoins?.()} />
  );
  const confirm = () => {
    const success = useGameStore.getState().unlockSink(id);
    setConfirming(false);
    haptics[success ? 'success' : 'warning']();
    toast.show(success
      ? { variant: 'success', title: `${sink.name} unlocked`, subtitle: 'Permanent access, including after prestige.' }
      : { variant: 'warning', title: 'Unlock unavailable', subtitle: 'Your coin balance or ownership has changed.' });
  };
  return (
    <View style={s.confirm}>
      <Caption localize><GameLocalizedMessage message={"Spend {{v1}} gold coins to unlock {{v2}} permanently?"} values={{v1: (sink.cost), v2: (sink.name)}} translateValues={["v2"]} /></Caption>
      <View style={s.actions}>
        <Btn3D label="Cancel" material="slate" style={s.flex} onPress={() => setConfirming(false)} />
        <Btn3D label={`Unlock - ${sink.cost}`} material="gold" style={s.flex} onPress={confirm} />
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  confirm: { gap: 8 },
  actions: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
});
