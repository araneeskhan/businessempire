import { memo } from 'react';
import { View } from 'react-native';
import { useGameStore } from '../../store/gameStore';
import { useToast } from '../ui';
import { Panel, Btn3D, Icon3D, Caption } from '../ui3d';
import { fmt } from '../../theme/tokens';
import { canBuildWall, wallAt, MAX_WALL_LEVEL } from '../../data/cityWall';
import { toNumberSafe } from '../../lib/num';
import { t } from '../../i18n';
import { Cell, DeltaChip, actionMaterial } from './armyShared';
import { StatStrip } from '../ui/StatStrip';
import { s } from './armyStyles';

const pct = (n: number) => `+${Math.round(n * 100)}%`;

/**
 * The city wall (data/cityWall.ts): bought with business cash, each level
 * opened by the Empire HQ. It only helps at home — more defense for the
 * garrison, and less cash taken by a raid that still gets through.
 */
export const CityWallCard = memo(function CityWallCard() {
  const toast = useToast();
  const wallLevel = useGameStore(st => st.wallLevel ?? 0);
  const hqLevel   = useGameStore(st => st.hqLevel ?? 1);
  const money     = useGameStore(st => st.money);
  const buildWall = useGameStore(st => st.buildWall);

  const cur = wallAt(wallLevel);
  const verdict = canBuildWall(wallLevel, hqLevel, toNumberSafe(money));
  const next = verdict.to;

  let label = t('Need {{v1}}', { v1: fmt(next?.cost ?? 0) });
  if (verdict.ok) label = t('Build level {{v1}} — {{v2}}', { v1: String(verdict.to.level), v2: fmt(verdict.to.cost) });
  else if (!next) label = t('Wall at full height');
  else if (hqLevel < next.minHQLevel) label = t('Needs Empire HQ {{v1}}', { v1: String(next.minHQLevel) });

  return (
    <Panel padding={12} title="City wall"
      titleIcon={<Icon3D name="wall" size={18} material="paper" flat />}>
      <Caption localize size={11}>The wall guards your home army when a rival raids you. It adds defense to your garrison and keeps part of your cash if a raid still breaks through. It does nothing on a march.</Caption>
      <StatStrip style={s.mt8}>
        <Cell value={`${wallLevel}/${MAX_WALL_LEVEL}`} label="Wall level" />
        <Cell value={pct(cur?.defenseBonus ?? 0)} label="Home defense" ink={cur ? 'good' : 'muted'} />
        <Cell value={pct(cur?.lootGuard ?? 0)} label="Cash kept" ink={cur ? 'good' : 'muted'} />
      </StatStrip>
      {next && (
        <View style={[s.deltaWrap, s.mt8]}>
          <DeltaChip from={cur?.defenseBonus ?? 0} to={next.defenseBonus} fmtVal={n => `${Math.round(n * 100)}% defense`} />
          <DeltaChip from={cur?.lootGuard ?? 0} to={next.lootGuard} fmtVal={n => `${Math.round(n * 100)}% cash kept`} />
        </View>
      )}
      <Btn3D
        label={label}
        material={actionMaterial(verdict.ok, 'green')}
        muted={!verdict.ok}
        disabled={!verdict.ok}
        fullWidth
        glow={verdict.ok}
        style={s.mt8}
        onPress={() => {
          if (buildWall()) toast.show({ variant: 'success', title: t('City wall raised'), subtitle: t('Level {{v1}}', { v1: String(wallLevel + 1) }) });
        }}
      />
    </Panel>
  );
});
