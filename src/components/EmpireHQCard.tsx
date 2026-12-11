/**
 * The Dashboard's pinned card: Empire HQ level + ONE Boss's Order.
 *
 * This is the answer to "the player doesn't know what to do". It always shows
 * exactly one next action with a button that goes to the screen that acts on
 * it, the rest of the next level's checklist, and what the upgrade opens.
 *
 * Perf (budget phones): the expensive half — the HQ snapshot — is read
 * imperatively from `getState()` on a 2s `useScreenNow` tick, which also
 * unsubscribes while the Dashboard is unfocused. Every `useGameStore` selector
 * here returns a primitive (the NemesisCard rule). The card is `memo`'d so the
 * Dashboard's once-a-second re-render (money ticking) never rebuilds it.
 */
import React, { memo, useCallback, useMemo, useRef } from 'react';
import { GLASS, GLASS_INK } from './ui/glass';
import { Pressable, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { requestFocus } from '../lib/navFocus';
import { useGameStore } from '../store/gameStore';
import { selectHQSnapshot, selectHQUpgradeState } from '../store/hqSelector';
import { toNumberSafe } from '../lib/num';
import { useScreenNow } from '../context/ClockContext';
import {  hqLevelDef, hqProgress, isFeatureUnlocked, HQ_MAX_LEVEL, type HQDestination, type HQFeature } from '../data/empireHQ';
import { mainOrder, sideOrders, requirementMessage, type BossOrder } from '../data/bossOrders';
import { protectionStatus, type ProtectionVerdict } from '../data/protection';
import { chapterFor, deriveValeArmy } from '../data/nemesis';
import { compositionPower } from '../data/combat';
import { COMBAT_CLASSES } from '../data/troops';
import { Panel, Btn3D, T3D, Caption, Label, Bar3D, Well, Icon3D, IconBtn3D, Modal3D, type GlyphName } from './ui3d';
import { fmt } from '../theme/tokens';
import { fmtDuration } from '../utils/formatDuration';
import { buildFor, hqBuildSeconds } from '../data/cityBuilder';
import { haptics } from '../theme/haptics';
import { showToastImperative } from '../lib/toastDispatch';
import { t, translateLabel, useLanguage } from '../i18n';
import { useRegisterCoachmark } from '../context/CoachmarkContext';
import { TUTORIAL_BOSS_STEP } from '../data/playerJourney';
import { track } from '../lib/analytics';
import { destinationBucket } from '../data/telemetry';

const FEATURE_LABEL: Record<HQFeature, string> = {
  army: 'Army', crime: 'Crime', legal: 'Legal', ventures: 'Ventures', blackMarket: 'Black Market', auctions: 'Auction House',
};
const SIDE_GLYPH: Record<BossOrder['side'], GlyphName> = { business: 'property', military: 'army', hq: 'crown' };

/** Order copy is English source; string values (HQ titles, Vale objectives) are translated too. */
const say = (o: { message: string; values: Record<string, string | number> }) =>
  t(o.message, Object.fromEntries(Object.entries(o.values).map(([k, v]) => [k, typeof v === 'string' ? translateLabel(v) : v])));
const title = (level: number) => translateLabel(hqLevelDef(level).title);

export interface EmpireHQCardProps {
  onGo: (destination: HQDestination) => void;
}

/** The final tutorial step spotlights whichever pinned-order surface is on screen. */
function useBossOrderCoachmark() {
  const ref = useRef<View>(null);
  const active = useGameStore(s => s.tutorialStep === TUTORIAL_BOSS_STEP);
  useRegisterCoachmark(active ? 'boss-order' : null, ref);
  return ref;
}

/** Shared by the card and the town banner: one imperative snapshot per 2s tick. */
function useHQView() {
  const now = useScreenNow(2_000);
  const hqLevel = useGameStore(s => s.hqLevel);
  const view = useMemo(() => {
    const s = useGameStore.getState();
    const snap = selectHQSnapshot(s);
    const cash = toNumberSafe(s.money);
    const troopCount = COMBAT_CLASSES.reduce((n, id) => n + (s.troops?.[id] ?? 0), 0);
    const ch = s.nemesisIntroduced && !s.nemesisDefeated ? chapterFor(s.nemesisChapter) : null;
    const gate = ch ? s.nemesisGate() : null;
    const vale = ch && gate ? { chapter: ch.index, label: translateLabel(ch.gate.label), kind: ch.gate.kind,
      current: gate.current, target: gate.target, met: gate.met } : null;
    const up = selectHQUpgradeState(s, now);
    return {
      upgradeBlocker: up.building || up.ok ? null : up.blocker,
      protection: isFeatureUnlocked(hqLevel, 'army', s.hqLegacyAccess) ? protectionStatus({
        cashOnHand: cash, vault: s.legalVaultBalance ?? 0, garrisonPower: s.armyPower(),
        threatPower: compositionPower(deriveValeArmy(s.nemesisChapter, troopCount)),
      }) : null,
      progress: hqProgress(hqLevel, snap, cash),
      order: mainOrder(hqLevel, snap, cash, n => fmt(n), vale),
      side: sideOrders(hqLevel, snap, cash, n => fmt(n)),
    };
    // `now` is the refresh clock; the snapshot is read imperatively on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, hqLevel]);
  return { hqLevel, ...view };
}

function useUpgradeAction() {
  const upgradeHQ = useGameStore(s => s.upgradeHQ);
  return useCallback(() => {
    const result = upgradeHQ();
    if (result.ok) {
      haptics.success();
      const opened = hqLevelDef(result.level).unlocks.map(f => translateLabel(FEATURE_LABEL[f])).join(', ');
      showToastImperative({ variant: 'success', title: t('HQ construction started · ready in {{v1}}', { v1: fmtDuration(hqBuildSeconds(result.level) * 1000) }),
        subtitle: opened ? t('Opens when it finishes: {{v1}}', { v1: opened }) : undefined });
    } else {
      haptics.tap();
      showToastImperative({ variant: 'warning', title: translateLabel(result.reason) });
    }
  }, [upgradeHQ]);
}

/** The HQ is under construction: one line that counts down, never a second upgrade button. */
function HQBuildTimer({ endsAt }: { endsAt: number }) {
  const now = useScreenNow(1000);
  return <Btn3D label={t('Upgrading · {{v1}} left', { v1: fmtDuration(Math.max(0, endsAt - now)) })} material="dim" fullWidth size="sm" disabled onPress={() => {}} />;
}

export const EmpireHQCard = memo(function EmpireHQCard({ onGo }: EmpireHQCardProps) {
  useLanguage();
  const { hqLevel, progress, order, side, protection, upgradeBlocker } = useHQView();
  const onUpgrade = useUpgradeAction();
  const coachRef = useBossOrderCoachmark();
  const def = hqLevelDef(hqLevel);
  const next = progress.next;

  const hqBuild = useGameStore(s => buildFor(s.cityBuilds, 'hq')?.endsAt ?? 0);
  const action = hqBuild
    ? <HQBuildTimer endsAt={hqBuild} />
    : order.kind === 'upgrade' && upgradeBlocker
    ? <Btn3D label={translateLabel(upgradeBlocker)} material="dim" fullWidth size="sm" disabled onPress={() => {}} />
    : order.kind === 'upgrade'
    ? <Btn3D label={t('Upgrade HQ · {{v1}}', { v1: fmt(next?.cost ?? 0) })} material="green" fullWidth glow onPress={onUpgrade} />
    : order.kind === 'save'
      ? <Btn3D label={t('Save {{v1}} more', { v1: fmt(Math.max(0, order.target - order.current)) })} muted fullWidth size="sm" onPress={() => haptics.tap()} />
      : order.destination
        ? <Btn3D label="Go" material="teal" fullWidth size="sm"
            trailing={<Icon3D name="arrowRight" size={16} material="paper" flat />}
            onPress={() => { haptics.tap(); track('boss_order_go', { bucket: destinationBucket(order.destination!) }); onGo(order.destination!); }} />
        : null;

  return (
    <Panel padding={14} radius={8}>
      <View style={s.head}>
        <Icon3D name="crown" size={30} material="gold" />
        <View style={s.headCopy}>
          <Label localize>Empire HQ</Label>
          <T3D variant="heading" size={17}>{t('Level {{v1}} · {{v2}}', { v1: def.level, v2: title(def.level) })}</T3D>
        </View>
        <Caption size={11} ink="soft">{`${def.level}/${HQ_MAX_LEVEL}`}</Caption>
      </View>
      {next && <Bar3D value={progress.fraction} material="gold" height={12} style={s.bar}
        label={t('Next: {{v1}}', { v1: title(next.level) })} />}

      <View ref={coachRef} collapsable={false}><Well style={s.order} contentStyle={s.orderInner}>
        <View style={s.orderHead}>
          <Icon3D name={SIDE_GLYPH[order.side]} size={22} material={order.side === 'military' ? 'red' : order.side === 'business' ? 'blue' : 'gold'} />
          <View style={s.headCopy}>
            <Label localize size={9}>Boss's order</Label>
            <T3D variant="value" size={15}>{say(order)}</T3D>
          </View>
        </View>
        {(order.kind === 'requirement' || order.kind === 'save') && <>
          <Bar3D value={order.fraction} material={order.side === 'military' ? 'red' : 'blue'} height={10} style={s.bar} />
          <Caption size={11} ink="soft">{order.kind === 'save'
            ? `${fmt(order.current)} / ${fmt(order.target)}`
            : order.target >= 10_000 ? `${fmt(order.current)} / ${fmt(order.target)}`
              : `${Math.floor(order.current).toLocaleString()} / ${order.target.toLocaleString()}`}</Caption>
        </>}
        {action}
      </Well></View>

      {protection && <ProtectionRow verdict={protection.verdict} atRisk={protection.atRisk} cover={protection.cover} />}

      {next && <View style={s.checklist}>
        {progress.requirements.map(r => {
          const copy = requirementMessage(r, n => fmt(n));
          return <View key={r.metric} style={s.checkRow}>
            <Icon3D name={r.met ? 'star' : 'target'} size={14} material={r.met ? 'green' : 'slate'} flat />
            <Caption size={12} ink={r.met ? 'good' : 'soft'} style={s.checkText}>{say(copy)}</Caption>
          </View>;
        })}
        {next.unlocks.length > 0 && <Caption size={11} ink="money" style={s.unlocks}>
          {t('Unlocks: {{v1}}', { v1: next.unlocks.map(f => translateLabel(FEATURE_LABEL[f])).join(', ') })}
        </Caption>}
      </View>}

      {side.length > 0 && order.kind === 'requirement' && <Caption localize size={10} ink="muted" style={s.footnote}>
        Every HQ level needs both your businesses and your army.
      </Caption>}
    </Panel>
  );
});

const VERDICT_INK: Record<ProtectionVerdict, 'bad' | 'warn' | 'good'> = { exposed: 'bad', partial: 'warn', guarded: 'good' };

/** Protect pillar at a glance: what a raid can reach and how much the army blocks. */
function ProtectionRow({ verdict, atRisk, cover }: { verdict: ProtectionVerdict; atRisk: number; cover: number }) {
  return <View style={s.protect}>
    <Icon3D name="shield" size={18} material={verdict === 'guarded' ? 'green' : verdict === 'partial' ? 'gold' : 'red'} flat />
    <View style={s.headCopy}>
      <Caption size={12} ink={VERDICT_INK[verdict]}>
        {t('Cash at risk {{v1}} · your army blocks {{v2}}% of a raid', { v1: fmt(atRisk), v2: Math.round(cover * 100) })}
      </Caption>
      {verdict !== 'guarded' && <Caption localize size={10} ink="muted">Train troops or bank cash in the Legal › Vault to keep it safe.</Caption>}
    </View>
  </View>;
}

/**
 * Compact pinned order for the illustrated town view (the Dashboard's default
 * screen): HQ level + the one order + one button. Same data as the card.
 */
export const BossOrderBanner = memo(function BossOrderBanner({ onGo }: EmpireHQCardProps) {
  useLanguage();
  const { order } = useHQView();
  const onUpgrade = useUpgradeAction();
  const coachRef = useBossOrderCoachmark();
  const button = order.kind === 'upgrade'
    ? <Btn3D label="Upgrade" material="green" size="sm" glow onPress={onUpgrade} />
    : order.destination
      ? <Btn3D label="Go" material="teal" size="sm" onPress={() => { haptics.tap(); track('boss_order_go', { bucket: destinationBucket(order.destination!) }); onGo(order.destination!); }} />
      : null;
  return (
    // Glass, like everything else that floats over the town (docs/UI_BRIEF.md rule 2).
    <View ref={coachRef} collapsable={false} style={[GLASS, s.banner]}>
      <View style={s.bannerRow}>
        <View style={s.bannerCrest}><Icon3D name="crown" size={20} material="gold" /></View>
        <View style={s.headCopy}>
          <T3D localize variant="caption" size={10} stroke={0} color={GLASS_INK.money} style={s.bannerEyebrow}>Boss's order</T3D>
          <T3D variant="value" size={14} stroke={0} color={GLASS_INK.primary} numberOfLines={2}>{say(order)}</T3D>
          {(order.kind === 'requirement' || order.kind === 'save') &&
            <Bar3D value={order.fraction} material={order.side === 'military' ? 'red' : 'blue'} height={6} style={s.bannerBar} />}
        </View>
        {button}
      </View>
    </View>
  );
});

/**
 * The Home header's way into Empire HQ (UI redesign). HQ lives under the Home
 * tab and had no button of its own: it was only reachable through a Boss's
 * Order or the menu. A dot appears when the next upgrade can be bought now, so
 * the one thing the whole game hangs on is never hidden two taps deep.
 */
export const HQHeaderButton = memo(function HQHeaderButton({ onPress }: { onPress: () => void }) {
  useLanguage();
  const now = useScreenNow(2_000);
  const hqLevel = useGameStore(s => s.hqLevel);
  const ready = useMemo(() => {
    return selectHQUpgradeState(useGameStore.getState(), now).ok;
    // `now` is the refresh clock; the snapshot is read imperatively on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, hqLevel]);
  return <IconBtn3D size={34} material={ready ? 'green' : 'steel'} shape="squircle" testID="town-hq-button"
    accessibilityLabel={ready ? t('Empire HQ, upgrade ready') : t('Empire HQ')} badge={ready ? '!' : undefined}
    style={s.headerBtn} icon={<Icon3D name="hq" size={22} material="paper" flat />}
    onPress={() => { haptics.tap(); onPress(); }} />;
});

/**
 * The Empire HQ district's header strip: level, title and how far the next
 * level is. Tapping it opens the full card (checklist, the one order, what the
 * upgrade opens) in a sheet, so the spine is one tap from the screen named
 * after it. Its Go buttons route like the Dashboard's.
 */
export const HQLevelStrip = memo(function HQLevelStrip() {
  useLanguage();
  const navigation = useNavigation<any>();
  const { hqLevel, progress } = useHQView();
  const [open, setOpen] = React.useState(false);
  const ready = selectHQUpgradeState(useGameStore.getState(), Date.now()).ok;
  const met = progress.requirements.filter(r => r.met).length, total = progress.requirements.length;
  const onGo = useCallback((d: HQDestination) => {
    setOpen(false);
    if (d.tab !== 'Dashboard') requestFocus({ tab: d.tab, focus: d.focus });
    navigation.navigate(d.tab, d.tab === 'Dashboard' ? { view: 'town' } : { townEntry: d.focus || undefined });
  }, [navigation]);
  return <>
    <Pressable accessibilityRole="button" testID="hq-level-strip" onPress={() => { haptics.tap(); setOpen(true); }}
      accessibilityLabel={t('Level {{v1}} · {{v2}}', { v1: hqLevel, v2: title(hqLevel) })}
      style={({ pressed }) => [s.strip, pressed && { opacity: 0.85 }]}>
      <Icon3D name="crown" size={24} material="gold" />
      <View style={s.headCopy}>
        <T3D variant="value" size={14} stroke={0} color="#22352B" numberOfLines={1}>{t('Level {{v1}} · {{v2}}', { v1: hqLevel, v2: title(hqLevel) })}</T3D>
        {progress.next
          ? <Bar3D value={progress.fraction} material="gold" height={6} style={s.bannerBar} />
          : <Caption localize size={11} color="#4A5D50">Your HQ is already at the top level</Caption>}
      </View>
      {progress.next && <View style={[s.stripChip, ready && s.stripChipReady]}>
        <T3D size={11} stroke={0} color={ready ? '#FFFFFF' : '#2B3A2F'} style={s.stripChipText}>{ready ? t('Upgrade') : `${met}/${total}`}</T3D>
      </View>}
    </Pressable>
    {open && <Modal3D visible onClose={() => setOpen(false)} title="Empire HQ" headerTone="gold">
      <EmpireHQCard onGo={onGo} />
    </Modal3D>}
  </>;
});

/**
 * Profile's HQ panel: where the empire stands on the one spine. It shows the
 * checklist and the upgrade when it is ready, but never a Boss's Order "Go" —
 * the Dashboard owns the single next step, and two of them is the defect the
 * one-next-step pass removed.
 */
export const HQProgressSummary = memo(function HQProgressSummary() {
  useLanguage();
  const { hqLevel, progress, order } = useHQView();
  const onUpgrade = useUpgradeAction();
  const def = hqLevelDef(hqLevel);
  const next = progress.next;
  const met = progress.requirements.filter(r => r.met).length;
  return (
    <Panel padding={14} radius={8}>
      <View style={s.head}>
        <Icon3D name="crown" size={30} material="gold" />
        <View style={s.headCopy}>
          <Label localize>Empire HQ</Label>
          <T3D variant="heading" size={17}>{t('Level {{v1}} · {{v2}}', { v1: def.level, v2: title(def.level) })}</T3D>
        </View>
        <Caption size={11} ink="soft">{`${def.level}/${HQ_MAX_LEVEL}`}</Caption>
      </View>
      {next ? <>
        <Bar3D value={progress.fraction} material="gold" height={12} style={s.bar}
          label={t('Next: {{v1}}', { v1: title(next.level) })} />
        <Caption size={11} ink="soft" style={s.unlocks}>
          {t('{{v1}} of {{v2}} requirements met · costs {{v3}}', { v1: met, v2: progress.requirements.length, v3: fmt(next.cost) })}
        </Caption>
        <View style={s.checklist}>
          {progress.requirements.map(r => (
            <View key={r.metric} style={s.checkRow}>
              <Icon3D name={r.met ? 'star' : 'target'} size={14} material={r.met ? 'green' : 'slate'} flat />
              <Caption size={12} ink={r.met ? 'good' : 'soft'} style={s.checkText}>{say(requirementMessage(r, n => fmt(n)))}</Caption>
            </View>
          ))}
          {next.unlocks.length > 0 && <Caption size={11} ink="money" style={s.unlocks}>
            {t('Unlocks: {{v1}}', { v1: next.unlocks.map(f => translateLabel(FEATURE_LABEL[f])).join(', ') })}
          </Caption>}
        </View>
        {order.kind === 'upgrade' && <Btn3D label={t('Upgrade HQ · {{v1}}', { v1: fmt(next.cost) })} material="green"
          fullWidth glow style={s.order} onPress={onUpgrade} />}
      </> : <Caption localize size={12} ink="good" style={s.unlocks}>Your HQ is already at the top level</Caption>}
    </Panel>
  );
});

const s = StyleSheet.create({
  strip: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 12, backgroundColor: 'rgba(250,238,210,0.94)' },
  stripChip: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10, backgroundColor: '#E6D6AE' },
  stripChipReady: { backgroundColor: '#2F8F5B' },
  stripChipText: { fontFamily: 'Nunito_800ExtraBold', fontVariant: ['tabular-nums'] },
  headerBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  banner: { marginTop: 4, paddingVertical: 6, paddingHorizontal: 10 },
  bannerCrest: { width: 30, height: 30, borderRadius: 10, backgroundColor: 'rgba(244,207,126,0.16)', alignItems: 'center', justifyContent: 'center' },
  bannerEyebrow: { fontFamily: 'Nunito_800ExtraBold', letterSpacing: 0.3 },
  bannerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bannerBar: { marginTop: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headCopy: { flex: 1, minWidth: 0, gap: 2 },
  bar: { marginTop: 8 },
  order: { marginTop: 12 },
  orderInner: { padding: 12, gap: 8 },
  orderHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  checklist: { marginTop: 12, gap: 6 },
  protect: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkText: { flex: 1, minWidth: 0 },
  unlocks: { marginTop: 4 },
  footnote: { marginTop: 10 },
});
