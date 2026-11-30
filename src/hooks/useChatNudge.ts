/**
 * Listens to a private Realtime chat topic (supabase/world_chat_live.sql) and
 * calls `onNudge` when a new message lands. The broadcast carries only an id;
 * the caller re-reads through its normal function, so blocks still apply.
 *
 * Returns whether the channel is live, so the caller can slow its poll to a
 * safety net (data/worldChat.ts `chatPollMs`). Joins only while `enabled` and
 * the app is active; leaves on background, blur or topic change. Any failure
 * simply leaves `live` false and the caller keeps polling at full speed.
 */
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { supabase } from '../lib/supabase';

export function useChatNudge(topic: string | null, enabled: boolean, onNudge: () => void): boolean {
  const [live, setLive] = useState(false);
  // 'unknown' at cold start on Android counts as foreground; only background leaves.
  const [active, setActive] = useState(AppState.currentState !== 'background');
  const nudge = useRef(onNudge); nudge.current = onNudge;

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => setActive(state !== 'background'));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    setLive(false);
    if (!topic || !enabled || !active) return;
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    void (async () => {
      try { await supabase.realtime.setAuth(); } catch { return; }
      if (cancelled) return;
      channel = supabase.channel(topic, { config: { private: true } })
        .on('broadcast', { event: 'new' }, () => nudge.current())
        .subscribe(status => {
          if (cancelled) return;
          setLive(status === 'SUBSCRIBED');
          if (status === 'SUBSCRIBED') nudge.current();   // catch up on anything sent while joining
        });
    })();
    return () => { cancelled = true; setLive(false); if (channel) void supabase.removeChannel(channel); };
  }, [topic, enabled, active]);

  return live;
}
