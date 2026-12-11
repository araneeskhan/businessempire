/**
 * The small card that opens when a player's shield or name is tapped in any
 * chat room: Add friend · Message · Block, plus Mute and Report when it was
 * opened from a message. Block asks once more before it fires — it is two-way
 * and also stops direct messages.
 */
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ban, Flag, MapPin, MessageCircle, UserPlus, VolumeX, Volume2 } from 'lucide-react-native';
import { Btn3D, Caption, Modal3D, Value } from '../ui3d';
import { useToast } from '../ui';
import { translateLabel } from '../../i18n';
import { requestSocialFriend } from '../../lib/comms';
import { blockChatPlayer, reportChat, type ChatRoom } from '../../lib/chatFeeds';
import { useGameStore } from '../../store/gameStore';
import { ChatShield, TagPill } from './chatShared';
import { userMessage } from '../../lib/userMessage';

export interface ChatPlayer { code: string; name: string; badge?: string; message?: { room: ChatRoom; id: number } }

export function PlayerActionDialog({ player, onClose, onMessage, onViewEstate }: {
  player: ChatPlayer | null; onClose: () => void;
  onMessage: (player: ChatPlayer) => void; onViewEstate?: (code: string) => void;
}) {
  const toast = useToast();
  const muted = useGameStore(s => s.chatMutedCodes);
  const toggleMute = useGameStore(s => s.toggleChatMute);
  const [busy, setBusy] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [requested, setRequested] = useState<string[]>([]);
  const lock = useRef(false);
  useEffect(() => { setConfirmBlock(false); }, [player?.code]);

  const run = async (work: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    try { await work(); } finally { lock.current = false; setBusy(false); }
  };

  const addFriend = () => run(async () => {
    if (!player) return;
    try {
      await requestSocialFriend(player.code);
      setRequested(r => [...r, player.code]);
      toast.show({ variant: 'success', title: translateLabel('Friend request sent') });
    } catch (e) { toast.show({ variant: 'warning', title: translateLabel('Could not update friends'), subtitle: userMessage(e, '') || undefined }); }
  });
  const block = () => run(async () => {
    if (!player) return;
    if (!confirmBlock) { setConfirmBlock(true); return; }
    try {
      await blockChatPlayer(player.code);
      toast.show({ variant: 'success', title: translateLabel('Player blocked') });
      onClose();
    } catch { toast.show({ variant: 'warning', title: translateLabel('Could not block player') }); }
  });
  const report = () => run(async () => {
    if (!player?.message) return;
    try {
      await reportChat(player.message.room, player.message.id, 'abuse');
      toast.show({ variant: 'success', title: translateLabel('Report submitted') });
      onClose();
    } catch (e) { toast.show({ variant: 'warning', title: translateLabel('Could not report'), subtitle: userMessage(e, '') || undefined }); }
  });

  const isMuted = !!player && (muted ?? []).includes(player.code);
  const isRequested = !!player && requested.includes(player.code);
  return <Modal3D visible={!!player} onClose={onClose} title="Player" maxWidth={340} headerTone="steel">
    {player && <View style={s.wrap}>
      <View style={s.head}>
        <ChatShield name={player.name} seed={player.code} size={46} />
        <View style={s.flex}>
          <Value size={18} numberOfLines={1}>{player.name}</Value>
          <View style={s.meta}>
            {!!player.badge && <TagPill label={player.badge} />}
            <Caption size={11}>{player.code}</Caption>
          </View>
        </View>
      </View>
      <View style={s.row}>
        <Btn3D label={isRequested ? 'Requested' : 'Add friend'} icon={<UserPlus size={15} color="#FFFFFF" />} material={isRequested ? 'dim' : 'teal'}
          size="sm" style={s.flex} disabled={busy || isRequested} onPress={() => { void addFriend(); }} />
        <Btn3D label="Message" icon={<MessageCircle size={15} color="#FFFFFF" />} material="blue" size="sm" style={s.flex}
          disabled={busy} onPress={() => { onMessage(player); onClose(); }} />
      </View>
      <Btn3D label={confirmBlock ? 'Tap again to block' : 'Block player'} icon={<Ban size={15} color="#FFFFFF" />} material="red" size="sm" fullWidth
        disabled={busy} onPress={() => { void block(); }} />
      {confirmBlock && <Caption localize size={10} ink="warn">Blocking hides their messages and stops direct messages both ways.</Caption>}
      <View style={s.row}>
        <Btn3D label={isMuted ? 'Unmute' : 'Mute'} icon={isMuted ? <Volume2 size={14} color="#FFFFFF" /> : <VolumeX size={14} color="#FFFFFF" />}
          material="steel" size="xs" style={s.flex} onPress={() => toggleMute(player.code)} />
        {!!player.message && <Btn3D label="Report" icon={<Flag size={13} color="#FFFFFF" />} material="steel" size="xs" style={s.flex}
          disabled={busy} onPress={() => { void report(); }} />}
        {!!onViewEstate && <Btn3D label="Find estate" icon={<MapPin size={13} color="#FFFFFF" />} material="steel" size="xs" style={s.flex}
          onPress={() => { onViewEstate(player.code); onClose(); }} />}
      </View>
    </View>}
  </Modal3D>;
}

const s = StyleSheet.create({
  wrap: { gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  row: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1, minWidth: 0 },
});
