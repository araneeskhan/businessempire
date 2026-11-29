import { memo } from 'react';
import { View } from 'react-native';
import { useGameStore } from '../../store/gameStore';
import { useToast } from '../ui';
import { Panel, Well, Btn3D, Icon3D, TroopPortrait, Caption, ValueSm } from '../ui3d';
import { fmt } from '../../theme/tokens';
import { TROOP_BY_ID, COMBAT_CLASSES, type CombatClassId } from '../../data/troops';
import { canPromote, tierOf, TIER_STAT_MULT, TIER_TRAIN_COST_MULT, type PromotionVerdict } from '../../data/troopTiers';
import { unlockLevelFor } from '../../data/facilities';
import { toNumberSafe } from '../../lib/num';
import { t } from '../../i18n';
import { Chip, actionMaterial, fmtN } from './armyShared';
import { s } from './armyStyles';

function buttonLabel(v: PromotionVerdict, id: CombatClassId, materials: number, fuel: number): string {
  if (v.ok) return t('Promote to T{{v1}} — {{v2}}', { v1: String(v.quote.to), v2: fmt(v.quote.money) });
  const q = v.quote;
  if (!q) return t('Top tier');
  if (v.blocker === 'unlock') return t('Unlocks at Barracks L{{v1}}', { v1: String(unlockLevelFor(id)) });
  if (v.blocker === 'hq') return t('Needs Empire HQ {{v1}}', { v1: String(q.minHQLevel) });
  if (v.blocker === 'materials') return t('Short {{v1}} materials', { v1: fmtN(q.materials - materials) });
  if (v.blocker === 'fuel') return t('Short {{v1}} fuel', { v1: fmtN(q.fuel - fuel) });
  return t('Need {{v1}}', { v1: fmt(q.money) });
}

const pct = (m: number) => `+${Math.round((m - 1) * 100)}%`;

/**
 * Troop tiers (data/troopTiers.ts): promote a whole class T1 → T2 → T3 once the
 * Empire HQ opens the tier. Every troop of that class, held or trained later,
 * fights at the new tier and costs more to train.
 */
export const TroopTiersCard = memo(function TroopTiersCard() {
  const toast = useToast();
  const troopTiers = useGameStore(st => st.troopTiers);
  const hqLevel    = useGameStore(st => st.hqLevel ?? 1);
  const money      = useGameStore(st => st.money);
  const materials  = useGameStore(st => Math.floor(st.materials ?? 0));
  const fuel       = useGameStore(st => Math.floor(st.fuel ?? 0));
  const barracks   = useGameStore(st => st.barracksLevel);
  const promote    = useGameStore(st => st.promoteTroopClass);
  const cash = toNumberSafe(money);

  return (
    <Panel padding={12} title="Troop tiers"
      titleIcon={<Icon3D name="upgrade" size={18} material="paper" flat />}>
      <Caption localize size={11}>Promote a whole class. Every troop of that class, the ones you hold and the ones you train later, fights at the new tier. Higher tiers also cost more to train.</Caption>
      {COMBAT_CLASSES.map(id => {
        const def = TROOP_BY_ID[id];
        const tier = tierOf(troopTiers, id);
        const unlocked = barracks >= unlockLevelFor(id);
        const v = canPromote(tier, { hqLevel, cash, materials, fuel, classUnlocked: unlocked });
        const q = v.quote;
        return (
          <Well key={id} style={s.mt8} contentStyle={s.wellPad}>
            <View style={s.row}>
              <TroopPortrait troop={id} size={40} silhouette={!unlocked} material={unlocked ? def.material : 'slate'} />
              <View style={s.shrink}>
                <ValueSm>{def.name}</ValueSm>
                <Caption size={11}>{t('Stats {{v1}} · training cost ×{{v2}}', { v1: pct(TIER_STAT_MULT[tier]), v2: String(TIER_TRAIN_COST_MULT[tier]) })}</Caption>
                {q && <Caption size={11} ink="good">{t('T{{v1}}: stats {{v2}} · costs {{v3}} materials, {{v4}} fuel', { v1: String(q.to), v2: pct(TIER_STAT_MULT[q.to]), v3: fmtN(q.materials), v4: fmtN(q.fuel) })}</Caption>}
              </View>
              <Chip label={`T${tier}`} material={tier > 1 ? 'gold' : 'slate'} />
            </View>
            {q && (
              <Btn3D
                label={buttonLabel(v, id, materials, fuel)}
                material={actionMaterial(v.ok, 'green')}
                muted={!v.ok}
                disabled={!v.ok}
                size="sm"
                fullWidth
                style={s.mt8}
                onPress={() => {
                  if (promote(id)) toast.show({ variant: 'success', title: t('{{v1}} promoted', { v1: def.name }), subtitle: `T${q.to}` });
                }}
              />
            )}
          </Well>
        );
      })}
    </Panel>
  );
});
