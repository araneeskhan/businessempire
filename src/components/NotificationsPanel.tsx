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

import { useGameStore } from '../store/gameStore';
import { selectNotifications } from '../store/notificationSelector';
import {
  visibleNotifications, pruneSnoozes, snoozeUntil, severityCounts, actionableCount,
  SEVERITY_LABEL, SNOOZE_MS,
  type NotifDef, type NotifSeverity, type NotifTab,
} from '../data/notifications';
import { useScreenNow } from '../context/ClockContext';
import { useSkinThemeName } from '../theme/skinTheme';
import { haptics } from '../theme/haptics';
import {
  Modal3D, Panel, Well, Btn3D, Icon3D, Slot3D,
  T3D, Value, ValueSm, BodyBold, Caption, Label,
  type MaterialName, type InkRole, type GlyphName,
} from './ui3d';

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
const SEV_INK: Record<NotifSeverity, InkRole> = {
  critical: 'bad', warn: 'warn', opportunity: 'good', info: 'soft',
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
  React.useEffect(() => {
    const refresh = () => {
      const s = useGameStore.getState();
      const now = Date.now();
      const all = selectNotifications(s, now);
      const next = actionableCount(visibleNotifications(all, s.notifSnoozes, now));
      setCount(prev => (prev === next ? prev : next));
    };
    refresh();
    const t = setInterval(refresh, 5_000);
    return () => clearInterval(t);
  }, []);
  return count;
}

export interface NotificationsPanelProps {
  visible: boolean;
  onClose: () => void;
  /** Navigate to a tab. The panel closes itself first. */
  onGoTab: (tab: NotifTab) => void;
  /** Opens the CEO decision modal, which the Dashboard owns. */
  onOpenCeoEvent: () => void;
}

export function NotificationsPanel({
  visible, onClose, onGoTab, onOpenCeoEvent,
}: NotificationsPanelProps) {
  useScreenNow(REFRESH_MS);
  const light = useSkinThemeName() === 'light';

  const now = Date.now();
  const state = useGameStore.getState();
  const all = visible ? selectNotifications(state, now) : [];
  const snoozes = state.notifSnoozes;
  const list = visibleNotifications(all, snoozes, now);
  const counts = severityCounts(list);
  const hidden = all.length - list.length;

  const claimDailyBonus = useGameStore(st => st.claimDailyBonus);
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
    const pruned = pruneSnoozes(s.notifSnoozes, selectNotifications(s), Date.now());
    if (Object.keys(pruned).length !== Object.keys(s.notifSnoozes).length) setNotifSnoozes(pruned);
  }, [visible, setNotifSnoozes]);

  const act = useCallback((n: NotifDef) => {
    haptics.tap();
    if (n.intent === 'claimDaily') { claimDailyBonus(); onClose(); return; }
    if (n.intent === 'openCeoEvent') { onClose(); onOpenCeoEvent(); return; }
    onClose();
    onGoTab(n.tab);
  }, [claimDailyBonus, onClose, onGoTab, onOpenCeoEvent]);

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
      titleIcon={<Icon3D name="warning" size={20} material="paper" flat />}
      headerTone={counts.critical > 0 ? 'red' : counts.warn > 0 ? 'orange' : 'blue'}
      scrollable
      maxWidth={480}
      footer={
        <View style={s.footer}>
          {list.length > 0 && (
            <Btn3D label="Snooze all" material="slate" size="md" style={s.flex1} onPress={snoozeAll} />
          )}
          <Btn3D label="Close" material="steel" size="md" style={s.flex1} onPress={onClose} />
        </View>
      }
    >
      <Panel padding={14} elevation="lg">
        <Label>Inbox</Label>
        <T3D
          variant="hero"
          size={26}
          ink={counts.critical > 0 ? 'bad' : counts.warn > 0 ? 'warn' : counts.opportunity > 0 ? 'good' : 'soft'}
        >
          {headline}
        </T3D>
        <Caption size={11}>
          {list.length === 0
            ? 'Nothing needs your attention right now.'
            : 'Sorted by what it costs you to ignore.'}
        </Caption>

        <View style={s.totals}>
          <Well style={s.flex1} contentStyle={s.cell}>
            <Value size={16} ink={counts.critical ? 'bad' : 'muted'}>{counts.critical}</Value>
            <Label size={9} align="center">Urgent</Label>
          </Well>
          <Well style={s.flex1} contentStyle={s.cell}>
            <Value size={16} ink={counts.warn ? 'warn' : 'muted'}>{counts.warn}</Value>
            <Label size={9} align="center">Warnings</Label>
          </Well>
          <Well style={s.flex1} contentStyle={s.cell}>
            <Value size={16} ink={counts.opportunity ? 'good' : 'muted'}>{counts.opportunity}</Value>
            <Label size={9} align="center">To collect</Label>
          </Well>
        </View>
      </Panel>

      {list.length === 0 && (
        <View style={s.emptyBox}>
          <Slot3D size={56} material="slate" icon={<Icon3D name="star" size={27} material="slate" />} />
          <BodyBold align="center">All caught up</BodyBold>
          <Caption align="center" size={11}>
            {hidden > 0
              ? `${hidden} snoozed — they come back on their own.`
              : 'Nothing to claim, nothing going wrong.'}
          </Caption>
        </View>
      )}

      {groups.map(g => (
        <View key={g.sev}>
          <View style={s.sectionTitle}>
            <T3D variant="label" size={11} ink={SEV_INK[g.sev]}>{SEVERITY_LABEL[g.sev]}</T3D>
            <Caption size={11}>{g.rows.length}</Caption>
          </View>
          <Panel flush>
            {g.rows.map((n, i) => (
              <View key={n.id} style={i > 0 ? (light ? s.dividerLight : s.dividerDark) : undefined}>
                <NotifRow row={n} onAct={act} onSnooze={snooze} />
              </View>
            ))}
          </Panel>
        </View>
      ))}

      {/*
        Snoozed rows are COUNTED, never hidden silently. A player who has
        dismissed six things and sees an empty bell would reasonably conclude
        the game has nothing to tell them.
      */}
      {hidden > 0 && list.length > 0 && (
        <Caption size={10} align="center" style={s.footnote}>
          {hidden} snoozed · critical items return within {Math.round(SNOOZE_MS.critical / 60_000)} min
        </Caption>
      )}
    </Modal3D>
  );
}

function NotifRow({ row, onAct, onSnooze }: {
  row: NotifDef;
  onAct: (n: NotifDef) => void;
  onSnooze: (n: NotifDef) => void;
}) {
  const mat = SEV_MATERIAL[row.severity];
  return (
    // No accessibilityRole on the outer Pressable: it contains its own snooze
    // Pressable, and RN-Web turns a role of "button" into a real <button>,
    // which cannot legally nest another. Same rule as PropertyCard.
    <Pressable onPress={() => onAct(row)} accessibilityLabel={`${row.title}. ${row.body}`}>
      <View style={s.row}>
        <Slot3D size={38} material={mat} icon={<Icon3D name={row.glyph as GlyphName} size={19} material={mat} />} />
        <View style={s.rowBody}>
          <BodyBold size={13} numberOfLines={1}>{row.title}</BodyBold>
          <Caption size={11} numberOfLines={2}>{row.body}</Caption>
          <Caption size={9} ink="muted" numberOfLines={1}>Go to {row.tab}</Caption>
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
              notification as a bug. */}
          <ValueSm size={10} ink="muted">LATER</ValueSm>
        </Pressable>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  flex1: { flex: 1 },
  footer: { flexDirection: 'row', gap: 8 },
  totals: { flexDirection: 'row', gap: 8, marginTop: 12 },
  cell: { alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 8 },
  sectionTitle: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 4, marginTop: 10, marginBottom: 4,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10 },
  rowBody: { flex: 1, minWidth: 0, gap: 2 },
  snoozeBtn: { paddingHorizontal: 6, paddingVertical: 4 },
  emptyBox: { alignItems: 'center', gap: 8, paddingVertical: 28 },
  footnote: { marginTop: 10 },
  dividerDark:  { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: 'rgba(255,255,255,0.10)' },
  dividerLight: { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: 'rgba(0,0,0,0.10)' },
});

export default NotificationsPanel;
