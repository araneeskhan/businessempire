/**
 * CoachmarkContext — lightweight ref-registration system for the spotlight tutorial.
 *
 * Key → step mapping (see CoachmarkOverlay.tsx's STEPS catalogue for full copy):
 *   'empire-tab'           → step 1  (Empire tab icon in the bottom bar)
 *   'buy-first-property'   → step 2  (BUY button on the first affordable PropertyCard)
 *   'property-card'        → step 3  (first owned property card)
 *   'sub-businesses'       → step 4  (sub-businesses section in PropertyDetailModal)
 *   'portfolio-tab'        → step 5  (Portfolio tab icon)
 *   'portfolio-highlight'  → step 6  (Portfolio's internal sub-tab bar)
 *   'hq-tab'               → step 7  (HQ tab icon)
 *   'hq-highlight'         → step 8  (HQ's internal sub-tab bar)
 *   'crime-tab'            → step 9  (Crime tab icon — closing step, previews the
 *                                     tab rather than expecting a visit since
 *                                     Crime is locked until Lv 10)
 */

import React, {
  createContext, useContext, useRef, useCallback, RefObject,
} from 'react';
import { View } from 'react-native';

export type CoachmarkKey =
  | 'empire-tab' | 'buy-first-property' | 'property-card' | 'sub-businesses'
  | 'portfolio-tab' | 'portfolio-highlight'
  | 'hq-tab' | 'hq-highlight'
  | 'crime-tab'
  | 'boss-order';
type RegMap = Partial<Record<CoachmarkKey, RefObject<View | null>>>;

interface CoachmarkCtx {
  register:        (key: CoachmarkKey, ref: RefObject<View | null>) => void;
  unregister:      (key: CoachmarkKey, ref?: RefObject<View | null>) => void;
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

  const unregister = useCallback((key: CoachmarkKey, ref?: RefObject<View | null>) => {
    // A departing scene must not erase the same tutorial target in the new scene.
    if (!ref || map.current[key] === ref) delete map.current[key];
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

/**
 * Attach a View ref to a coachmark key. Unregisters on unmount.
 * Pass `null`/`undefined` for callers that only sometimes have a key to
 * register (e.g. one tab-bar item component shared across every tab) — the
 * hook still runs unconditionally per the rules of hooks, it just no-ops.
 */
export function useRegisterCoachmark(key: CoachmarkKey | null | undefined, ref: RefObject<View | null>) {
  const { register, unregister } = useCoachmarkContext();

  React.useEffect(() => {
    if (!key) return;
    register(key, ref);
    return () => unregister(key, ref);
  }, [key, ref, register, unregister]);
}
