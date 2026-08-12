/**
 * NemesisCard — Cassian Vale's presence on the Dashboard.
 *
 * Deliberately sits directly under the city: the panel above shows what you
 * built, this one shows the man taking a cut of it. The skim percentage is the
 * headline number because it is the only figure in the game that goes DOWN
 * when you ignore it, and the objective underneath it is always the answer.
 *
 * Reads the store, renders. All rules live in `data/nemesis.ts` and all state
 * transitions in `store/slices/nemesisSlice.ts` — nothing here decides
 * anything, so the balance cannot drift into a component.
 */
import React, { useCallback, useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable } from 'react-native';

import { useGameStore } from '../store/gameStore';
import { VALE, chapterFor, FINAL_CHAPTER, MAX_GRUDGE, type NemesisMessage } from '../data/nemesis';
import { haptics } from '../theme/haptics';
import { fmt } from '../theme/tokens';
import {
  Panel, Well, Btn3D, Bar3D, Slot3D, Modal3D,
  T3D, Value, ValueSm, Body, BodyBold, Caption, Label,
} from './ui3d';

function relTime(at: number, now: number): string {
  const s = Math.max(0, Math.floor((now - at) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

const KIND_MATERIAL: Record<NemesisMessage['kind'], 'purple' | 'red' | 'gold' | 'blue' | 'green'> = {
  taunt: 'purple',
  raid: 'red',
  chapter: 'gold',
  intel: 'blue',
  victory: 'green',
};

function Inbox({ open, onClose }: { open: boolean; onClose: () => void }) {
  const inbox = useGameStore(s => s.nemesisInbox);
  const stolen = useGameStore(s => s.nemesisStolen);
  const now = Date.now();

  return (
    <Modal3D visible={open} onClose={onClose} title="Messages">
      {stolen > 0 && (
        <Well contentStyle={s.stolenWell}>
          <Caption size={11}>Taken from you so far</Caption>
          <ValueSm size={14} ink="bad">{fmt(stolen)}</ValueSm>
        </Well>
      )}
      <ScrollView style={s.inboxScroll} showsVerticalScrollIndicator={false}>
        {inbox.length === 0 && (
          <Caption size={12} align="center">Nothing yet. That is not reassuring.</Caption>
        )}
        {inbox.map(m => (
          <Well key={m.id} style={s.msg} contentStyle={s.msgInner} material={KIND_MATERIAL[m.kind]}>
            <View style={s.msgHead}>
              <Label size={9}>{m.kind === 'raid' ? 'RAID' : m.kind === 'intel' ? 'INTEL' : VALE.name.toUpperCase()}</Label>
              <Caption size={10}>{relTime(m.at, now)}</Caption>
            </View>
            <Body size={12}>{m.body}</Body>
          </Well>
        ))}
      </ScrollView>
    </Modal3D>
  );
}

export function NemesisCard() {
  const introduced = useGameStore(s => s.nemesisIntroduced);
  const chapterIdx = useGameStore(s => s.nemesisChapter);
  const grudge = useGameStore(s => s.nemesisGrudge);
  const defeated = useGameStore(s => s.nemesisDefeated);
  const battleWon = useGameStore(s => s.nemesisBattleWon);
  // ⚠️ Every selector here MUST return a primitive.
  //
  // `nemesisGate()` builds a fresh object on each call, and zustand compares
  // snapshots by reference — selecting it directly gave "The result of
  // getSnapshot should be cached" followed by an infinite render loop that
  // took the whole Dashboard down. Pulling the three fields out separately
  // keeps every comparison a value comparison.
  //
  // Calling it three times is cheap on purpose: its only expensive input,
  // `netWorth`, is memoised on (state identity, 200ms) in derived.ts, so the
  // repeat calls within one render collapse to a single walk.
  const gateCurrent = useGameStore(s => s.nemesisGate()?.current ?? 0);
  const gateTarget = useGameStore(s => s.nemesisGate()?.target ?? 1);
  const gateMet = useGameStore(s => s.nemesisGate()?.met ?? false);
  const skimPct = useGameStore(s => s.nemesisSkimPct());
  const unread = useGameStore(s => s.nemesisUnreadCount());
  const advance = useGameStore(s => s.advanceNemesisChapter);
  const fight = useGameStore(s => s.fightVale);
  const markRead = useGameStore(s => s.markNemesisInboxRead);

  const [inboxOpen, setInboxOpen] = useState(false);
  const [outcome, setOutcome] = useState<null | { won: boolean; lost: number }>(null);

  const openInbox = useCallback(() => {
    haptics.tap();
    setInboxOpen(true);
    markRead();
  }, [markRead]);

  const onFight = useCallback(() => {
    haptics.heavy();
    const r = fight();
    if (!r) return;
    const lost = Object.values(r.attackerLosses).reduce((n, v) => n + v, 0);
    setOutcome({ won: r.outcome === 'attacker_win', lost });
  }, [fight]);

  const onClaim = useCallback(() => {
    haptics.success();
    advance();
  }, [advance]);

  // Vale does not exist until the empire is worth taking. Rendering a locked
  // teaser here would just be noise on a screen that already has plenty.
  if (!introduced) return null;

  const ch = chapterFor(chapterIdx);
  if (!ch) return null;

  if (defeated) {
    return (
      <>
        <Panel title="Cassian Vale" headerTone="green">
          <View style={s.head}>
            <Slot3D size={44} material="green" icon={<T3D variant="title" size={22}>{VALE.emoji}</T3D>} />
            <View style={s.headText}>
              <BodyBold size={13} ink="good">Finished</BodyBold>
              <Caption size={11}>Nobody is skimming you any more.</Caption>
            </View>
            <Btn3D label="Messages" material="slate" onPress={openInbox} />
          </View>
        </Panel>
        <Inbox open={inboxOpen} onClose={() => setInboxOpen(false)} />
      </>
    );
  }

  const gatePct = Math.min(1, Math.max(0, gateCurrent / Math.max(1, gateTarget)));
  const isBattleChapter = ch.garrison != null;
  const canClaim = gateMet;
  // An action button's colour encodes AVAILABILITY, never category — a grey
  // button must always mean "you cannot press this". See CLAUDE.md.
  const actionLabel = canClaim
    ? (chapterIdx >= FINAL_CHAPTER ? 'Take the compound' : 'Settle it')
    : isBattleChapter && !battleWon
      ? 'Attack Vale'
      : `${gateCurrent.toLocaleString()} / ${gateTarget.toLocaleString()}`;
  const actionMaterial = canClaim ? 'green' : isBattleChapter && !battleWon ? 'red' : 'dim';
  const actionEnabled = canClaim || (isBattleChapter && !battleWon);

  return (
    <>
      <Panel title={`Ch.${ch.index} · ${ch.title}`} headerTone="purple">
        <View style={s.head}>
          <Slot3D size={44} material="purple" icon={<T3D variant="title" size={22}>{VALE.emoji}</T3D>} />
          <View style={s.headText}>
            <BodyBold size={13}>{VALE.name}</BodyBold>
            <Caption size={11} numberOfLines={2}>{ch.subtitle}</Caption>
          </View>
          <Pressable onPress={openInbox} accessibilityRole="button" accessibilityLabel="Vale messages">
            <Well contentStyle={s.mail}>
              <T3D variant="body" size={16}>✉️</T3D>
              {unread > 0 && (
                <View style={s.dot}><Label size={9} ink="primary">{unread > 9 ? '9+' : unread}</Label></View>
              )}
            </Well>
          </Pressable>
        </View>

        {/* The skim is the headline: the one number that worsens by itself. */}
        <View style={s.statRow}>
          <Well style={s.flex1} contentStyle={s.stat}>
            <Value size={16} ink="bad">{(skimPct * 100).toFixed(1)}%</Value>
            <Label size={9} align="center">Of your income</Label>
          </Well>
          <Well style={s.flex1} contentStyle={s.stat}>
            <Value size={16} ink={grudge > 66 ? 'bad' : grudge > 33 ? 'warn' : 'soft'}>
              {Math.round(grudge)}
            </Value>
            <Label size={9} align="center">Grudge</Label>
          </Well>
        </View>
        <Bar3D
          value={Math.min(1, grudge / MAX_GRUDGE)}
          material={grudge > 66 ? 'red' : 'orange'}
          height={10}
          style={s.mt6}
        />

        <Well style={s.mt10} contentStyle={s.objective}>
          <View style={s.msgHead}>
            <Label size={9}>Objective</Label>
            <Caption size={10}>{ch.gate.hint}</Caption>
          </View>
          <BodyBold size={12}>{ch.gate.label}</BodyBold>
          <Bar3D
            value={gatePct}
            material={gateMet ? 'green' : 'blue'}
            height={16}
            label={`${Math.round(gatePct * 100)}%`}
            style={s.mt6}
          />
        </Well>

        <Btn3D
          label={actionLabel}
          material={actionMaterial}
          muted={!actionEnabled}
          disabled={!actionEnabled}
          fullWidth
          style={s.mt10}
          onPress={canClaim ? onClaim : onFight}
        />
      </Panel>

      <Inbox open={inboxOpen} onClose={() => setInboxOpen(false)} />

      <Modal3D
        visible={!!outcome}
        onClose={() => setOutcome(null)}
        title={outcome?.won ? 'His line broke' : 'His line held'}
      >
        <Body size={13}>
          {outcome?.won
            ? 'You are through. Settle the chapter to finish it.'
            : 'What came back is being counted. Rebuild and go again.'}
        </Body>
        <Caption size={11} style={s.mt6}>
          {outcome ? `${outcome.lost.toLocaleString()} of your troops did not come home.` : ''}
        </Caption>
        <Btn3D label="Close" material="slate" fullWidth style={s.mt10} onPress={() => setOutcome(null)} />
      </Modal3D>
    </>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headText: { flex: 1, minWidth: 0, gap: 2 },
  mail: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  dot: {
    position: 'absolute', top: -4, right: -4, minWidth: 16, height: 16, borderRadius: 8,
    backgroundColor: '#EF4444', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3,
  },
  statRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  stat: { alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 8 },
  objective: { gap: 4, padding: 10 },
  msgHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  flex1: { flex: 1 },
  mt6: { marginTop: 6 },
  mt10: { marginTop: 10 },
  inboxScroll: { maxHeight: 380 },
  msg: { marginBottom: 8 },
  msgInner: { gap: 4, padding: 10 },
  stolenWell: { alignItems: 'center', gap: 2, paddingVertical: 8, marginBottom: 10 },
});

export default NemesisCard;
