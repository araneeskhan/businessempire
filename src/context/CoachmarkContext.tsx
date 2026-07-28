/**
 * CoachmarkContext — lightweight ref-registration system for the spotlight tutorial.
 *
 * Key → step mapping:
 *   'buy-first-property'  → step 1  (BUY button on the first affordable PropertyCard)
 *   'property-card'       → step 2  (first owned property card)
 *   'sub-businesses'      → step 3  (sub-businesses section in PropertyDetailModal)
 */

import React, {
  createContext, useContext, useRef, useCallback, RefObject,
} from 'react';
import { View } from 'react-native';

export type CoachmarkKey = 'buy-first-property' | 'property-card' | 'sub-businesses';
type RegMap = Partial<Record<CoachmarkKey, RefObject<View | null>>>;

interface CoachmarkCtx {
  register:        (key: CoachmarkKey, ref: RefObject<View | null>) => void;
  unregister:      (key: CoachmarkKey) => void;
  getRef:          (key: CoachmarkKey) => RefObject<View | null> | undefined;
  /** Called by CoachmarkOverlay so it can re-measure when a new ref registers */
  setOnRegister:   (cb: ((key: CoachmarkKey) => void) | null) => void;
}

const Ctx = createContext<CoachmarkCtx>({
  register:      () => {},
  unregister:    () => {},
  getRef:        () => undefined,
  setOnRegister: () => {},
});

export function CoachmarkProvider({ children }: { children: React.ReactNode }) {
  const map        = useRef<RegMap>({});
  const onRegister = useRef<((key: CoachmarkKey) => void) | null>(null);

  const register = useCallback((key: CoachmarkKey, ref: RefObject<View | null>) => {
    map.current[key] = ref;
    onRegister.current?.(key);
  }, []);

  const unregister = useCallback((key: CoachmarkKey) => {
    delete map.current[key];
  }, []);

  const getRef = useCallback((key: CoachmarkKey) => map.current[key], []);

  const setOnRegister = useCallback(
    (cb: ((key: CoachmarkKey) => void) | null) => { onRegister.current = cb; },
    [],
  );

  return (
    <Ctx.Provider value={{ register, unregister, getRef, setOnRegister }}>
      {children}
    </Ctx.Provider>
  );
}

export function useCoachmarkContext() {
  return useContext(Ctx);
}

/** Attach a View ref to a coachmark key. Unregisters on unmount. */
export function useRegisterCoachmark(key: CoachmarkKey, ref: RefObject<View | null>) {
  const { register, unregister } = useCoachmarkContext();

  React.useEffect(() => {
    register(key, ref);
    return () => unregister(key);
  }, [key, ref, register, unregister]);
}
