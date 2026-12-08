import { StyleSheet, View } from 'react-native';
import { Swords } from 'lucide-react-native';
import { Btn3D, Caption, Label, Well } from '../ui3d';
import { t } from '../../i18n';
import { LocalizedMessage } from '../../i18n/LocalizedText';
import { emptyWorldArmy, WORLD_UNIT_RULES, WORLD_UNIT_SPEED, worldArmyCount, worldUnitCount, worldUnitsFor, type WorldAccount, type WorldArmy, type WorldUnit } from '../../data/world';
import { formationUnitLimit, WORLD_COMBAT_STATS } from '../../data/worldMilitary';
import { MILITARY_UNIT_DETAILS } from '../../data/armyRoster';
import { marchableArmy } from '../../data/worldTactics';
import { TroopQuantityRow } from './TroopSlider';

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

/**
 * The march sheet's troop picker (DoA "March" layout): one row per unit with
 * its portrait, name, how many you own and a MAX button, a drag slider with
 * − / + and a number box underneath. The header carries the running total and
 * the two quick actions (recommended mix, reset).
 */
export function WorldFormationEditor({ account, army, limit, scout = false, disabled, onChange, onRecommend }: {
  account: WorldAccount; army: WorldArmy; limit: number; scout?: boolean; disabled: boolean; onChange: (army: WorldArmy) => void; onRecommend?: () => void;
}) {
  const available = marchableArmy(account);
  const count = worldArmyCount(army);
  const units = worldUnitsFor(account).filter(unit => scout === (unit === 'spy'));
  return <View style={styles.body}>
    <View style={styles.heading}>
      <Swords size={16} color="#AF8A50" />
      <Label localize size={11} style={styles.flex}>{scout ? 'Choose your operatives' : 'Choose your troops'}</Label>
      <Caption size={11} ink={count > 0 ? 'good' : 'muted'}><LocalizedMessage message="Troops {{count}} / {{limit}}" values={{ count: count.toLocaleString(), limit: limit.toLocaleString() }} /></Caption>
    </View>
    <View style={styles.quick}>
      {onRecommend && <Btn3D label="Recommended" material="teal" size="xs" disabled={disabled} onPress={onRecommend} />}
      <Btn3D label="Reset" material={count ? 'steel' : 'dim'} size="xs" disabled={disabled || !count} onPress={() => onChange(emptyWorldArmy())} />
    </View>
    {units.map(unit => {
      const ready = worldUnitCount(available, unit);
      const quantity = worldUnitCount(army, unit);
      const stats = WORLD_COMBAT_STATS[unit];
      return <TroopQuantityRow key={unit} unit={unit} name={WORLD_UNIT_RULES[unit].name} owned={ready} value={quantity}
        max={formationUnitLimit(army, available, unit, limit)} disabled={disabled} onChange={n => onChange({ ...army, [unit]: n })}
        detail={unit === 'spy' ? t(MILITARY_UNIT_DETAILS[unit].role) : `${t('ATK')} ${stats.attack} · ${t('DEF')} ${stats.defense} · ${t('HP')} ${stats.health}`} />;
    })}
    {!units.length && <Well contentStyle={styles.empty}><Caption localize>No troops can march yet. Train some in the Barracks.</Caption></Well>}
  </View>;
}

const styles = StyleSheet.create({
  body: { gap: 8 },
  quick: { flexDirection: 'row', gap: 6 },
  empty: { padding: 12 },
  heading: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', columnGap: 6, rowGap: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  unit: { gap: 4, paddingVertical: 2 },
  flex: { flex: 1, minWidth: 0 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 3 },
});
