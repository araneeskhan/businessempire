/**
 * Input3D — a TextInput whose colour comes from the surface it sits on.
 *
 * `TextInput` is the one place the kit's "contrast is structural" rule leaked.
 * Every other text node goes through <T3D>, which reads SurfaceContext and
 * resolves dark-on-light or light-on-dark automatically. A raw TextInput has
 * no such wiring, so three screens hard-coded `color: '#FFFFFF'` — and since
 * `<Well>` renders LIGHT when nested in a light panel (and the whole app can be
 * switched to the light theme), that made typed text white-on-near-white.
 * Placeholders had the same problem: they were pinned to `inkOnDark.muted`.
 *
 * The resolved colour is applied AFTER the caller's `style` on purpose. Callers
 * own layout, font and size; they do not own contrast, because that is exactly
 * the decision that kept being got wrong.
 *
 * Must be rendered INSIDE the surface it belongs to (a <Well>, <Panel>…), since
 * that is what publishes the material. Outside any 3D surface the context
 * defaults to `steel`, i.e. the dark canvas.
 */
import React, { useState } from 'react';
import { TextInput, Platform, StyleSheet, type TextInputProps } from 'react-native';
import { useInk } from './SurfaceContext';
import type { InkRole } from '../../theme/skin';
import { localizedFont, translateLabel, useLanguage } from '../../i18n';

export interface Input3DProps extends TextInputProps {
  /** Semantic ink for the typed text. Say what it MEANS, not what colour it is. */
  ink?: InkRole;
  /** Composite controls can draw one focus ring around their entire frame. */
  focusOutline?: boolean;
}

export function Input3D({ ink = 'primary', focusOutline = true, style, ...rest }: Input3DProps) {
  const palette = useInk();
  const language = useLanguage();
  const [focused,setFocused]=useState(false);
  const literalDirection = ['email-address', 'numeric', 'number-pad', 'decimal-pad', 'phone-pad'].some(key => key === rest.keyboardType)
    || rest.secureTextEntry;
  const inputStyle = StyleSheet.flatten(style);
  return (
    <TextInput
      placeholderTextColor={palette.muted}
      {...rest}
      onFocus={event=>{setFocused(true);rest.onFocus?.(event);}}
      onBlur={event=>{setFocused(false);rest.onBlur?.(event);}}
      placeholder={rest.placeholder ? translateLabel(rest.placeholder) : undefined}
      accessibilityLabel={rest.accessibilityLabel ? translateLabel(rest.accessibilityLabel) : undefined}
      style={[
        Platform.OS === 'web' ? ({ outlineStyle: 'none', outlineWidth: 0, borderWidth: 0 } as any) : undefined,
        {fontFamily:'Nunito_600SemiBold',fontSize:16},style,
        Platform.OS==='web'&&focused&&focusOutline?({outlineStyle:'solid',outlineWidth:2,outlineColor:palette.money,outlineOffset:3}as any):undefined,
        { color: palette[ink] },
        localizedFont(language.code,{fontFamily:'Nunito_600SemiBold',...inputStyle}),
        { writingDirection: literalDirection ? 'ltr' : language.rtl ? 'rtl' : 'auto', textAlign: inputStyle?.textAlign ?? (literalDirection || !language.rtl ? 'left' : 'right') },
      ]}
    />
  );
}

export default Input3D;
