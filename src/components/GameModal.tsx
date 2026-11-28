import React, { createContext, useContext, useEffect, useRef } from 'react';
import { BackHandler, Modal, type ModalProps } from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import { useBannerBlocker } from '../hooks/useBannerPlacement';

type RegisterDismissal = (dismiss: () => void) => () => void;
const ModalDismissal = createContext<RegisterDismissal | null>(null);

/** Native Back is delivered to the enclosing modal while its window is active. */
export function useOverlayDismissal(visible: boolean, dismiss: () => void) {
  const register = useContext(ModalDismissal);
  const navigation = useContext(NavigationContext);
  const latest = useRef(dismiss);
  latest.current = dismiss;
  useEffect(() => {
    if (!visible) return;
    if (register) return register(() => latest.current());
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (navigation && !navigation.isFocused()) return false;
      latest.current();
      return true;
    });
    return () => listener.remove();
  }, [navigation, register, visible]);
}

/** Native dialogs suspend underlying banner inventory, including nested dialogs. */
export function GameModal({ children, onRequestClose, ...props }: ModalProps) {
  useBannerBlocker(props.visible !== false);
  const dismissals = useRef(new Set<() => void>());
  const register = useRef<RegisterDismissal>(dismiss => {
    dismissals.current.add(dismiss);
    return () => { dismissals.current.delete(dismiss); };
  });
  return <Modal {...props} onRequestClose={event => {
    const dismiss = Array.from(dismissals.current).at(-1);
    if (dismiss) dismiss();
    else onRequestClose?.(event);
  }}>
    <ModalDismissal.Provider value={register.current}>{children}</ModalDismissal.Provider>
  </Modal>;
}
