import React from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, X } from 'lucide-react-native';
import AvatarPicker from './AvatarPicker';
import {
  AvatarEmblem, Btn3D, CanvasBackdrop, Caption, Header3D, Icon3D,
  Input3D, Label, SurfaceProvider, Value, Well,
} from './ui3d';
import { getAvatar } from '../data/avatars';
import { useSkinTheme } from '../theme/skinTheme';
import { EMPIRE_NAME_MAX, PLAYER_BIO_MAX, empireName, empireNameError } from '../utils/playerName';

interface Props {
  name: string;
  bio: string;
  avatarId: string;
  canSave: boolean;
  saveStatus?: string;
  onChangeName: (value: string) => void;
  onChangeBio: (value: string) => void;
  onChangeAvatar: (value: string) => void;
  onSave: () => void;
  onClose: () => void;
}

// Stay in the Profile window so Android's keyboard cannot cover a second modal's footer.
export function ProfileIdentityEditor({
  name, bio, avatarId, canSave, saveStatus, onChangeName, onChangeBio, onChangeAvatar, onSave, onClose,
}: Props) {
  const theme = useSkinTheme();
  const insets = useSafeAreaInsets();
  const avatar = getAvatar(avatarId);
  const nameError = empireNameError(name);
  const close = () => { Keyboard.dismiss(); onClose(); };

  return <View style={[styles.overlay, { backgroundColor: theme.canvas.gradient[1] }]} accessibilityViewIsModal>
    <CanvasBackdrop canvas={theme.canvas} />
    <SurfaceProvider material={theme.panel}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Header3D title="Edit Profile" onBack={close} style={styles.page} />
        <ScrollView style={styles.fill} contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>
          <View style={styles.preview}>
            <AvatarEmblem avatar={avatar.id} size={72} material={avatar.material} />
            <View style={styles.details}>
              <Label localize size={10}>YOUR EMPIRE</Label>
              <Value size={18} numberOfLines={2}>{empireName(name)}</Value>
              {!!bio.trim() && <Caption size={12} numberOfLines={2}>{bio.trim()}</Caption>}
            </View>
          </View>
          <View style={styles.field}>
            <View style={styles.fieldHeading}>
              <Label localize size={11}>Empire name</Label>
              <Caption size={10}>{Array.from(name).length}/{EMPIRE_NAME_MAX}</Caption>
            </View>
            <Well contentStyle={styles.inputWell}>
              <Icon3D name="crown" material="gold" size={20} flat />
              <Input3D value={name} onChangeText={onChangeName} style={styles.input}
                accessibilityLabel="Empire name" placeholder="Name your empire"
                maxLength={EMPIRE_NAME_MAX} autoCorrect={false} autoCapitalize="words" returnKeyType="done" />
            </Well>
            {!!nameError && <Caption localize size={11} ink="bad" accessibilityLiveRegion="polite">{nameError}</Caption>}
          </View>
          <View style={styles.field}>
            <View style={styles.fieldHeading}>
              <Label localize size={11}>Player bio</Label>
              <Caption size={10}>{Array.from(bio).length}/{PLAYER_BIO_MAX}</Caption>
            </View>
            <Well contentStyle={[styles.inputWell, styles.bioWell]}>
              <Input3D value={bio} onChangeText={onChangeBio} style={[styles.input, styles.bioInput]}
                accessibilityLabel="Player bio" placeholder="Your story" multiline maxLength={PLAYER_BIO_MAX} />
            </Well>
          </View>
          <AvatarPicker selected={avatarId} onSelect={onChangeAvatar} />
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: Math.max(12, insets.bottom) }]}>
          {!!saveStatus && <Caption localize size={11} ink="warn" style={styles.saveStatus} accessibilityLiveRegion="polite">{saveStatus}</Caption>}
          <View style={styles.footerActions}>
            <Btn3D label="Cancel" icon={<X size={16} color="#FFFFFF" />} material="slate" size="md"
              style={styles.action} contentStyle={styles.compactAction} labelStyle={{fontSize:13}} onPress={close} />
            <Btn3D label="Save Changes" icon={<Check size={16} color="#FFFFFF" />} material="green" size="md"
              style={styles.saveAction} disabled={!canSave} onPress={() => { Keyboard.dismiss(); onSave(); }} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </SurfaceProvider>
  </View>;
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: 20 },
  fill: { flex: 1 },
  page: { width: '100%', maxWidth: 720, alignSelf: 'center' },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', padding: 16, gap: 18, paddingBottom: 24 },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  details: { flex: 1, minWidth: 0, gap: 4 },
  field: { gap: 6 },
  fieldHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  inputWell: { flexDirection: 'row', alignItems: 'center', padding: 12, gap: 10, minHeight: 48 },
  input: { flex: 1, minWidth: 0, fontFamily: 'Nunito_600SemiBold', fontSize: 16, padding: 0 },
  bioWell: { alignItems: 'flex-start' },
  bioInput: { minHeight: 72, textAlignVertical: 'top' },
  footer: { paddingTop: 10, paddingHorizontal: 16 },
  saveStatus: { width: '100%', maxWidth: 688, alignSelf: 'center', marginBottom: 8 },
  footerActions: { width: '100%', maxWidth: 688, alignSelf: 'center', flexDirection: 'row', gap: 10 },
  action: { flex: 1, minWidth: 0 },
  compactAction:{paddingHorizontal:8,gap:5},
  saveAction: { flex: 2, minWidth: 0 },
});
