import { useCallback, useState } from 'react';
import { Platform } from 'react-native';

/** Pointer focus stays quiet; keyboard focus remains visible and accessible. */
export function useButtonFocus() {
  const [focusVisible, setFocusVisible] = useState(false);
  const clear = useCallback(() => setFocusVisible(false), []);
  const onFocus = useCallback((event: { currentTarget?: unknown }) => {
    const target = event.currentTarget as { matches?: (selector: string) => boolean } | null;
    setFocusVisible(target?.matches ? target.matches(':focus-visible') : true);
  }, []);
  const onKeyDown = useCallback((event: { key?: string; target?: unknown; currentTarget?: unknown }) => {
    if (event.target === event.currentTarget && event.key && !['Shift', 'Control', 'Alt', 'Meta', 'Escape'].includes(event.key)) {
      setFocusVisible(true);
    }
  }, []);
  return {
    focusVisible,
    focusProps: Platform.OS === 'web' ? { onFocus, onBlur: clear, onPointerDown: clear, onKeyDown } : {},
  };
}
