import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Download, RefreshCw, ShieldCheck } from 'lucide-react-native';
import { Body, Btn3D, Caption, Modal3D } from './ui3d';
import { useLanguage } from '../i18n';
import { useSkinTheme } from '../theme/skinTheme';
import { gameUpdates, type UpdateState } from '../lib/gameUpdates';

export function GameUpdateModal({ visible, state }: { visible: boolean; state: UpdateState }) {
  useLanguage(); const theme = useSkinTheme();
  const ready = state.phase === 'ready';
  return <Modal3D visible={visible} title={ready ? 'Ready to update' : 'Update available'}
    titleIcon={<Download size={20} color="#FFFFFF" />} maxWidth={420} scrollable
    onClose={() => { void gameUpdates.dismiss(); }} backdropDismiss={false}
    footer={<View style={s.actions}>
      <Btn3D fullWidth material="teal" label={ready ? 'Save & restart' : 'Update now'} disabled={state.busy}
        icon={ready ? <RefreshCw size={18} color="#FFFFFF" /> : <Download size={18} color="#FFFFFF" />}
        onPress={() => { void gameUpdates.accept(); }} />
      <Btn3D fullWidth size="sm" material={theme.well} label="Later" disabled={state.busy} onPress={() => { void gameUpdates.dismiss(); }} />
    </View>}>
    <Caption>Google Play</Caption>
    <Body localize>{ready ? 'The update is downloaded. Restart when you are ready.'
      : 'A newer version is available on Google Play, with the latest improvements and fixes.'}</Body>
    <View style={s.save}><ShieldCheck size={20} color={theme.name === 'dark' ? '#ABD6B8' : '#276349'} />
      <Caption localize style={s.copy}>Your empire stays with you.</Caption></View>
    {state.error && <Caption localize ink="bad" accessibilityLiveRegion="polite">{state.error === 'save'
      ? 'Your save could not be written. Try again before restarting.' : 'The update could not start. Please try again later.'}</Caption>}
  </Modal3D>;
}
const s = StyleSheet.create({ actions: { gap: 8 }, save: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 }, copy: { flex: 1, minWidth: 0 } });
