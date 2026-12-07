/**
 * Tapping a home-army camp on the World map (data/localCampaignSites.ts).
 *
 * The camp is a local target: the home army marches on it from the Army tab's
 * War Room, at the march time the camp's distance already shows. This dialog
 * says so and opens the right War Room tab (Campaign or Skirmishes) through
 * lib/navFocus — the same route the bell uses, so it lands there whether the
 * map was opened as a modal or embedded in the Army tab.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Btn3D, Caption, Modal3D, ValueSm } from '../ui3d';
import { t } from '../../i18n';
import { requestFocus } from '../../lib/navFocus';
import type { NotifTab } from '../../data/notifications';
import { WARLORD_BY_ID, ARMY_CAMPAIGNS, campaignLock } from '../../data/warlords';
import type { LocalCampaignSite } from '../../data/localCampaignSites';
import { WILD_BY_ID, WILD_KINDS, wildTileBonus } from '../../data/wilderness';
import { useGameStore } from '../../store/gameStore';
import { fmtDuration } from '../../utils/formatDuration';

export function LocalSiteDialog({ site, onClose, onLeave }: {
  site: LocalCampaignSite | null; onClose: () => void; onLeave: () => void;
}) {
  const navigation = useNavigation<NavigationProp<Record<NotifTab, undefined>>>();
  const barracksLevel = useGameStore(s => s.barracksLevel);
  const wins = useGameStore(s => s.armyCampaignWins);
  if (!site) return null;
  if (site.kind === 'wild') return <WildSiteDialog site={site} onClose={onClose} onGo={() => {
    onClose(); onLeave(); requestFocus({ tab: 'Army', focus: 'wilds' }); navigation.navigate('Army');
  }} />;
  const def = site.kind === 'campaign' ? ARMY_CAMPAIGNS.find(c => c.id === site.id) : WARLORD_BY_ID[site.id];
  if (!def) return null;
  const lock = site.kind === 'campaign' ? campaignLock(def, barracksLevel, wins ?? {}) : null;
  const done = (wins?.[site.id] ?? 0) > 0;

  const go = () => {
    onClose();
    onLeave();
    requestFocus({ tab: 'Army', focus: site.kind === 'campaign' ? 'campaigns' : 'skirmishes' });
    navigation.navigate('Army');
  };

  return <Modal3D visible title={t(site.name)} maxWidth={420} onClose={onClose}>
    <View style={styles.body}>
      <ValueSm localize size={13}>{site.kind === 'campaign' ? 'Campaign chapter' : 'Street warlord'}</ValueSm>
      <Caption localize size={11}>Your home army marches here from the War Room. Only you see this camp.</Caption>
      <Caption size={11}>{t('March: {{v1}} each way', { v1: fmtDuration(site.marchSec * 1000) })}</Caption>
      {done && <Caption localize size={11} ink="good">Chapter cleared.</Caption>}
      {lock && <Caption size={11} ink="warn">{t(lock)}</Caption>}
      <Btn3D label={t('Plan the attack')} material="red" size="sm" fullWidth onPress={go} />
    </View>
  </Modal3D>;
}

function WildSiteDialog({ site, onClose, onGo }: { site: LocalCampaignSite; onClose: () => void; onGo: () => void }) {
  const held = useGameStore(s => !!s.wildTiles?.[site.id]);
  const tile = WILD_BY_ID[site.id];
  if (!tile) return null;
  const resource = WILD_KINDS[tile.kind].resource;
  return <Modal3D visible title={t(site.name)} maxWidth={420} onClose={onClose}>
    <View style={styles.body}>
      <ValueSm size={13}>{t('Wilderness tile · +{{v1}}% {{v2}}', { v1: Math.round(wildTileBonus(tile) * 100), v2: t(resource) })}</ValueSm>
      <Caption localize size={11}>Your home army takes and holds this tile from War Room › Wilderness. Only you see it.</Caption>
      <Caption size={11}>{t('March: {{v1}} each way', { v1: fmtDuration(site.marchSec * 1000) })}</Caption>
      {held && <Caption localize size={11} ink="good">You hold this tile.</Caption>}
      <Btn3D label={held ? t('Open Wilderness') : t('Plan the attack')} material={held ? 'green' : 'red'} size="sm" fullWidth onPress={onGo} />
    </View>
  </Modal3D>;
}

const styles = StyleSheet.create({ body: { gap: 8 } });
