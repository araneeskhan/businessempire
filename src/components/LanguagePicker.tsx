import React, { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Check, ChevronDown, Languages } from 'lucide-react-native';
import { Btn3D, Modal3D } from './ui3d';
import { t, useLanguageState } from '../i18n';
import { languageInfo } from '../i18n/languages';
import { GameLanguageSelector } from './GameLanguageSelector';
import { directionProps } from '../i18n/layoutDirection';
import { useOverlayDismissal } from './GameModal';
import { DistrictScreen } from './town/DistrictScreen';

export function LanguageOptions({ onSelected, maxGridHeight }: { onSelected?: () => void; maxGridHeight?: number }) {
  return <GameLanguageSelector onSelected={onSelected} maxGridHeight={maxGridHeight} />;
}

/** Settings is already a native modal, so use its existing drill-down pattern. */
export function LanguageSettings({ onBack }: { onBack: () => void }) {
  const state = useLanguageState();
  useOverlayDismissal(true, () => { if (!state.saving) onBack(); });
  return <DistrictScreen district="HQ" compact title="Language" onBack={state.saving ? undefined : onBack} style={directionProps(languageInfo(state.code).rtl?'rtl':'ltr',s.screen).style}>
    <View style={s.options}><GameLanguageSelector layout="rows" /></View>
    <View style={s.footer}><Btn3D label="Done" material="green" fullWidth disabled={state.saving}
      icon={<Check size={18} color="#FFFFFF" />} onPress={onBack} /></View>
  </DistrictScreen>;
}

export function LanguagePicker({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const state = useLanguageState();
  const current = languageInfo(state.code);
  const { height } = useWindowDimensions();
  const close = () => { if (!state.saving) setOpen(false); };
  return <>
    <Btn3D label={current.nativeName} accessibilityLabel={t('Choose language')} material="steel"
      size={compact ? 'sm' : 'md'} fullWidth={!compact} onPress={() => setOpen(true)}
      icon={<Languages size={17} color="#FFFFFF" />} trailing={<ChevronDown size={14} color="#FFFFFF" />} />
    <Modal3D visible={open} title={t('Choose language')} onClose={close}
      maxWidth={460} maxBodyHeight={600} footer={<Btn3D label="Done" material="green" fullWidth disabled={state.saving} onPress={close} />}>
      <View style={{ height: Math.max(160, Math.min(420, height - 240)) }}><GameLanguageSelector layout="rows" /></View>
    </Modal3D>
  </>;
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  options: { paddingHorizontal: 14, paddingVertical: 10, flex: 1 },
  footer: { paddingHorizontal: 16, paddingBottom: 20, maxWidth: 592, width: '100%', alignSelf: 'center' },
});
