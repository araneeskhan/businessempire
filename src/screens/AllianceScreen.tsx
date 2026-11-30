/**
 * The Alliance tab (UI redesign): members, help, projects & rallies and alliance
 * chat, one tap from anywhere. It renders the same WorldCommand the Army tab
 * uses, opened on its 'alliance' destination, so there is one snapshot, one
 * command path and one set of rules behind both entries.
 *
 * The alliance lives in the shared World, which needs an account: a guest gets a
 * plain explanation and the sign-in sheet, never a dead screen.
 */
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { WorldCommand } from '../components/world/WorldModal';
import { CommsModal } from '../components/CommsModal';
import { DistrictScreen } from '../components/town/DistrictScreen';
import { Btn3D, Caption, Icon3D, Panel, ValueSm, type GlyphName, type MaterialName } from '../components/ui3d';
import { useAuthStore } from '../store/authStore';
import { requestFocus } from '../lib/navFocus';

// What an alliance gives you, shown before asking for an account.
const PERKS: readonly { label: string; glyph: GlyphName; material: MaterialName }[] = [
  { label: 'Help', glyph: 'clock', material: 'teal' },
  { label: 'Projects & rallies', glyph: 'target', material: 'red' },
  { label: 'Alliance chat', glyph: 'speech', material: 'blue' },
];

export default function AllianceScreen() {
  const userId = useAuthStore(s => s.user?.id);
  const openSignIn = useAuthStore(s => s.openGuestSignIn);
  const navigation = useNavigation<any>();
  const [contact, setContact] = useState<string | null>(null);

  if (!userId) return <DistrictScreen district="Army" title="Alliance" eyebrow="Play together">
    <View style={s.guest}>
      <Panel padding={16} headerTone="purple" title="Join forces" titleIcon={<Icon3D name="crown" size={18} material="paper" flat />}>
        <View style={s.body}>
          <ValueSm localize size={14}>Alliances live in the shared World.</ValueSm>
          <Caption localize size={12}>Sign in to join or create an alliance, help members finish training faster, plan rallies and chat with your team. Your progress stays on this phone until you do.</Caption>
          <View style={s.perks}>
            {PERKS.map(p => <View key={p.label} style={s.perk}>
              <Icon3D name={p.glyph} size={26} material={p.material} />
              <Caption localize size={11} ink="primary" align="center" numberOfLines={2}>{p.label}</Caption>
            </View>)}
          </View>
          <Btn3D label="Sign in to play together" material="purple" fullWidth onPress={openSignIn} />
        </View>
      </Panel>
    </View>
  </DistrictScreen>;

  return <>
    <WorldCommand embedded initialTab="alliance" onClose={() => {}} onContact={setContact}
      onOpenProfile={() => navigation.navigate('Dashboard')} />
    {contact !== null && <CommsModal visible initialQuery={contact} initialContactCode={contact} onClose={() => setContact(null)}
      onOpenWorld={() => { setContact(null); requestFocus({ tab: 'Army', focus: 'world_map' }); navigation.navigate('Army'); }} />}
  </>;
}

const s = StyleSheet.create({
  guest: { padding: 16, paddingTop: 24 },
  body: { gap: 10 },
  perks: { flexDirection: 'row', gap: 8, paddingVertical: 4 },
  perk: { flex: 1, alignItems: 'center', gap: 4 },
});
