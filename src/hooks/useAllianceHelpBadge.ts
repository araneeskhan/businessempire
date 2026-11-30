/**
 * The Alliance tab's badge: how many teammates' jobs you can still help with
 * right now (data/allianceHelp.ts `openForMe`). Without it the alliance's one
 * daily-habit feature was invisible until you happened to open the Help tab.
 *
 * Polls `alliance_help_list` every HELP_BADGE_POLL_MS while signed in and the
 * app is not backgrounded. Any failure (no alliance, offline) shows no badge —
 * a badge must never be a guess.
 */
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { readAllianceHelp } from '../lib/allianceHelp';
import { openForMe } from '../data/allianceHelp';

export const HELP_BADGE_POLL_MS = 60_000;

export function useAllianceHelpBadge(signedIn: boolean): number {
  const [count, setCount] = useState(0);
  const [active, setActive] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => setActive(state !== 'background'));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!signedIn) { setCount(0); return; }
    if (!active) return;
    let cancelled = false;
    const read = async () => {
      try {
        const feed = await readAllianceHelp();
        if (!cancelled) setCount(openForMe(feed?.requests ?? [], Date.now()).length);
      } catch { if (!cancelled) setCount(0); }
    };
    void read();
    const timer = setInterval(read, HELP_BADGE_POLL_MS);
    return () => { cancelled = true; clearInterval(timer); };
  }, [signedIn, active]);
  return count;
}
