import React, { useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Check, Globe2 } from 'lucide-react-native';
import { Caption, Slot3D, Surface3D, ValueSm } from './ui3d';
import { useSkinTheme } from '../theme/skinTheme';
import { haptics } from '../theme/haptics';
import { setLanguage, useLanguageState } from '../i18n';
import { LANGUAGES, languageInfo, type LanguageCode } from '../i18n/languages';
import { directionProps } from '../i18n/layoutDirection';

const MARKS: Record<LanguageCode, string> = {
  en: 'EN', es: 'ES', fr: 'FR', 'pt-BR': 'BR', 'zh-Hans': '中',
  it: 'IT', tr: 'TR', ar: 'ع', hi: 'हि', ur: 'ا',
};
const nativeFont = Platform.OS === 'ios' ? 'System' : 'sans-serif';

/** One shared selector; language preferences never modify a player's save. */
export function GameLanguageSelector({ onSelected, maxGridHeight }: { onSelected?: () => void; maxGridHeight?: number }) {
  const state = useLanguageState();
  const theme = useSkinTheme();
  const { height } = useWindowDimensions();
  const busy = useRef(false);
  const [focused, setFocused] = useState<LanguageCode | null>(null);
  const current = languageInfo(state.code);
  const light = theme.name === 'light';
  const accent = light ? '#147E71' : '#6BE3C5';
  async function choose(code: LanguageCode) {
    if (busy.current || state.saving) return;
    if (code === state.code && !state.error) { onSelected?.(); return; }
    busy.current = true;
    haptics.tap();
    try {
      if (await setLanguage(code)) { haptics.success(); onSelected?.(); }
    } finally { busy.current = false; }
  }
  return <View {...directionProps(current.rtl ? 'rtl' : 'ltr', s.root)}>
    <View style={s.preview} testID="language-preview" accessibilityLiveRegion="polite">
      <Slot3D size={54} material="gold" icon={<Globe2 size={29} color="#FFFFFF" />} />
      <View style={s.previewCopy}>
        <ValueSm size={22} style={[s.native, { lineHeight: current.systemFont ? 34 : 28, writingDirection: current.rtl ? 'rtl' : 'ltr' }]}>{current.nativeName}</ValueSm>
        <Caption localize size={12} ink="soft">Build Your Empire</Caption>
      </View>
      <View style={s.status}>
        {state.saving ? <ActivityIndicator size="small" color={accent} /> : <Check size={20} strokeWidth={3} color={accent} />}
      </View>
    </View>
    <Surface3D material={theme.panel} radius={8} depth={3} stroke={1} grow={false} contentStyle={s.panel}>
      <ScrollView testID="language-grid-scroll" style={{ maxHeight: maxGridHeight ?? Math.max(140, Math.min(570, height - 300)) }}
        contentContainerStyle={s.choices} showsVerticalScrollIndicator keyboardShouldPersistTaps="handled">
        {LANGUAGES.map((language, index) => {
          const selected = language.code === state.code;
          return <Pressable key={language.code} accessibilityRole="radio"
            accessibilityLabel={language.nativeName + ' (' + language.name + ')'}
            accessibilityState={{ checked: selected, disabled: state.saving }}
            aria-checked={selected}
            onFocus={() => setFocused(language.code)} onBlur={() => setFocused(null)}
            disabled={state.saving} onPress={() => { void choose(language.code); }}
            style={({ pressed }) => [s.row,
              index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: light ? '#92ACBA65' : '#88A6B438' },
              selected && { backgroundColor: light ? '#19B89D17' : '#39D6BC18' },
              focused === language.code && { borderWidth: 2, borderColor: accent }, pressed && !state.saving && s.pressed]}>
            <View style={[s.edge, { backgroundColor: selected ? accent : 'transparent' }]} />
            <View style={[s.mark, { backgroundColor: selected ? accent : light ? '#DDE8EC' : '#34444D',
              borderColor: selected ? accent : light ? '#B3C8D3' : '#536B78' }]}>
              <ValueSm size={13} color={selected ? '#FFFFFF' : light ? '#3C5A68' : '#D9E8EE'} style={s.native}>{MARKS[language.code]}</ValueSm>
            </View>
            <ValueSm size={16} numberOfLines={2} style={[s.native, s.languageName,
              { writingDirection: language.rtl ? 'rtl' : 'ltr', textAlign: current.rtl ? 'right' : 'left' }]}>
              {language.nativeName}
            </ValueSm>
            <View style={[s.selection, { borderColor: selected ? accent : light ? '#94AEBB' : '#66808D', backgroundColor: selected ? accent : 'transparent' }]}>
              {selected && <Check size={13} strokeWidth={3} color="#FFFFFF" />}
            </View>
          </Pressable>;
        })}
      </ScrollView>
    </Surface3D>
    {state.error && <Caption localize ink="bad" accessibilityLiveRegion="polite">Could not save language. Please try again.</Caption>}
  </View>;
}

const s = StyleSheet.create({
  root: { width: '100%', maxWidth: 560, alignSelf: 'center', gap: 14, minHeight: 0 },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 6, paddingHorizontal: 2 },
  previewCopy: { flex: 1, minWidth: 0, gap: 4 },
  status: { width: 26, alignItems: 'center' },
  panel: { overflow: 'hidden' },
  choices: { paddingBottom: 2 },
  row: { minHeight: 54, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 9, gap: 12 },
  edge: { width: 3, position: 'absolute', start: 0, top: 9, bottom: 9, borderRadius: 2 },
  mark: { width: 34, height: 32, borderWidth: 1, borderBottomWidth: 3, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  languageName: { flex: 1, minWidth: 0 },
  selection: { width: 21, height: 21, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  native: { fontFamily: nativeFont, fontWeight: '700', letterSpacing: 0, lineHeight: 24 },
  pressed: { opacity: 0.75 },
});
