import { Pressable, StyleSheet, View } from 'react-native';
import { Check, Medal } from 'lucide-react-native';
import { Btn3D, Caption, HeroPortrait, Label, ValueSm, Well } from '../ui3d';
import { t } from '../../i18n';
import { WORLD_GENERALS, type GeneralCommand, type MissionGeneral, type WorldGeneralId } from '../../data/worldGenerals';
import { useCommandPalette } from './CommandUI';

export function MissionGeneralPicker({ generals, busy, choice, selected, issue, disabled, onChange, onGenerals }: {
  generals?: GeneralCommand; busy: ReadonlySet<WorldGeneralId>; choice: MissionGeneral; selected: WorldGeneralId | null;
  issue: string | null; disabled: boolean; onChange: (id: MissionGeneral) => void; onGenerals?: () => void;
}) {
  const palette = useCommandPalette();
  const recruited = (Object.keys(WORLD_GENERALS) as WorldGeneralId[]).filter(id => (generals?.ranks[id] ?? 0) > 0);
  return <Well contentStyle={styles.body}>
    <View style={styles.row}><Medal size={17} color={palette.primary} /><Label localize size={12} style={styles.flex}>Mission commander</Label>
      {onGenerals && <Btn3D label="Generals" material="paper" size="xs" disabled={disabled} onPress={onGenerals} />}
    </View>
    {!!recruited.length && <View style={styles.options}>
      <Btn3D label="Automatic" material={choice === undefined ? 'teal' : 'steel'} size="sm" style={styles.flex}
        disabled={disabled} onPress={() => onChange(undefined)} />
      <Btn3D label="No general" material={choice === null ? 'teal' : 'steel'} size="sm" style={styles.flex}
        disabled={disabled} onPress={() => onChange(null)} />
    </View>}
    {recruited.map(id => {
      const general = WORLD_GENERALS[id];
      const rank = generals?.ranks[id] ?? 0;
      const deployed = busy.has(id);
      const active = selected === id;
      return <Pressable key={id} testID={`mission-general-${id}`} accessibilityRole="button"
        accessibilityLabel={`${general.name} · ${t('Rank')} ${rank}${deployed ? ` · ${t('Deployed')}` : ''}`}
        accessibilityState={{ selected: active, disabled: deployed || disabled }}
        style={[styles.card, { borderColor: active ? palette.good : palette.border, backgroundColor: active ? palette.inset : palette.panel }]}
        disabled={deployed || disabled} onPress={() => onChange(id)}>
        <HeroPortrait hero={general.portrait} size={40} material={general.material} />
        <View style={styles.flex}>
          <ValueSm size={13}>{general.name}</ValueSm>
          <Caption size={10}>{t(general.role)} · {t('Rank')} {rank}</Caption>
          <Caption size={11} ink={deployed ? 'warn' : 'muted'}>{deployed ? t('Deployed') : `${general.perRank * rank}% · ${t(general.effect)}`}</Caption>
        </View>
        {active && <Check size={16} color={palette.good} />}
      </Pressable>;
    })}
    {issue && <Caption localize size={11} ink="warn">{issue}</Caption>}
    {!issue && !selected && <Caption localize size={11}>Marching without a general</Caption>}
  </Well>;
}

const styles = StyleSheet.create({
  body: { gap: 8, padding: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  options: { flexDirection: 'row', gap: 6 },
  card: { flexDirection: 'row', alignItems: 'center', minHeight: 54, gap: 8, padding: 6, borderWidth: 1, borderRadius: 8 },
  flex: { flex: 1, minWidth: 0 },
});