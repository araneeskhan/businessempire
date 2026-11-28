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
import { getPlayerLevel } from '../data/properties';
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
  const deviceOwner = useGameStore(s => s.saveOwnerId);
  const canKeepDevice = !deviceOwner || deviceOwner === userId;
  const ownedProperties = useGameStore(s => s.ownedProperties);
  const empireName = useGameStore(s => s.empireNamee);
  const xp = useGameStore(s => s.xp);
  const prestige = useGameStore(s => s.prestigeCount);
  const lastPlayed = useGameStore(s => s.lastTickTime);
  const [selected, setSelected] = useState<Source | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const applying = useRef(false);
  useEffect(() => { setSelected(null); setError(false); }, [conflict?.userId, conflict?.revision, visible]);
  if (!conflict || conflict.userId !== userId) return null;
  const close = () => { if (!applying.current) useSyncStore.setState({ choiceOpen: false }); };
  const apply = async () => {
    if (!selected || applying.current || (selected === 'local' && !canKeepDevice)) return;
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
        material="blue" disabled={!selected || busy || (selected === 'local' && !canKeepDevice)} fullWidth onPress={() => { void apply(); }} />
      <Btn3D label="Decide later" material={theme.well} size="sm" disabled={busy} fullWidth onPress={close} />
    </View>}>
    <View style={[s.intro, { backgroundColor: theme.name === 'light' ? '#E8F0E4' : '#233F35', borderColor: theme.name === 'light' ? '#C4D7BE' : '#536E5C' }]}>
      <ValueSm localize>Which empire would you like to continue?</ValueSm>
      <Caption localize>Automatic cloud saving is paused until you choose.</Caption>
    </View>
    {(['local', 'cloud'] as const).map(source => {
      const chosen = selected === source, preview = source === 'local' ? local : cloud;
      const unavailable = source === 'local' && !canKeepDevice;
      const Icon = source === 'local' ? Smartphone : Cloud;
      const save = source === 'local' ? { empireNamee: empireName, xp, prestigeCount: prestige, lastTickTime: lastPlayed } : conflict.save;
      const name = typeof save.empireNamee === 'string' && save.empireNamee.trim() ? save.empireNamee.trim().slice(0, 80) : t('My Empire');
      const rawXp = Number(save.xp), level = getPlayerLevel(Number.isFinite(rawXp) && rawXp >= 0 ? rawXp : 0);
      const rawPrestige = Number(save.prestigeCount), rank = Number.isSafeInteger(rawPrestige) && rawPrestige > 0 ? rawPrestige : 0;
      const playedAt = Number(save.lastTickTime), played = Number.isFinite(playedAt) && playedAt > 0 ? new Date(playedAt) : source === 'cloud' ? timestamp : null;
      return <Pressable key={source} accessibilityRole="radio" accessibilityLabel={t(source === 'local' ? 'This device' : 'Cloud copy')}
        accessibilityState={{ checked: chosen, disabled: busy || unavailable }} disabled={busy || unavailable} onPress={() => setSelected(source)}>
        <Surface3D material={chosen ? 'blue' : theme.well} radius={8} depth={chosen ? 3 : 1} grow={false} contentStyle={s.copy}>
          <View style={s.heading}><View style={[s.icon,{backgroundColor:chosen?'#24687A':theme.name === 'light'?'#D8E7E1':'#34584B'}]}><Icon size={20} color={chosen ? '#FFFFFF' : theme.name === 'light' ? '#356958' : '#D2E9DC'} /></View>
            <View style={s.identity}><Caption localize size={11}>{source === 'local' ? 'This device' : 'Cloud copy'}</Caption><ValueSm numberOfLines={1}>{name}</ValueSm></View>
            <View style={[s.check,{borderColor:chosen?'#FFFFFF':theme.name === 'light'?'#9BB2A4':'#7A9E8C'}]}>{chosen && <Check size={16} color="#FFFFFF" />}</View>
          </View>
          <View style={s.metrics}>
            <View><Caption localize>Level</Caption><ValueSm>{String(level)}</ValueSm></View>
            <View><Caption localize>Cash</Caption><ValueSm>{preview.cash}</ValueSm></View>
            <View><Caption localize>Properties</Caption><ValueSm>{preview.properties}</ValueSm></View>
            {rank > 0 && <View><Caption localize>Prestige</Caption><ValueSm>{String(rank)}</ValueSm></View>}
          </View>
          {unavailable && <Caption localize ink="warn" size={11}>This save belongs to another account.</Caption>}
          <Caption size={11}>{played && Number.isFinite(played.getTime()) ? `${t('Last played')}: ${played.toLocaleString()}` : t('Current session')}</Caption>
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
  footer: { gap: 8 }, intro: { padding: 12, borderWidth: 1, borderRadius: 10, gap: 4 }, copy: { padding: 14, gap: 10 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }, identity: { flex: 1, minWidth: 0, gap: 2 },
  check: { width: 24, height: 24, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  metrics: { flexDirection: 'row', gap: 20, flexWrap: 'wrap' },
});
