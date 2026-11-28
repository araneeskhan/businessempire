/**
 * Deep-linking INSIDE a tab.
 *
 * `navigation.navigate('Legal')` lands the player on whatever inner tab Legal
 * happened to be showing — which, for a notification that says "Income garnished
 * for tax debt", is a second search rather than an answer. The bell was already
 * one tap from the right screen and still zero taps from the right *panel*.
 *
 * ⚠️ THIS IS NOT REACT-NAVIGATION PARAMS, DELIBERATELY.
 *
 * Every hub in this app owns its inner section as plain `useState` — `active`
 * in Empire and Portfolio, `tab` in Legal/HQ/Crime, `active` + a nested `tab` in
 * Army. Routing that through params would mean lifting six independent pieces of
 * screen state into the navigator, giving every one of them a URL and a history
 * entry, so a back press would start walking inner tabs. A one-shot request that
 * a screen consumes and clears keeps the state where it lives.
 *
 * It is a module-level external store for the same reason `theme/skinTheme.ts`
 * is one: the requester (a modal rendered by DashboardScreen) and the consumer
 * (a screen that may not even be mounted yet) share no provider.
 *
 * ⚠️ A REQUEST IS CONSUMED EXACTLY ONCE. The tab navigator keeps screens mounted
 * after their first visit, so the target may already be alive (it hears the
 * emit) or may mount a frame later (it reads the pending value on mount). Both
 * paths clear the request, so re-entering a tab by hand never re-applies a jump
 * the player made ten minutes ago.
 */
import { useEffect, useRef } from 'react';

import type { NotifTab, NotifFocus } from '../data/notifications';

export interface FocusRequest {
  tab: NotifTab;
  /** Absent requests the tab's main district instead of a nested page. */
  focus?: NotifFocus;
}

let pending: FocusRequest | null = null;
const subs = new Set<() => void>();

/** Call immediately BEFORE `navigation.navigate(tab)`. */
export function requestFocus(req: FocusRequest): void {
  pending = req;
  subs.forEach(f => f());
}

/**
 * Screen hook: run `apply(focus)` when a request naming this tab arrives.
 *
 * `apply` is held in a ref so a screen can pass an inline arrow without
 * re-subscribing on every render — the subscription's identity must not depend
 * on the callback's, or a request emitted during that render window is missed.
 */
export function useFocusSection(tab: NotifTab, apply: (focus: NotifFocus) => void, openHub?: () => void): void {
  const applyRef = useRef(apply);
  applyRef.current = apply;
  const hubRef = useRef(openHub);
  hubRef.current = openHub;

  useEffect(() => {
    const run = () => {
      if (!pending || pending.tab !== tab) return;
      const focus = pending.focus;
      pending = null;                 // cleared BEFORE apply, so a setState that
      if (focus) applyRef.current(focus); // re-renders cannot re-enter this.
      else hubRef.current?.();
    };
    run();
    subs.add(run);
    return () => { subs.delete(run); };
  }, [tab]);
}

/** Test seam — never called by the app. */
export function __resetNavFocus(): void {
  pending = null;
  subs.clear();
}
