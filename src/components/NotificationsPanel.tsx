/**
 * The bell panel.
 *
 * ⚠️ Same selector rule as LedgerTab and CommandTab: `selectNotifications()`
 * builds a fresh array per call, so it is read imperatively via `getState()`
 * and refreshed off `useScreenNow` — `useGameStore(selectNotifications)` would
 * be an infinite render loop.
 *
 * ⚠️ And it only reads while the panel is OPEN. The list walks the contract
 * board, the stock catalogue and all 56 goals; the Dashboard re-renders every
 * second, so computing it inline there (as the previous version did) paid that
 * cost once a second for a panel that is closed almost all of the time. The
 * bell's own badge is served by the far cheaper `useNotifBadge` below.
 */
import React, { useCallback, useMemo } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { useIsFocused } from '@react-navigation/native';

import { useGameStore } from '../store/gameStore';
import { useAuthStore } from '../store/authStore';
import { worldUnreadCount, useWorldInbox } from '../store/worldStore';
import { WorldBrief } from './world/WorldBrief';
import type { OperationsSection } from './EmpireOperations';
import type { ControlSection } from './ControlNetwork';
import { selectNotifications } from '../store/notificationSelector';
import { armyFocus, scopeArmyNotifications } from '../lib/armyNavigation';
import {
  visibleNotifications, pruneSnoozes, snoozeUntil, severityCounts, actionableCount,
  SEVERITY_LABEL, SNOOZE_MS, FOCUS_LABEL,
  type NotifDef, type NotifSeverity, type NotifTab, type NotifFocus,
} from '../data/notifications';
import { useScreenNow } from '../context/ClockContext';
import { useToast } from './ui/Toast';
import { haptics } from '../theme/haptics';
import {
  Modal3D, Panel, Well, Surface3D, Btn3D, Icon3D, Slot3D,
  T3D, Value, ValueSm, BodyBold, Caption, Label,
  glyphOn, useSurface,
  type MaterialName, type GlyphName,
} from './ui3d';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../i18n/LocalizedText";



/**
 * Severity → colour.
 *
 * `opportunity` is GREEN, not grey: uncollected value is the most rewarding row
 * on the board, and grey reads as "disabled" — the same trap the action-button
 * rule and the Command board's idle rows both document.
 */
const SEV_MATERIAL: Record<NotifSeverity, MaterialName> = {
  critical: 'red', warn: 'orange', opportunity: 'green', info: 'blue',
};
/**
 * Severity -> the mark on its section band.
 *
 * The four groups were headed by a floating 11px small-caps label sitting
 * DIRECTLY ON THE CANVAS, tinted `warn` / `bad` — small saturated text on the
 * light backdrop is the lowest-contrast pairing this kit can produce, and the
 * headerless `<Panel flush>` beneath it meant a section had no visible top at
 * all. They are real header bands now, so the severity is carried by a lit
 * accent strip the way it is on every other card in the app.
 */
const SEV_GLYPH: Record<NotifSeverity, GlyphName> = {
  critical: 'warning', warn: 'bell', opportunity: 'gift', info: 'star',
};

/** Nothing in the list changes faster than a countdown label. */
const REFRESH_MS = 10_000;

/**
 * The bell badge, on the cheap path.
 *
 * Polls like `useTabBadges` rather than subscribing, for the same reason: the
 * count is time-dependent (`completesAt <= now`) so a subscription cannot
 * capture it anyway, and returning the previous number when nothing moved means
 * the header skips the re-render entirely.
 */
export function useNotifBadge(): number {
  const [count, setCount] = React.useState(0);
  const isFocused = useIsFocused();
  React.useEffect(() => {
    if (!isFocused) return;
    const refresh = () => {
      const s = useGameStore.getState();
      const now = Date.now();
      const all = selectNotifications(s, now);
      const userId = useAuthStore.getState().user?.id;
      const inbox = useWorldInbox.getState();
      const incoming = inbox.userId === userId ? inbox.snapshot?.incoming.length ?? 0 : 0;
      const next = actionableCount(visibleNotifications(all, s.notifSnoozes, now)) + worldUnreadCount(userId) + incoming;
      setCount(prev => (prev === next ? prev : next));
    };
    refresh();
    const t = setInterval(refresh, 5_000);
    return () => clearInterval(t);
  }, [isFocused]);
  return count;
}

export interface NotificationsPanelProps {
  visible: boolean;
  onClose: () => void;
  /**
   * Navigate to a tab, and to a section INSIDE it when the row names one.
   * The panel closes itself first.
   */
  onGoTab: (tab: NotifTab, focus?: NotifFocus) => void;
  /** Opens the CEO decision modal, which the Dashboard owns. */
  onOpenCeoEvent: () => void;
  onOpenOperations?: (section: OperationsSection) => void;
  onOpenControl?: (section: ControlSection) => void;
  onOpenWorld?: () => void;
}

export function NotificationsPanel({
  visible, onClose, onGoTab, onOpenCeoEvent, onOpenWorld, onOpenOperations, onOpenControl,
}: NotificationsPanelProps) {
  useScreenNow(visible ? REFRESH_MS : 60_000);

  const now = Date.now();
  const state = useGameStore.getState();
  const userId = useAuthStore(s => s.user?.id);
  const all = visible ? scopeArmyNotifications(selectNotifications(state, now), !!userId) : [];
  const snoozes = state.notifSnoozes;
  const list = visibleNotifications(all, snoozes, now);
  const counts = severityCounts(list);
  const hidden = all.length - list.length;
  const headerMat: MaterialName =
    counts.critical > 0 ? 'red' : counts.warn > 0 ? 'orange' : 'blue';

  const claimDailyBonus = useGameStore(st => st.claimDailyBonus);
  const toast = useToast();
  const snoozeNotification = useGameStore(st => st.snoozeNotification);
  const setNotifSnoozes = useGameStore(st => st.setNotifSnoozes);

  /**
   * Garbage-collect on open, not on write.
   *
   * An entry dies when it expires OR when its condition stops firing. Without
   * the second, paying a tax bill and getting a new one inside the snooze
   * window would have the new warning silently eaten by the old snooze.
   */
  React.useEffect(() => {
    if (!visible) return;
    const s = useGameStore.getState();
    const notifSnoozes = s.notifSnoozes ?? {};
    const pruned = pruneSnoozes(notifSnoozes, selectNotifications(s), Date.now());
    if (Object.keys(pruned).length !== Object.keys(notifSnoozes).length) setNotifSnoozes(pruned);
  }, [visible, setNotifSnoozes]);

  /**
   * ⚠️ ACTING ON A ROW SNOOZES IT — it does not delete it.
   *
   * Tapping a row and coming back to find it still sitting there reads as the
   * tap having done nothing, so the row has to leave the list. But it leaves it
   * the ONLY way this module allows: through `snoozeUntil`, on the same clock
   * "Later" uses. A permanent dismissal on tap would be exactly the defect this
   * file's header documents — a tax bill silenced forever by one curious tap
   * while the penalty keeps accruing.
   *
   * So the row disappears now and returns on its own if the player looked and
   * did not fix it. `pruneSnoozes` drops the entry the moment the condition
   * stops firing, which is what makes the common case — tap, act, done — leave
   * nothing behind at all.
   */
  const act = useCallback((n: NotifDef) => {
    haptics.tap();
    snoozeNotification(n.id, snoozeUntil(n.severity, Date.now()));
    if (n.intent === 'claimDaily') {
      const earned = claimDailyBonus();
      onClose();
      toast.show(earned > 0
        ? { variant: 'success', title: 'Daily bonus claimed', amount: earned }
        : { variant: 'info', title: 'Daily bonus already claimed' });
      return;
    }
    if (n.intent === 'openDeliveries' || n.intent === 'openStories') { onClose(); onOpenOperations?.(n.intent === 'openDeliveries' ? 'deliveries' : 'stories'); return; }
    if (n.intent === 'openTenants' || n.intent === 'openOperationsRecord') { onClose(); onOpenOperations?.(n.intent === 'openTenants' ? 'leases' : 'record'); return; }
    if (n.intent === 'openControlSites' || n.intent === 'openControlRivals') { onClose(); onOpenControl?.(n.intent === 'openControlSites' ? 'territory' : 'rivals'); return; }
    if (n.intent === 'openCeoEvent') { onClose(); onOpenCeoEvent(); return; }
    if (n.intent === 'openWorldVenues') { onClose(); if (onOpenWorld) onOpenWorld(); else onGoTab('Dashboard'); return; }
    onClose();
    onGoTab(n.tab, n.focus);
  }, [claimDailyBonus, onClose, onGoTab, onOpenCeoEvent, onOpenOperations, onOpenControl, onOpenWorld, snoozeNotification, toast]);

  const snooze = useCallback((n: NotifDef) => {
    haptics.tap();
    snoozeNotification(n.id, snoozeUntil(n.severity, Date.now()));
  }, [snoozeNotification]);

  const snoozeAll = useCallback(() => {
    haptics.tap();
    const t = Date.now();
    const next = { ...useGameStore.getState().notifSnoozes };
    for (const n of list) next[n.id] = snoozeUntil(n.severity, t);
    setNotifSnoozes(next);
  }, [list, setNotifSnoozes]);

  // Grouped, so the panel reads as four short lists rather than one long one.
  const groups = useMemo(() => {
    const order: NotifSeverity[] = ['critical', 'warn', 'opportunity', 'info'];
    return order
      .map(sev => ({ sev, rows: list.filter(n => n.severity === sev) }))
      .filter(g => g.rows.length > 0);
  }, [list]);

  const headline =
    counts.critical > 0 ? `${counts.critical} needs you now`
    : counts.warn > 0 ? `${counts.warn} to deal with`
    : counts.opportunity > 0 ? `${counts.opportunity} to collect`
    : list.length > 0 ? 'Nothing urgent'
    : 'All clear';

  return (
    <Modal3D
      visible={visible}
      onClose={onClose}
      title="Notifications"
      // `material="paper"` was hard-coded, so the glyph was white-on-orange in
      // one state and near-invisible in another; `glyphOn` is the rule the kit
      // states for Icon3D, which (unlike T3D) does not flip itself.
      titleIcon={<Icon3D name="bell" size={20} material={glyphOn(headerMat)} flat />}
      headerTone={headerMat}
      scrollable
      maxWidth={480}
      footer={
        <View style={s.footer}>
          {/*
            These two wore each other's colours. "Snooze all" WRITES to every
            row in the list and had `slate`, which the action-button rule
            reserves for "you cannot press this"; "Close" only dismisses the
            sheet and had `steel` — the panel BODY material — which made the
            do-nothing button the most saturated thing on screen.
          */}
          {list.length > 0 && (
            <Btn3D
              label="Snooze all"
              sublabel={`${list.length} row${list.length === 1 ? '' : 's'}`}
              material="blue"
              size="md"
              style={s.flex1}
              onPress={snoozeAll}
            />
          )}
          <Btn3D label="Close" material="purple" size="md" style={s.flex1} onPress={onClose} />
        </View>
      }
    >
      {onOpenWorld && <WorldBrief compact onOpen={() => { onClose(); onOpenWorld(); }}
        onOpenArmy={tab => { onClose(); onGoTab('Army', armyFocus(tab)); }} />}
      <Panel padding={14} elevation="lg">
        <Label localize>Inbox</Label>
        <T3D
          variant="hero"
          size={26}
          ink={counts.critical > 0 ? 'bad' : counts.warn > 0 ? 'warn' : counts.opportunity > 0 ? 'good' : 'soft'}
        >
          {headline}
        </T3D>
        <Caption localize size={11}>
          {list.length === 0
            ? 'Nothing needs your attention right now.'
            : 'Sorted by what it costs you to ignore.'}
        </Caption>

        <View style={s.totals}>
          <Well style={s.flex1} contentStyle={s.cell}>
            <Value size={16} ink={counts.critical ? 'bad' : 'muted'}>{counts.critical}</Value>
            <Label localize size={9} align="center">Urgent</Label>
          </Well>
          <Well style={s.flex1} contentStyle={s.cell}>
            <Value size={16} ink={counts.warn ? 'warn' : 'muted'}>{counts.warn}</Value>
            <Label localize size={9} align="center">Warnings</Label>
          </Well>
          <Well style={s.flex1} contentStyle={s.cell}>
            <Value size={16} ink={counts.opportunity ? 'good' : 'muted'}>{counts.opportunity}</Value>
            <Label localize size={9} align="center">To collect</Label>
          </Well>
        </View>
      </Panel>

      {list.length === 0 && (
        <View style={s.emptyBox}>
          {/* A `slate` glyph on a `slate` slot face traces its own container's
              outline — the "same material inside the same material" defect. */}
          <Slot3D size={56} material="green" icon={<Icon3D name="sparkle" size={27} material={glyphOn('green')} />} />
          <BodyBold localize align="center">All caught up</BodyBold>
          <Caption localize align="center" size={11}>
            {hidden > 0
              ? <GameLocalizedMessage message={"{{v1}} snoozed — they come back on their own."} values={{v1: (hidden)}} />
              : 'Nothing to claim, nothing going wrong.'}
          </Caption>
        </View>
      )}

      {groups.map(g => (
        <Panel
          key={g.sev}
          flush
          style={s.group}
          headerTone={SEV_MATERIAL[g.sev]}
          title={SEVERITY_LABEL[g.sev]}
          titleIcon={<Icon3D name={SEV_GLYPH[g.sev]} size={18} material={glyphOn(SEV_MATERIAL[g.sev])} />}
          titleRight={<T3D variant="badge" size={13} stroke={0}>{String(g.rows.length)}</T3D>}
        >
          {g.rows.map((n, i) => (
            <NotifRow key={n.id} row={n} first={i === 0} onAct={act} onSnooze={snooze} />
          ))}
        </Panel>
      ))}

      {/*
        Snoozed rows are COUNTED, never hidden silently. A player who has
        dismissed six things and sees an empty bell would reasonably conclude
        the game has nothing to tell them.
      */}
      {hidden > 0 && list.length > 0 && (
        <Caption localize size={10} align="center" style={s.footnote}><GameLocalizedMessage2 message={"{{v1}} snoozed · critical items return within {{v2}} min"} values={{v1: (hidden), v2: (Math.round(SNOOZE_MS.critical / 60_000))}} /></Caption>
      )}
    </Modal3D>
  );
}

/** "Tap to open · Legal › Vault" — verb, screen, panel. */
function destLabel(row: NotifDef): string {
  if (row.intent === 'openWorldVenues') return 'Tap to open World venues';
  if (row.intent === 'claimDaily') return 'Tap to claim';
  if (row.intent === 'openCeoEvent') return 'Tap to decide';
  const where = row.focus ? `${row.tab} › ${FOCUS_LABEL[row.focus]}` : row.tab;
  return `Tap to open · ${where}`;
}

function NotifRow({ row, first, onAct, onSnooze }: {
  row: NotifDef;
  first: boolean;
  onAct: (n: NotifDef) => void;
  onSnooze: (n: NotifDef) => void;
}) {
  const mat = SEV_MATERIAL[row.severity];
  // Derived from the panel this row is actually sitting in, not from the global
  // theme — the pattern `Panel.Row` already follows. The two hard-coded
  // divider styles it replaces were picked by a `useSkinThemeName()` read at
  // the top of the screen, which is the wrong question: what matters is the
  // tone of the SURFACE, and a pinned-tone panel would have got it backwards.
  const surface = useSurface();
  const hairline = surface.tone === 'light' ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.10)';
  return (
    // No accessibilityRole on the outer Pressable: it contains its own snooze
    // Pressable, and RN-Web turns a role of "button" into a real <button>,
    // which cannot legally nest another. Same rule as PropertyCard.
    <Pressable
      onPress={() => onAct(row)}
      accessibilityLabel={`${row.title}. ${row.body}`}
      style={first ? undefined : { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: hairline }}
    >
      <View style={s.row}>
        {/* The glyph was drawn in the SLOT'S OWN MATERIAL, so a red alert icon
            sat on a red face and every row's badge rendered as a blank
            coloured square. `glyphOn` is the fix the kit already publishes. */}
        <Slot3D size={38} material={mat} icon={<Icon3D name={row.glyph as GlyphName} size={19} material={glyphOn(mat)} />} />
        <View style={s.rowBody}>
          <BodyBold localize size={13} numberOfLines={1}>{row.title}</BodyBold>
          <Caption localize size={11} numberOfLines={2}>{row.body}</Caption>
          {/*
            "Go to Legal" named a screen and said nothing about the row being
            pressable — the whole surface is a target, and the only control that
            LOOKED like one was the button that dismisses it. This says the verb
            first and then the destination, down to the panel: the row is now the
            one place the player can read what the tap will actually do.
          */}
          <View style={s.destRow}>
            <Icon3D name="arrowRight" size={9} material={mat} flat />
            <Caption size={9} ink="muted" numberOfLines={1} containerStyle={s.shrink}>
              {destLabel(row)}
            </Caption>
          </View>
        </View>
        <Pressable
          hitSlop={10}
          onPress={() => onSnooze(row)}
          style={s.snoozeBtn}
          accessibilityRole="button"
          accessibilityLabel={`Snooze ${row.title}`}
        >
          {/* "Later", not "✕". The row is not being deleted — it comes back,
              and the label has to say so or the player will read a returning
              notification as a bug.

              It was bare `ink="muted"` text, which is the one treatment in this
              kit that reads as a caption rather than a control — on a row whose
              whole surface is already tappable, nothing said this word did
              something different. It is a raised pill now. */}
          <Surface3D material="blue" radius={7} depth={2} stroke={1.5} grow={false} contentStyle={s.snoozeBox}>
            <T3D localize variant="label" size={9} stroke={0}>Later</T3D>
          </Surface3D>
        </Pressable>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  flex1: { flex: 1 },
  shrink: { flexShrink: 1 },
  destRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 },
  footer: { flexDirection: 'row', gap: 8 },
  totals: { flexDirection: 'row', gap: 8, marginTop: 12 },
  cell: { alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 8 },
  group: { marginTop: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10 },
  rowBody: { flex: 1, minWidth: 0, gap: 2 },
  snoozeBtn: { paddingVertical: 2 },
  snoozeBox: { paddingHorizontal: 9, paddingVertical: 5 },
  emptyBox: { alignItems: 'center', gap: 8, paddingVertical: 28 },
  footnote: { marginTop: 10 },
});

export default NotificationsPanel;
