import { useCallback, useContext, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import { ClockActivityContext } from '../context/ClockContext';

const listeners = new Set<() => void>();
let subscription: ReturnType<typeof AppState.addEventListener> | null = null;
const foreground = () => AppState.currentState !== 'background' && AppState.currentState !== 'inactive';
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!subscription) subscription = AppState.addEventListener('change', () => listeners.forEach(notify => notify()));
  return () => {
    listeners.delete(listener);
    if (!listeners.size) { subscription?.remove(); subscription = null; }
  };
}

/** Also works on auth/loading surfaces outside a navigator. */
export function useAnimationActivity() {
  const navigation = useContext(NavigationContext), active = useContext(ClockActivityContext);
  const subscribeFocus = useCallback((notify: () => void) => {
    const focus = navigation?.addListener('focus', notify), blur = navigation?.addListener('blur', notify);
    return () => { focus?.(); blur?.(); };
  }, [navigation]);
  const getFocused = useCallback(() => navigation?.isFocused() ?? true, [navigation]);
  const focused = useSyncExternalStore(subscribeFocus, getFocused, getFocused);
  return useSyncExternalStore(subscribe, foreground, foreground) && focused && active;
}
