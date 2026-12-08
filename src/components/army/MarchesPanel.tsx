/**
 * Everything on the march, in one list (Dragons of Atlantis' march bar): raids,
 * duels, scouting, expeditions, convoys and alliance objectives of the ONE army
 * (the World army, Dec 2026), each with its leg, a progress bar and the time to
 * the next event. Rows come from `data/marchList.ts` (`worldMarchRows`) over the
 * last World snapshot in `store/worldStore` — no polling of its own. The clock
 * lives here, so only this panel re-renders each second, and only on screen.
 * Recall lives on each formation's card in Army Command (server command).
 */
import React, { memo, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Swords } from 'lucide-react-native';
import { GLASS, GLASS_INK } from '../ui/glass';
import { worldMarchRows, type WorldMarchKind, type WorldMarchSource } from '../../data/marchList';
import { useWorldInbox } from '../../store/worldStore';
import { useAuthStore } from '../../store/authStore';
import { useScreenNow } from '../../context/ClockContext';
import { Bar3D, Btn3D, Caption, Icon3D, Modal3D, Panel, Slot3D, T3D, ValueSm, glyphOn } from '../ui3d';
import { t } from '../../i18n';
import { fmtDuration } from '../../utils/formatDuration';

const NO_JOBS: WorldMarchSource[] = [];
const WORLD_MARCH_KINDS: ReadonlySet<string> = new Set(['raid', 'duel', 'spy', 'mine', 'transport', 'objective']);
const WORLD_LABEL: Record<WorldMarchKind, string> = {
  raid: 'World raid', duel: 'World duel', spy: 'World scouting', mine: 'Expedition', transport: 'Supply convoy', objective: 'Alliance objective',
};

/** Marches of the signed-in player's army from the last World snapshot. */
function useWorldMarchJobs(): readonly WorldMarchSource[] {
  const userId = useAuthStore(s => s.user?.id);
  const jobs = useWorldInbox(s => (userId && s.userId === userId ? s.snapshot?.jobs : null) ?? NO_JOBS);
  return useMemo(() => jobs.filter(j => WORLD_MARCH_KINDS.has(j.kind)), [jobs]);
}

/** How many formations are out — a primitive, safe to select. */
export function useMarchCount() {
  const total = useWorldMarchJobs().length;
  return { attacks: total, total };
}

export const MarchesPanel = memo(function MarchesPanel({ onPlan, plain = false }: { onPlan?: () => void; plain?: boolean }) {
  const now = useScreenNow(1000);
  const jobs = useWorldMarchJobs();
  const offset = useWorldInbox(s => s.serverOffset ?? 0);
  const rows = worldMarchRows(jobs, now + offset);

  return (
    <Panel flush title={plain ? undefined : 'Marches'} titleIcon={plain ? undefined : <Icon3D name="army" size={16} material="paper" flat />}>
      {rows.length === 0 && <Panel.Row first style={st.row}>
        <Caption localize size={11} containerStyle={st.text}>No troops on the march.</Caption>
        {onPlan && <Btn3D label="Plan an attack" size="sm" material="red" onPress={onPlan} />}
      </Panel.Row>}
      {rows.map((r, index) => {
        const material = r.phase === 'returning' ? 'green' : r.worldKind === 'spy' ? 'purple' : r.worldKind === 'mine' || r.worldKind === 'transport' ? 'teal' : 'red';
        const left = fmtDuration(Math.max(0, r.legEndsAt - (now + offset)));
        const status = `${t(WORLD_LABEL[r.worldKind ?? 'raid'])} · ${r.phase === 'outbound' ? t('arrives in {{v1}}', { v1: left }) : t('home in {{v1}}', { v1: left })}`;
        return (
          <Panel.Row key={r.id} first={index === 0} style={st.row}>
            <Slot3D size={38} material={material} icon={<Icon3D name={r.worldKind === 'spy' ? 'spy' : 'army'} size={19} material={glyphOn(material)} />} />
            <View style={st.text}>
              <View style={st.titleLine}>
                <ValueSm size={13} numberOfLines={1} containerStyle={st.shrink}>{r.targetName}</ValueSm>
                {r.troops > 0 && <Caption size={10} ink="soft" numberOfLines={1}>{t('{{v1}} troops', { v1: r.troops.toLocaleString() })}</Caption>}
              </View>
              <Caption size={10} ink={r.phase === 'returning' ? 'good' : 'warn'} numberOfLines={1}>{status}</Caption>
              <Bar3D value={r.progress} material={material} height={8} />
            </View>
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
    <Modal3D visible={open} onClose={() => setOpen(false)} title="Marches" maxWidth={440}>
      <MarchesPanel plain />
    </Modal3D>
  </>;
});

function NextEvent() {
  const now = useScreenNow(1000);
  const jobs = useWorldMarchJobs();
  const offset = useWorldInbox(s => s.serverOffset ?? 0);
  const next = Math.min(...worldMarchRows(jobs, now + offset).map(r => r.legEndsAt));
  if (!Number.isFinite(next)) return null;
  return <T3D variant="caption" size={11} color={GLASS_INK.money} stroke={0}>{fmtDuration(Math.max(0, next - (now + offset)))}</T3D>;
}

const pillStyles = StyleSheet.create({
  pill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, marginTop: 6, marginLeft: 12, borderRadius: 999 },
});
