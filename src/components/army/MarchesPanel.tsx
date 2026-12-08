/**
 * Everything on the march, in one list (Dragons of Atlantis' march bar):
 * attacks and scouting teams, each with its leg, a progress bar, the time to
 * the next event and — while an attack is still outbound — Recall.
 * Rows come from `data/marchList.ts`; the clock lives here, so only this
 * panel re-renders each second, and only while it is on screen.
 */
import React, { memo, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Swords } from 'lucide-react-native';
import { GLASS, GLASS_INK } from '../ui/glass';
import { useGameStore } from '../../store/gameStore';
import { SPY_MISSION_SEC, type ActiveMarch } from '../../store/slices/armySlice';
import { compositionTotal } from '../../data/combat';
import { marchRows, worldMarchRows, type WorldMarchKind, type WorldMarchSource } from '../../data/marchList';
import { useWorldInbox } from '../../store/worldStore';
import { useAuthStore } from '../../store/authStore';
import { useScreenNow } from '../../context/ClockContext';
import { Bar3D, Btn3D, Caption, Icon3D, Label, Modal3D, Panel, Slot3D, T3D, ValueSm, glyphOn } from '../ui3d';
import { useToast } from '../ui';
import { t } from '../../i18n';
import { fmtDuration } from '../../utils/formatDuration';

export const MAX_MARCHES = 3;

/** How many local marches are out — a primitive, safe to select. */
export function useMarchCount() {
  const main = useGameStore(s => (s.activeMarch ? 1 : 0) + (s.additionalMarches?.length ?? 0));
  const spies = useGameStore(s => s.spyMissions?.length ?? 0);
  const world = useWorldMarchJobs().length;
  return { attacks: main, total: main + spies + world };
}

const NO_JOBS: WorldMarchSource[] = [];
/** Shared-World marches from the last World snapshot (no polling of its own). */
function useWorldMarchJobs(): readonly WorldMarchSource[] {
  const userId = useAuthStore(s => s.user?.id);
  const jobs = useWorldInbox(s => (userId && s.userId === userId ? s.snapshot?.jobs : null) ?? NO_JOBS);
  return useMemo(() => jobs.filter(j => WORLD_MARCH_KINDS.has(j.kind)), [jobs]);
}
const WORLD_MARCH_KINDS: ReadonlySet<string> = new Set(['raid', 'duel', 'spy', 'mine', 'transport', 'objective']);
const WORLD_LABEL: Record<WorldMarchKind, string> = {
  raid: 'World raid', duel: 'World duel', spy: 'World scouting', mine: 'Expedition', transport: 'Supply convoy', objective: 'Alliance objective',
};

export const MarchesPanel = memo(function MarchesPanel({ onPlan, plain = false }: { onPlan?: () => void; plain?: boolean }) {
  const now = useScreenNow(1000);
  const activeMarch = useGameStore(s => s.activeMarch);
  const additional = useGameStore(s => s.additionalMarches);
  const spyMissions = useGameStore(s => s.spyMissions);
  const recallMarch = useGameStore(s => s.recallMarch);
  const toast = useToast();
  const marches = useMemo(() => [activeMarch, ...additional].filter((m): m is ActiveMarch => m !== null), [activeMarch, additional]);
  const rows = marchRows(
    marches.map(m => ({ targetId: m.targetId, targetName: m.targetName, returnsAt: m.returnsAt, startedAt: m.startedAt, recalled: m.recalled, troops: compositionTotal(m.army) })),
    spyMissions.map(m => ({ targetId: m.targetId, targetName: m.targetName, returnsAt: m.returnsAt, spies: m.spies })),
    SPY_MISSION_SEC * 1000, now);
  const worldJobs = useWorldMarchJobs();
  const offset = useWorldInbox(s => s.serverOffset ?? 0);
  const worldRows = worldMarchRows(worldJobs, now + offset);
  const all = [...rows, ...worldRows];

  return (
    <Panel flush title={plain ? undefined : 'Marches'} titleIcon={plain ? undefined : <Icon3D name="army" size={16} material="paper" flat />}
      titleRight={plain ? undefined : <Label size={10}>{t('{{v1}} of {{v2}} slots', { v1: marches.length, v2: MAX_MARCHES })}</Label>}>
      {all.length === 0 && <Panel.Row first style={st.row}>
        <Caption localize size={11} containerStyle={st.text}>No troops on the march.</Caption>
        {onPlan && <Btn3D label="Plan an attack" size="sm" material="red" onPress={onPlan} />}
      </Panel.Row>}
      {all.map((r, index) => {
        const material = r.kind === 'world' ? 'teal' : r.kind === 'scout' ? 'purple' : r.phase === 'returning' ? 'green' : 'red';
        const left = fmtDuration(Math.max(0, r.legEndsAt - (r.kind === 'world' ? now + offset : now)));
        const status = r.kind === 'world'
          ? `${t(WORLD_LABEL[r.worldKind ?? 'raid'])} · ${r.phase === 'outbound' ? t('arrives in {{v1}}', { v1: left }) : t('home in {{v1}}', { v1: left })}`
          : r.kind === 'scout'
          ? (r.phase === 'outbound' ? t('Scouting · {{v1}}', { v1: left }) : t('Reporting back · {{v1}}', { v1: left }))
          : (r.phase === 'outbound' ? t('Marching · arrives in {{v1}}', { v1: left }) : t('Returning · home in {{v1}}', { v1: left }));
        return (
          <Panel.Row key={r.id} first={index === 0} style={st.row}>
            <Slot3D size={38} material={material} icon={<Icon3D name={r.kind === 'world' ? 'globe' : r.kind === 'scout' ? 'spy' : 'army'} size={19} material={glyphOn(material)} />} />
            <View style={st.text}>
              <View style={st.titleLine}>
                <ValueSm size={13} numberOfLines={1} containerStyle={st.shrink}>{r.targetName}</ValueSm>
                {r.troops > 0 && <Caption size={10} ink="soft" numberOfLines={1}>{t('{{v1}} troops', { v1: r.troops.toLocaleString() })}</Caption>}
              </View>
              <Caption size={10} ink={r.phase === 'returning' ? 'good' : 'warn'} numberOfLines={1}>{status}</Caption>
              <Bar3D value={r.progress} material={material} height={8} />
            </View>
            {r.recallable && <Btn3D label="Recall" size="sm" material="steel"
              onPress={() => { if (recallMarch(r.targetId)) toast.show({ variant: 'info', title: t('March recalled'), subtitle: t('Your troops are heading home. No battle, no loot.') }); }} />}
          </Panel.Row>
        );
      })}
    </Panel>
  );
});

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  text: { flex: 1, minWidth: 0, gap: 3 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shrink: { flexShrink: 1, minWidth: 0 },
});

/**
 * A glass pill for screens drawn over a 3D scene (Home): shown only while
 * something is marching; tap opens the full list.
 */
export const MarchPill = memo(function MarchPill() {
  const { total } = useMarchCount();
  const [open, setOpen] = React.useState(false);
  if (total === 0) return null;
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={t('Marches')} onPress={() => setOpen(true)}
      style={({ pressed }) => [GLASS, pillStyles.pill, pressed && { opacity: 0.85 }]} testID="town-march-pill">
      <Swords size={13} color={GLASS_INK.bad} />
      <T3D variant="caption" size={11} color={GLASS_INK.primary} stroke={0} numberOfLines={1}>
        {t('{{v1}} on the march', { v1: total })}
      </T3D>
      <NextEvent />
    </Pressable>
    <Modal3D visible={open} onClose={() => setOpen(false)} title="Marches" maxWidth={440}
      titleRight={<MarchSlots />}>
      <MarchesPanel plain />
    </Modal3D>
  </>;
});

function MarchSlots() {
  const { attacks } = useMarchCount();
  return <Label size={10}>{t('{{v1}} of {{v2}} slots', { v1: attacks, v2: MAX_MARCHES })}</Label>;
}

function NextEvent() {
  const now = useScreenNow(1000);
  const next = useGameStore(s => Math.min(
    ...[s.activeMarch, ...s.additionalMarches].flatMap(m => m ? [m.recalled || !m.startedAt || now >= m.startedAt + (m.returnsAt - m.startedAt) / 2 ? m.returnsAt : m.startedAt + (m.returnsAt - m.startedAt) / 2] : []),
    ...s.spyMissions.map(m => m.returnsAt)));
  if (!Number.isFinite(next)) return null;
  return <T3D variant="caption" size={11} color={GLASS_INK.money} stroke={0}>{fmtDuration(Math.max(0, next - now))}</T3D>;
}

const pillStyles = StyleSheet.create({
  pill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, marginTop: 6, marginLeft: 12, borderRadius: 999 },
});
