/**
 * The two pieces every chat room shares (World, Alliance): a message bubble and
 * a composer. One look for every room, so switching rooms never changes how a
 * message reads. Moderation actions open under a bubble when it is tapped.
 */
import React, { memo } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Send } from 'lucide-react-native';
import { Caption, IconBtn3D, Label, Well, useInk } from '../ui3d';
import { t, useLanguage, localizedFont } from '../../i18n';

const AVATAR_COLORS = ['#3C7F8C', '#7A5BA8', '#C0703B', '#4E8A55', '#A8475A', '#4E6A9C'];
function colorFor(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}
const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export const ChatBubble = memo(function ChatBubble({ sender, body, at, mine, open, onPress, actions }: {
  sender: string; body: string; at: string; mine: boolean; open?: boolean; onPress?: () => void; actions?: React.ReactNode;
}) {
  return <View style={[st.line, mine && st.lineMine]}>
    {!mine && <View style={[st.avatar, { backgroundColor: colorFor(sender) }]}>
      <Caption size={12} style={st.avatarText}>{(sender || '?').slice(0, 1).toUpperCase()}</Caption>
    </View>}
    <View style={[st.column, mine && st.columnMine]}>
      <Pressable disabled={!onPress} onPress={onPress} accessibilityRole={onPress ? 'button' : undefined}
        accessibilityHint={onPress ? t('Show message actions') : undefined}>
        <Well style={[st.bubble, mine && st.bubbleMine, open && st.bubbleOpen]} contentStyle={st.bubblePad}>
          <View style={st.head}>
            <Label size={10} ink={mine ? 'good' : 'primary'} numberOfLines={1} containerStyle={st.shrink}>{mine ? t('You') : sender}</Label>
            <Caption size={9}>{time(at)}</Caption>
          </View>
          <Caption size={13} ink="primary">{body}</Caption>
        </Well>
      </Pressable>
      {open && actions && <View style={[st.actions, mine && st.actionsMine]}>{actions}</View>}
    </View>
  </View>;
});

export function ChatComposer({ value, onChangeText, placeholder, onSend, sending, maxLength, accessibilityLabel }: {
  value: string; onChangeText: (v: string) => void; placeholder: string; onSend: () => void; sending?: boolean; maxLength: number; accessibilityLabel: string;
}) {
  const ink = useInk(), language = useLanguage();
  const ready = value.trim().length > 0 && !sending;
  return <View style={st.composer}>
    <Well style={st.field} contentStyle={st.fieldPad}>
      <TextInput style={[st.input, localizedFont(language.code), { color: ink.primary }]} value={value} onChangeText={onChangeText}
        placeholder={placeholder} placeholderTextColor={ink.muted} maxLength={maxLength} multiline accessibilityLabel={accessibilityLabel} />
      {value.length > maxLength * 0.8 && <Caption size={9} ink="muted" align="right">{`${value.trim().length}/${maxLength}`}</Caption>}
    </Well>
    <IconBtn3D icon={<Send size={17} color="#FFFFFF" />} accessibilityLabel={t('Send')} material={ready ? 'teal' : 'dim'}
      size={46} disabled={!ready} onPress={onSend} />
  </View>;
}

const st = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, maxWidth: '100%' },
  lineMine: { justifyContent: 'flex-end' },
  avatar: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  avatarText: { color: '#FFFFFF', fontWeight: '800' },
  column: { maxWidth: '82%', gap: 6 },
  columnMine: { alignItems: 'flex-end' },
  bubble: { minWidth: 120, borderBottomLeftRadius: 4 },
  bubbleMine: { borderBottomLeftRadius: 12, borderBottomRightRadius: 4 },
  bubbleOpen: { opacity: 0.92 },
  bubblePad: { paddingHorizontal: 12, paddingVertical: 8, gap: 3 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'space-between' },
  shrink: { flexShrink: 1, minWidth: 0 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  actionsMine: { justifyContent: 'flex-end' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 4 },
  field: { flex: 1, minWidth: 0 },
  fieldPad: { paddingHorizontal: 12, paddingVertical: 6 },
  input: { minHeight: 34, maxHeight: 110, fontSize: 14, paddingVertical: 4 },
});
