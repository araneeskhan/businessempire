import React, { memo, useCallback } from 'react';
import { View, StyleSheet } from 'react-native';
import { useGameStore } from '../../store/gameStore';
import { useScreenNow } from '../../context/ClockContext';
import { PROJECT_OPPOSITION, type MegaProjectDef, type ProjectStageDef } from '../../data/megaProjects';
import { FINISHED_GOODS } from '../../data/industry';
import { fmt, fmtTime } from '../../theme/tokens';
import { useToast } from '../ui';
import {
  Panel, Well, Btn3D, Slot3D, Bar3D, Icon3D, Surface3D,
  T3D, Value, ValueSm, Caption, Label,
  type MaterialName,
} from '../ui3d';
import { fireMoment } from '../../utils/fireMoment';

function Chip({ label, material = 'slate' }: { label: string; material?: MaterialName }) {
  return (
    <Surface3D material={material} radius={8} depth={2} stroke={1.5} grow={false} contentStyle={s.chip}>
      <T3D variant="label" size={9} stroke={0}>{label}</T3D>
    </Surface3D>
  );
}

const ConstructionCountdown = memo(function ConstructionCountdown({ endsAt }: { endsAt: number }) {
  const now = useScreenNow(1000);
  const remaining = Math.max(0, endsAt - now);
  return (
    <ValueSm size={13} ink={remaining <= 0 ? 'good' : 'primary'}>
      {remaining <= 0 ? 'Ready for Commissioning!' : `Constructing: ${fmtTime(remaining)}`}
    </ValueSm>
  );
});

interface MegaProjectCardProps {
  def: MegaProjectDef;
}

export const MegaProjectCard = memo(function MegaProjectCard({ def }: MegaProjectCardProps) {
  const projectState = useGameStore(s => s.megaProjects?.[def.id]);
  const warehouseStock = useGameStore(s => s.warehouseStock || {});
  const money = useGameStore(s => s.money);
  const startProjectStage = useGameStore(s => s.startProjectStage);
  const claimCompletedStage = useGameStore(s => s.claimCompletedStage);
  const toast = useToast();

  const currentStage = projectState?.currentStage || 0;
  const isCompleted = currentStage >= def.stages.length || projectState?.status === 'completed';
  const isConstructing = projectState?.status === 'constructing';

  const nextStageDef: ProjectStageDef | undefined = def.stages[currentStage];
  const progressRatio = Math.min(1, currentStage / def.stages.length);

  // Requirements checks
  const canAffordCash = nextStageDef ? money.gte(nextStageDef.cashCost) : false;
  const goodsChecks = (nextStageDef?.goods || []).map(req => {
    const held = warehouseStock[req.goodId] || 0;
    const goodDef = FINISHED_GOODS[req.goodId];
    return {
      goodId: req.goodId,
      name: goodDef?.name ?? req.goodId,
      glyph: goodDef?.glyph ?? 'gear',
      material: goodDef?.material ?? 'slate',
      reqQty: req.qty,
      held,
      satisfied: held >= req.qty,
    };
  });

  const allGoodsSatisfied = goodsChecks.every(g => g.satisfied);
  const canStartNext = canAffordCash && allGoodsSatisfied && !isConstructing && !isCompleted;

  const handleStart = useCallback(() => {
    if (!nextStageDef) return;
    const res = startProjectStage(def.id);
    if (res.success) {
      toast.show({
        variant: 'success',
        title: 'Phase Construction Commenced',
        subtitle: `Allocated ${fmt(nextStageDef.cashCost)} & finished goods`,
      });
    } else {
      toast.show({
        variant: 'error',
        title: 'Contract Award Failed',
        subtitle: res.reason || 'Missing required resources',
      });
    }
  }, [def.id, nextStageDef, startProjectStage, toast]);

  const handleClaim = useCallback(() => {
    const ok = claimCompletedStage(def.id);
    if (ok) {
      fireMoment({
        variant: 'success',
        title: 'Municipal Phase Inaugurated!',
        subtitle: `${def.name} upgraded. Operational perks expanded.`,
      });
    } else {
      toast.show({
        variant: 'error',
        title: 'Cannot Inaugurate',
        subtitle: 'Construction phase is still in progress.',
      });
    }
  }, [claimCompletedStage, def.id, def.name, toast]);

  const endsAt = (projectState?.stageStartedAt || 0) + (projectState?.stageDurationMs || 0);
  const now = useScreenNow(1000);
  const isReadyToClaim = isConstructing && now >= endsAt;

  return (
    <Panel padding={14} headerTone={isCompleted ? 'gold' : def.material}>
      {/* Top Header Row */}
      <View style={s.rowBetween}>
        <View style={s.row}>
          <Slot3D
            size={46}
            material={isCompleted ? 'gold' : def.material}
            icon={<Icon3D name={def.glyph} size={24} material={isCompleted ? 'gold' : def.material} />}
          />
          <View style={s.shrink}>
            <View style={s.row}>
              <ValueSm size={15} containerStyle={s.shrink} numberOfLines={1}>{def.name}</ValueSm>
              <Chip
                label={isCompleted ? 'CONCESSION SECURED' : `STAGE ${currentStage}/${def.stages.length}`}
                material={isCompleted ? 'gold' : currentStage > 0 ? 'blue' : 'slate'}
              />
            </View>
            <Caption size={11} numberOfLines={1}>{def.authority}</Caption>
          </View>
        </View>
      </View>

      <Caption size={11} style={s.mt6} numberOfLines={2}>
        {def.desc}
      </Caption>

      {/* Progress Bar */}
      <View style={s.mt8}>
        <View style={s.rowBetween}>
          <Label size={9}>INFRASTRUCTURE COMPLETION</Label>
          <ValueSm size={11}>{Math.round(progressRatio * 100)}%</ValueSm>
        </View>
        <Bar3D
          value={progressRatio}
          material={isCompleted ? 'gold' : def.material}
          height={10}
          style={s.mt4}
        />
      </View>

      {/* Operational Perks Banner */}
      <Well style={s.mt8} contentStyle={s.perkContent}>
        <View style={s.row}>
          <Slot3D size={26} material={isCompleted ? 'gold' : 'blue'} icon={<Icon3D name="crown" size={14} material={isCompleted ? 'gold' : 'blue'} flat />} />
          <View style={s.shrink}>
            <Label size={9} ink={isCompleted ? 'good' : 'primary'}>
              {isCompleted ? 'ACTIVE MUNICIPAL PERKS' : 'CONCESSION REWARDS UPON COMPLETION'}
            </Label>
            <Caption size={11}>{def.perkSummary}</Caption>
          </View>
        </View>
      </Well>

      {/* Active Construction or Next Stage Card */}
      {isCompleted ? (
        <Well style={s.mt8} contentStyle={s.completedContent}>
          <T3D variant="title" size={13} ink="good" align="center">
            ★ Public Concession Fully Operational ★
          </T3D>
          <Caption size={11} align="center" style={s.mt2}>
            All operational utility perks are permanently active across your corporate empire.
          </Caption>
        </Well>
      ) : isConstructing ? (
        <Well style={s.mt8} contentStyle={s.stageWellContent}>
          <View style={s.rowBetween}>
            <View style={s.shrink}>
              <ValueSm size={13}>Stage {currentStage + 1}: {nextStageDef?.name}</ValueSm>
              <Caption size={11} numberOfLines={2}>{nextStageDef?.desc}</Caption>
            </View>
          </View>

          <View style={[s.rowBetween, s.mt6]}>
            <ConstructionCountdown endsAt={endsAt} />
          </View>

          {isReadyToClaim ? (
            <Btn3D
              label="Inaugurate & Commission Phase"
              material="gold"
              size="md"
              fullWidth
              glow
              haptic="heavy"
              style={s.mt8}
              onPress={handleClaim}
            />
          ) : (
            <Btn3D
              label="Under Active Construction..."
              material="slate"
              size="sm"
              fullWidth
              muted
              disabled
              style={s.mt8}
            />
          )}
        </Well>
      ) : nextStageDef ? (
        <Well style={s.mt8} contentStyle={s.stageWellContent}>
          <View style={s.rowBetween}>
            <View style={s.shrink}>
              <ValueSm size={13}>Next Phase {currentStage + 1}: {nextStageDef.name}</ValueSm>
              <Caption size={11}>{nextStageDef.desc}</Caption>
            </View>
            <Chip label={`EST. ${fmtTime(nextStageDef.durationMs)}`} material="slate" />
          </View>

          {/* Required Resources Grid */}
          <View style={s.mt8}>
            <Label size={9}>PHASE REQUIREMENTS</Label>

            {/* Capital Cost */}
            <View style={[s.rowBetween, s.mt4]}>
              <Caption size={11}>Municipal Capital:</Caption>
              <ValueSm size={12} ink={canAffordCash ? 'good' : 'bad'}>
                {fmt(nextStageDef.cashCost)}
              </ValueSm>
            </View>

            {/* Finished Goods from Heavy Industry */}
            <View style={s.goodsGrid}>
              {goodsChecks.map(g => (
                <View key={g.goodId} style={[s.goodPill, g.satisfied ? s.goodPillOk : s.goodPillMissing]}>
                  <Slot3D size={22} material={g.material} icon={<Icon3D name={g.glyph} size={12} material={g.material} flat />} />
                  <View style={s.shrink}>
                    <Caption size={10} numberOfLines={1}>{g.name}</Caption>
                    <ValueSm size={11} ink={g.satisfied ? 'good' : 'bad'}>
                      {g.held}/{g.reqQty}
                    </ValueSm>
                  </View>
                </View>
              ))}
            </View>
          </View>

          {/* Action Button */}
          <Btn3D
            label={canStartNext ? `Award Stage ${currentStage + 1} Contract` : !canAffordCash ? 'Need Municipal Capital' : 'Stockpile Finished Goods'}
            sublabel={canStartNext ? `${fmt(nextStageDef.cashCost)} + Goods` : undefined}
            material={canStartNext ? def.material : 'slate'}
            size="md"
            fullWidth
            glow={canStartNext}
            muted={!canStartNext}
            haptic="heavy"
            style={s.mt10}
            onPress={handleStart}
          />
        </Well>
      ) : null}
    </Panel>
  );
});

const s = StyleSheet.create({
  shrink: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  chip: { paddingHorizontal: 7, paddingVertical: 2 },
  mt2: { marginTop: 2 },
  mt4: { marginTop: 4 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },
  perkContent: { padding: 10 },
  stageWellContent: { padding: 12 },
  completedContent: { padding: 12, alignItems: 'center' },
  goodsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  goodPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexBasis: '48%',
    flexGrow: 1,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  goodPillOk: {
    backgroundColor: 'rgba(34,197,94,0.08)',
    borderColor: 'rgba(34,197,94,0.3)',
  },
  goodPillMissing: {
    backgroundColor: 'rgba(239,68,68,0.08)',
    borderColor: 'rgba(239,68,68,0.3)',
  },
});
