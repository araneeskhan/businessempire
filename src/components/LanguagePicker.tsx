import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Check, ChevronDown, Languages } from 'lucide-react-native';
import { Btn3D, Header3D, Modal3D } from './ui3d';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GameBackground } from './ui/GameBackground';
import { t, useLanguageState } from '../i18n';
import { languageInfo } from '../i18n/languages';
import { GameLanguageSelector } from './GameLanguageSelector';
import { directionProps } from '../i18n/layoutDirection';

export function LanguageOptions({ onSelected, maxGridHeight }: { onSelected?: () => void; maxGridHeight?: number }) {
  return <GameLanguageSelector onSelected={onSelected} maxGridHeight={maxGridHeight} />;
}

/** Settings is already a native modal, so use its existing drill-down pattern. */
export function LanguageSettings({ onBack }: { onBack: () => void }) {
  const state = useLanguageState();
  return <GameBackground><SafeAreaView {...directionProps(languageInfo(state.code).rtl ? 'rtl' : 'ltr', s.screen)}>
    <Header3D title="Language" onBack={state.saving ? undefined : onBack} />
    <View style={s.options}><LanguageOptions /></View>
    <View style={s.footer}><Btn3D label="Done" material="green" fullWidth disabled={state.saving}
      icon={<Check size={18} color="#FFFFFF" />} onPress={onBack} /></View>
  </SafeAreaView></GameBackground>;
}

export function LanguagePicker({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const state = useLanguageState();
  const current = languageInfo(state.code);
  const close = () => { if (!state.saving) setOpen(false); };
  return <>
    <Btn3D label={current.nativeName} accessibilityLabel={t('Choose language')} material="steel"
      size={compact ? 'sm' : 'md'} fullWidth={!compact} onPress={() => setOpen(true)}
      icon={<Languages size={17} color="#FFFFFF" />} trailing={<ChevronDown size={14} color="#FFFFFF" />} />
    <Modal3D visible={open} title={t('Choose language')} onClose={close}
      maxWidth={460} maxBodyHeight={600} footer={<Btn3D label="Done" material="green" fullWidth disabled={state.saving} onPress={close} />}>
      <LanguageOptions />
    </Modal3D>
  </>;
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  options: { padding: 16, flex: 1 },
  footer: { paddingHorizontal: 16, paddingBottom: 20, maxWidth: 592, width: '100%', alignSelf: 'center' },
});
