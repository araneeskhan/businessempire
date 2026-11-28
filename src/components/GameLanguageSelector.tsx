import React, { useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { Caption, Slot3D, Surface3D, ValueSm } from './ui3d';
import { useSkinTheme } from '../theme/skinTheme';
import { haptics } from '../theme/haptics';
import { fontFamily } from '../theme/tokens';
import { setLanguage, t, useLanguageState } from '../i18n';
import { LANGUAGES, languageInfo, type LanguageCode } from '../i18n/languages';
import { directionProps } from '../i18n/layoutDirection';
import { IllustratedEmblem } from './ui3d/IllustratedEmblem';
import { resolveMaterial } from '../theme/skin';

const MARKS: Record<LanguageCode, string> = {
  en: 'EN', es: 'ES', fr: 'FR', 'pt-BR': 'BR', 'zh-Hans': '中',
  it: 'IT', tr: 'TR', ar: 'ع', hi: 'हि', ur: 'ا',
};
const nativeFont = Platform.OS === 'ios' ? 'System' : 'sans-serif';

/** One shared selector; language preferences never modify a player's save. */
export function GameLanguageSelector({ onSelected, maxGridHeight, layout = 'grid' }: {
  onSelected?: () => void; maxGridHeight?: number; layout?: 'grid' | 'rows';
}) {
  const state = useLanguageState();
  const theme = useSkinTheme();
  const { height } = useWindowDimensions();
  const busy = useRef(false);
  const [focused, setFocused] = useState<LanguageCode | null>(null);
  const current = languageInfo(state.code);
  const light = theme.name === 'light';
  const accent = light ? '#147E71' : '#6BE3C5';
  const rows = layout === 'rows';
  async function choose(code: LanguageCode) {
    if (busy.current || state.saving) return;
    if (code === state.code && !state.error) { onSelected?.(); return; }
    busy.current = true;
    haptics.tap();
    try {
      if (await setLanguage(code)) { haptics.success(); onSelected?.(); }
    } finally { busy.current = false; }
  }
  return <View {...directionProps(current.rtl ? 'rtl' : 'ltr', [s.root, rows && s.rowsRoot])}>
    <View style={s.preview} testID="language-preview" accessibilityLiveRegion="polite">
      <Slot3D size={54} material="gold" icon={<IllustratedEmblem name="globe" size={38} />} />
      <View style={s.previewCopy}>
        <ValueSm size={22} style={[s.native, { lineHeight: current.systemFont ? 34 : 28, writingDirection: current.rtl ? 'rtl' : 'ltr' }]}>{current.nativeName}</ValueSm>
        <Caption localize size={12} ink="soft">Current language</Caption>
      </View>
      <View style={s.status}>
        {state.saving ? <ActivityIndicator size="small" color={accent} /> : <Check size={20} strokeWidth={3} color={accent} />}
      </View>
    </View>
      <ScrollView testID={rows ? 'language-rows-scroll' : 'language-grid-scroll'} nestedScrollEnabled
        style={rows ? [s.rowScroll, { backgroundColor: resolveMaterial(theme.panel).face[0], borderColor: resolveMaterial(theme.panel).stroke }]
          : { minHeight: 0, flexShrink: 1, maxHeight: maxGridHeight ?? Math.max(140, Math.min(570, height - 300)) }}
        contentContainerStyle={rows ? s.rowChoices : s.choices} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {LANGUAGES.map(language => {
          const selected = language.code === state.code;
          return <Pressable key={language.code} accessibilityRole="radio"
            accessibilityLabel={language.nativeName === language.name ? language.nativeName : language.nativeName + ' (' + language.name + ')'}
            accessibilityState={{ checked: selected, disabled: state.saving }}
            aria-checked={selected}
            onFocus={() => setFocused(language.code)} onBlur={() => setFocused(null)}
            disabled={state.saving} onPress={() => { void choose(language.code); }}
            testID={'language-choice-' + language.code}
            style={({ pressed }) => [rows ? [s.languageRow, { borderBottomColor: focused === language.code ? accent : light ? '#CBD1BA' : '#4C6658',
              backgroundColor: selected ? light ? '#DAEBD7' : '#244B3C' : 'transparent' }]
              : s.tile, { borderColor: focused === language.code ? accent : 'transparent' }, pressed && !state.saving && s.pressed]}>
            {rows ? <>
              <Slot3D size={40} material={selected ? 'teal' : 'blue'} icon={<ValueSm size={15} color="#FFFFFF" style={s.native}>{MARKS[language.code]}</ValueSm>} />
              <View style={s.rowCopy}>
                <ValueSm size={16} style={[s.native, { fontFamily: language.systemFont ? nativeFont : fontFamily.semiBold,
                  writingDirection: language.rtl ? 'rtl' : 'ltr', textAlign: current.rtl ? 'right' : 'left' }]}>{language.nativeName}</ValueSm>
                {language.nativeName !== t(language.name) && <Caption size={11}>{t(language.name)}</Caption>}
              </View>
              <View style={[s.selection, { borderColor: selected ? accent : light ? '#869F8E' : '#89A99A',
                backgroundColor: selected ? accent : 'transparent' }]}>
                {selected && <Check size={13} strokeWidth={3} color={light ? '#FFFFFF' : '#183E35'} />}
              </View>
            </> : <Surface3D material={selected ? 'teal' : theme.panel} radius={8} depth={3} grow={false} contentStyle={s.row}>
            <View style={s.tileTop}>
            <View style={[s.mark, { backgroundColor: selected ? accent : light ? '#DDE8EC' : '#34444D',
              borderColor: selected ? accent : light ? '#B3C8D3' : '#536B78' }]}>
              <ValueSm size={13} color={selected ? '#FFFFFF' : light ? '#3C5A68' : '#D9E8EE'} style={s.native}>{MARKS[language.code]}</ValueSm>
            </View>
            <View style={[s.selection, { borderColor: selected ? accent : light ? '#94AEBB' : '#66808D', backgroundColor: selected ? accent : 'transparent' }]}>
              {selected && <Check size={13} strokeWidth={3} color="#FFFFFF" />}
            </View>
            </View>
            <ValueSm size={15} numberOfLines={2} style={[s.native, s.languageName,
              { writingDirection: language.rtl ? 'rtl' : 'ltr', textAlign: current.rtl ? 'right' : 'left' }]}>
              {language.nativeName}
            </ValueSm>
            <Caption size={11}>{language.name}</Caption>
            </Surface3D>}
          </Pressable>;
        })}
      </ScrollView>
    {state.error && <Caption localize ink="bad" accessibilityLiveRegion="polite">Could not save language. Please try again.</Caption>}
  </View>;
}

const s = StyleSheet.create({
  root: { width: '100%', maxWidth: 560, alignSelf: 'center', gap: 14, minHeight: 0, flexShrink: 1 },
  rowsRoot: { flex: 1 },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 6, paddingHorizontal: 2 },
  previewCopy: { flex: 1, minWidth: 0, gap: 4 },
  status: { width: 26, alignItems: 'center' },
  choices: { paddingBottom: 6, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rowScroll: { flex: 1, minHeight: 0, borderWidth: 1, borderRadius: 6 }, rowChoices: { paddingBottom: 6 },
  languageRow: { width: '100%', minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 12,
    paddingVertical: 11, borderWidth: 2, borderBottomWidth: StyleSheet.hairlineWidth, borderRadius: 6 },
  rowCopy: { flex: 1, minWidth: 0, gap: 2 },
  tile: { flexBasis: '46%', flexGrow: 1, minWidth: 126, borderWidth: 2, borderRadius: 8 },
  row: { height: 132, padding: 10, gap: 4 },
  tileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 3 },
  mark: { width: 34, height: 32, borderWidth: 1, borderBottomWidth: 3, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  languageName: { minWidth: 0, height: 44, lineHeight: 22 },
  selection: { width: 21, height: 21, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  native: { fontFamily: nativeFont, fontWeight: '700', letterSpacing: 0, lineHeight: 24 },
  pressed: { opacity: 0.75 },
});
