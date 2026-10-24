import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Check, Cloud, Smartphone } from 'lucide-react-native';
import { useAuthStore } from '../store/authStore';
import { useGameStore } from '../store/gameStore';
import { resolveCloudConflict, useSyncStore } from '../hooks/useCloudSync';
import { toNumberSafe } from '../lib/num';
import { fmt } from '../theme/tokens';
import { useSkinTheme } from '../theme/skinTheme';
import { t, useLanguage } from '../i18n';
import { Btn3D, Caption, Modal3D, Surface3D, ValueSm } from './ui3d';

type Source = 'local' | 'cloud';
export function savePreview(save: Record<string, unknown>) {
  const owned = save.ownedProperties;
  const properties = owned && typeof owned === 'object' ? Object.values(owned).reduce<number>((sum, item) => {
    const count = item && typeof item === 'object' ? Number((item as { count?: unknown }).count) : 0;
    return sum + (Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0);
  }, 0) : 0;
  return { cash: fmt(Math.max(0, toNumberSafe(save.money))), properties };
}

export function CloudSaveChoiceModal({ visible }: { visible: boolean }) {
  useLanguage();
  const theme = useSkinTheme();
  const { height } = useWindowDimensions();
  const conflict = useSyncStore(s => s.conflict);
  const userId = useAuthStore(s => s.user?.id);
  const money = useGameStore(s => s.money);
  const ownedProperties = useGameStore(s => s.ownedProperties);
  const [selected, setSelected] = useState<Source | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const applying = useRef(false);
  useEffect(() => { setSelected(null); setError(false); }, [conflict?.userId, conflict?.revision, visible]);
  if (!conflict || conflict.userId !== userId) return null;
  const close = () => { if (!applying.current) useSyncStore.setState({ choiceOpen: false }); };
  const apply = async () => {
    if (!selected || applying.current) return;
    applying.current = true; setBusy(true); setError(false);
    try { if (!await resolveCloudConflict(selected)) setError(true); }
    catch { setError(true); }
    finally { applying.current = false; setBusy(false); }
  };
  const local = savePreview({ money, ownedProperties });
  const cloud = savePreview(conflict.save);
  const timestamp = new Date(conflict.updatedAt);
  return <Modal3D visible={visible} title="Choose your progress" titleIcon={<Cloud size={20} color="#FFFFFF" />}
    onClose={close} dismissible={!busy} backdropDismiss={false} scrollable maxWidth={480} maxBodyHeight={Math.max(120, Math.min(440, height - 270))}
    footer={<View style={s.footer}>
      <Btn3D label={busy ? 'Loading...' : selected === 'cloud' ? 'Load cloud progress' : selected === 'local' ? 'Continue this device' : 'Choose a save'}
        material="blue" disabled={!selected || busy} fullWidth onPress={() => { void apply(); }} />
      <Btn3D label="Decide later" material={theme.well} size="sm" disabled={busy} fullWidth onPress={close} />
    </View>}>
    <Caption localize>Automatic cloud saving is paused until you choose.</Caption>
    {(['local', 'cloud'] as const).map(source => {
      const chosen = selected === source, preview = source === 'local' ? local : cloud;
      const Icon = source === 'local' ? Smartphone : Cloud;
      return <Pressable key={source} accessibilityRole="radio" accessibilityLabel={t(source === 'local' ? 'This device' : 'Cloud copy')}
        accessibilityState={{ checked: chosen, disabled: busy }} disabled={busy} onPress={() => setSelected(source)}>
        <Surface3D material={chosen ? 'blue' : theme.well} radius={8} depth={chosen ? 3 : 1} grow={false} contentStyle={s.copy}>
          <View style={s.heading}><Icon size={21} color={chosen ? '#FFFFFF' : theme.name === 'light' ? '#456577' : '#C9E0EA'} />
            <ValueSm localize style={{ flex: 1 }}>{source === 'local' ? 'This device' : 'Cloud copy'}</ValueSm>
            <View style={s.check}>{chosen && <Check size={20} color="#FFFFFF" />}</View>
          </View>
          <View style={s.metrics}>
            <View><Caption localize>Cash</Caption><ValueSm>{preview.cash}</ValueSm></View>
            <View><Caption localize>Properties</Caption><ValueSm>{preview.properties}</ValueSm></View>
          </View>
          <Caption size={11}>{source === 'cloud' && Number.isFinite(timestamp.getTime()) ? timestamp.toLocaleString() : t('Current session')}</Caption>
        </Surface3D>
      </Pressable>;
    })}
    {selected && <Caption localize ink="warn" accessibilityLiveRegion="polite">{selected === 'cloud'
      ? 'Cloud progress will replace the game on this device.' : 'This device will replace the cloud copy for this account.'}</Caption>}
    <Caption localize size={11}>Both copies are backed up on this device before replacement.</Caption>
    {error && <Caption localize ink="bad" accessibilityLiveRegion="assertive">Could not apply save choice. Compare the copies and try again.</Caption>}
  </Modal3D>;
}

const s = StyleSheet.create({
  footer: { gap: 8 }, copy: { padding: 14, gap: 10 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  check: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  metrics: { flexDirection: 'row', gap: 32, flexWrap: 'wrap' },
});
