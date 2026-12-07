/**
 * Friends, beside the World and Alliance rooms (DoA's chat bar): accepted
 * friends with a Message button, incoming requests to accept, and a way to
 * find more players. Reads the existing social RPCs; stores nothing.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { listSocialFriends, respondSocialFriend, type SocialDirectoryPlayer } from '../../lib/comms';
import { Btn3D, Caption, Panel, ValueSm } from '../ui3d';
import { useToast } from '../ui';

export function FriendsPanel({ onMessage }: { onMessage?: (code: string) => void }) {
  const toast = useToast();
  const [list, setList] = useState<SocialDirectoryPlayer[] | null>(null);
  const [error, setError] = useState(false);
  const busy = useRef(false);
  const refresh = useCallback(async () => {
    try { setList(await listSocialFriends()); setError(false); } catch { setError(true); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const respond = async (code: string, accept: boolean) => {
    if (busy.current) return;
    busy.current = true;
    try { await respondSocialFriend(code, accept); toast.show({ variant: 'success', title: accept ? 'Friend added' : 'Request declined' }); await refresh(); }
    catch { toast.show({ variant: 'warning', title: 'Action not confirmed' }); }
    finally { busy.current = false; }
  };

  const incoming = (list ?? []).filter(p => p.relationship === 'incoming');
  const friends = (list ?? []).filter(p => p.relationship === 'accepted');
  return <View style={st.wrap}>
    {error && <Caption localize ink="warn">Friends are unavailable right now.</Caption>}
    {list === null && !error && <Caption localize>Loading friends...</Caption>}
    {incoming.length > 0 && <Panel flush title="Friend requests" headerTone="gold">
      {incoming.map((p, index) => <Panel.Row key={p.player_code} first={index === 0} style={st.row}>
        <Avatar name={p.username} />
        <View style={st.text}><ValueSm size={13} numberOfLines={1}>{p.username}</ValueSm><Caption size={10} numberOfLines={1}>{p.empire_name}</Caption></View>
        <Btn3D label="Accept" size="sm" material="green" onPress={() => { void respond(p.player_code, true); }} />
        <Btn3D label="Decline" size="sm" material="steel" onPress={() => { void respond(p.player_code, false); }} />
      </Panel.Row>)}
    </Panel>}
    {list !== null && <Panel flush title="Friends">
      {!friends.length && <Panel.Row first style={st.row}>
        <Caption localize size={11} containerStyle={st.text}>No friends yet. Find players and send a request.</Caption>
        {onMessage && <Btn3D label="Find players" size="sm" material="teal" onPress={() => onMessage('')} />}
      </Panel.Row>}
      {friends.map((p, index) => <Panel.Row key={p.player_code} first={index === 0} style={st.row}>
        <Avatar name={p.username} />
        <View style={st.text}><ValueSm size={13} numberOfLines={1}>{p.username}</ValueSm><Caption size={10} numberOfLines={1}>{p.empire_name}</Caption></View>
        {onMessage && <Btn3D label="Message" size="sm" material="teal" onPress={() => onMessage(p.player_code)} />}
      </Panel.Row>)}
    </Panel>}
  </View>;
}

function Avatar({ name }: { name: string }) {
  return <View style={st.avatar}><ValueSm size={14} style={st.avatarText}>{(name || '?').slice(0, 1).toUpperCase()}</ValueSm></View>;
}

const st = StyleSheet.create({
  wrap: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  text: { flex: 1, minWidth: 0, gap: 2 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#3C7F8C', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF' },
});
