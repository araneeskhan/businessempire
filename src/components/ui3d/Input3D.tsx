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
import React from 'react';
import { TextInput, Platform, type TextInputProps } from 'react-native';
import { useInk } from './SurfaceContext';
import type { InkRole } from '../../theme/skin';

export interface Input3DProps extends TextInputProps {
  /** Semantic ink for the typed text. Say what it MEANS, not what colour it is. */
  ink?: InkRole;
}

export function Input3D({ ink = 'primary', style, ...rest }: Input3DProps) {
  const palette = useInk();
  return (
    <TextInput
      placeholderTextColor={palette.muted}
      {...rest}
      style={[
        Platform.OS === 'web' ? ({ outlineStyle: 'none', outlineWidth: 0, borderWidth: 0 } as any) : undefined,
        style,
        { color: palette[ink] },
      ]}
    />
  );
}

export default Input3D;
