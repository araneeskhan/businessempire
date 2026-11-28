import { StyleSheet, View } from 'react-native';
import { Swords } from 'lucide-react-native';
import { Btn3D, Caption, Label, ValueSm, Well } from '../ui3d';
import { t } from '../../i18n';
import { LocalizedMessage } from '../../i18n/LocalizedText';
import { emptyWorldArmy, WORLD_UNIT_RULES, WORLD_UNIT_SPEED, worldArmyCount, worldUnitCount, worldUnitsFor, type WorldAccount, type WorldArmy, type WorldUnit } from '../../data/world';
import { formationUnitLimit, WORLD_COMBAT_STATS } from '../../data/worldMilitary';
import { MILITARY_UNIT_DETAILS } from '../../data/armyRoster';
import { marchableArmy } from '../../data/worldTactics';
import { WorldQuantity } from './WorldQuantity';
import { WorldUnitPortrait } from './WorldUnitPortrait';

export function WorldTroopStats({ unit, showSpeed }: { unit: WorldUnit; showSpeed: boolean }) {
  const { attack, defense, health } = WORLD_COMBAT_STATS[unit];
  return <View style={styles.metrics}>
    {unit !== 'spy' && <>
      <Caption size={11}>{t('Attack')} {attack}</Caption>
      <Caption size={11}>{t('Defense')} {defense}</Caption>
    </>}
    <Caption size={11}>{t('Health')} {health}</Caption>
    {showSpeed && <Caption size={11}>{t('March speed')} {WORLD_UNIT_SPEED[unit]}%</Caption>}
  </View>;
}

export function WorldFormationEditor({ account, army, limit, scout = false, disabled, onChange, onRecommend }: {
  account: WorldAccount; army: WorldArmy; limit: number; scout?: boolean; disabled: boolean; onChange: (army: WorldArmy) => void; onRecommend?: () => void;
}) {
  const available = marchableArmy(account);
  const count = worldArmyCount(army);
  return <Well contentStyle={styles.body}>
    <View style={styles.heading}>
      <Swords size={17} color="#AF8A50" />
      <Label localize size={12} style={styles.flex}>Choose your formation</Label>
      <Caption size={11}><LocalizedMessage message="{{count}} / {{limit}} troops selected" values={{ count: count.toLocaleString(), limit: limit.toLocaleString() }} /></Caption>
    </View>
    <View style={styles.metrics}>
      {onRecommend && <Btn3D label="Recommended formation" material="teal" size="xs" disabled={disabled} onPress={onRecommend} />}
      <Btn3D label="Clear formation" material="paper" size="xs" disabled={disabled || !count} onPress={() => onChange(emptyWorldArmy())} />
    </View>
    {worldUnitsFor(account).filter(unit => scout === (unit === 'spy')).map(unit => {
      const ready = worldUnitCount(available, unit);
      const quantity = worldUnitCount(army, unit);
      return <View key={unit} style={styles.unit}>
        <View style={styles.row}>
          <WorldUnitPortrait unit={unit} size={34} />
          <View style={styles.flex}>
            <ValueSm localize size={13}>{WORLD_UNIT_RULES[unit].name}</ValueSm>
            <Caption localize size={10}>{MILITARY_UNIT_DETAILS[unit].role}</Caption>
            <Caption size={11} ink={quantity > ready ? 'warn' : 'muted'}><LocalizedMessage message="{{v1}} available" values={{ v1: ready.toLocaleString() }} /></Caption>
          </View>
          <WorldQuantity value={quantity} max={formationUnitLimit(army, available, unit, limit)} showOverLimit
            label={t(WORLD_UNIT_RULES[unit].name) + ' ' + t('quantity')} disabled={disabled} onChange={n => onChange({ ...army, [unit]: n })} />
        </View>
        {quantity > 0 && <WorldTroopStats unit={unit} showSpeed={(account.army_expansion_version ?? 0) >= 5} />}
      </View>;
    })}
  </Well>;
}

const styles = StyleSheet.create({
  body: { padding: 9, gap: 10 },
  heading: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', columnGap: 6, rowGap: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  unit: { gap: 4, paddingVertical: 2 },
  flex: { flex: 1, minWidth: 0 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 3 },
});
