import { useState, useMemo } from 'react';
import { View, ScrollView } from 'react-native';
import { useScreenNow } from '../../context/ClockContext';
import { useGameStore } from '../../store/gameStore';
import { AdRescueButton } from '../AdRescueButton';
import { useToast } from '../ui';
import { Tabs3D, Panel, Well, Btn3D, Bar3D, Slot3D, Icon3D, HeroPortrait, T3D, Value, ValueSm, Caption, Label, glyphOn, type MaterialName, type GlyphName } from '../ui3d';
import { Icons } from '../../theme/icons';
import { fmt } from '../../theme/tokens';
import { HERO_CATALOG, HERO_BY_ID, RARITY_MATERIAL, RARITY_LABEL, MAX_STAR, LEVEL_CAP_BY_STAR, RECRUIT_SHARD_COST, EVOLVE_SHARD_COST, MAX_ACTIVE_HEROES, HERO_BONUS_CAP, heroStatsAt, heroLevelUpCost, heroLevelUpCostRange, poolOdds, heroVeterancy, RECRUIT_COST, POOL_LABEL, SHARDS_PER_PULL, type HeroRarity, type RecruitPool } from '../../data/heroes';
import { rosterContributions, activeBays, suggestSwap } from '../../data/heroRoster';
import { LocalizedMessage as GameLocalizedMessage } from '../../i18n/LocalizedText';
import { LocalizedMessage as GameLocalizedMessage2 } from '../../i18n/LocalizedText';
import { Chip, CooldownButton, GREEN, RARITY_FLOURISH, RESEARCH_GLYPH, SectionTitle, actionMaterial, fmtN, shortName } from './armyShared';
import { s } from './armyStyles';
import { generalForHero, WORLD_GENERALS } from '../../data/worldGenerals';
import { t } from '../../i18n';

export function StarRow({ star, size = 12 }: { star: number; size?: number }) {
  return (
    <View style={s.starRow}>
      {Array.from({ length: MAX_STAR + 1 }, (_, i) => (
        // An unearned star is `slate`, never `dim`. `skin.ts` defines `dim` as
        // "locked / unaffordable", and a star you are actively collecting
        // shards toward is neither — same rule the Season ladder's pips and
        // the hero roster's rarity materials both follow.
        <Icon3D key={i} name="star" size={size} material={i <= star ? 'gold' : 'slate'} flat />
      ))}
    </View>
  );
}

/** Stored star (0-based) as the number a player should read (1-based). */
export const starDisplay = (star: number) => star + 1;

/**
 * A bonus fraction as a percentage.
 *
 * One decimal below 10%, none above: a single hero contributes ~0.9% early on,
 * and rounding that to "+1%" makes three different heroes print the same
 * number — which is exactly the attribution the contribution row exists to give.
 */
export const pctOf = (f: number) => `+${(f * 100).toFixed(f < 0.1 ? 1 : 0)}%`;

/**
 * The four hero stats, as a glyph plus the material that colours it.
 *
 * ⚠️ THE GLYPHS ARE THE ONES `RESEARCH_GLYPH` ALREADY USES for the identical
 * four stats — attack is a dagger, defense a shield, health a medal — because
 * Military Research sits two sections up the same screen and a player who has
 * learned "dagger = attack" there must not meet a second mark for it here.
 * The old row drew `Icons.swords`, which is one of the BITMAP overrides in
 * `theme/icons.ts`: `createImageGameIcon` renders the image at 2.4x its box
 * with no clipping and discards `color` outright, so at `size={10}` the ATK
 * pip painted an uncoloured 24px picture over a 10px slot.
 */
export const HERO_STAT: Record<'atk' | 'def' | 'hp' | 'pwr', { glyph: GlyphName; material: MaterialName }> = {
  atk: { glyph: 'dagger',    material: 'red'   },
  def: { glyph: 'shield',    material: 'blue'  },
  hp:  { glyph: 'medal',     material: 'green' },
  pwr: { glyph: 'bolt',      material: 'gold'  },
};

/**
 * One stat, with what the NEXT level would add.
 *
 * The card asked the player to spend money on "Level up" and then showed them
 * four numbers that had silently moved. The delta is the actual thing being
 * bought, so it belongs next to the price.
 *
 * ⚠️ It took an `isDark` PROP threaded down from the roster, and picked its
 * face from an eight-branch ternary of raw Tailwind hexes — four stats times
 * two themes. All eight are gone: `Well` follows the theme by itself and the
 * stat's identity is carried by its glyph, which is the same division of
 * labour the War Room's target pods use. Ink stays neutral on purpose — a
 * readout is not `bad` because it happens to be the attack number.
 */
export function HeroStatPip({
  label,
  value,
  delta,
  type = 'atk',
}: {
  label: string;
  value: number;
  delta?: number;
  type?: 'atk' | 'def' | 'hp' | 'pwr';
}) {
  const st = HERO_STAT[type];
  return (
    <Well style={s.flex1} contentStyle={s.heroStatPip}>
      <View style={s.heroStatEyebrow}>
        {/* `Icon3D` does not flip itself off SurfaceContext the way `T3D`
            does — but a stat glyph is drawn in its OWN accent here, and every
            material's layer 1 is `m.stroke`, a near-black of that hue, so it
            keeps its outline on a light well and on a dark one. */}
        <Icon3D name={st.glyph} size={10} material={st.material} flat />
        {/* ⚠️ `primary`, not `Label`'s default `soft`. An 8px eyebrow is a
            de-emphasised caption on a paragraph and the NAME of the readout in
            a pod — and `soft` at 8px measures 3.08:1 against a light well,
            against 5.86:1 for `primary`. Measured in the browser. */}
        <Label localize size={8} ink="primary" numberOfLines={1}>{label}</Label>
      </View>
      <ValueSm size={12} align="center" ink={type === 'pwr' ? 'money' : 'primary'}
        numberOfLines={1} adjustsFontSizeToFit>
        {value.toLocaleString()}
      </ValueSm>
      {!!delta && delta > 0 && <Chip label={`+${delta.toLocaleString()}`} material="green" compact />}
    </Well>
  );
}

/**
 * One of the three army-wide percentages an equipped roster produces.
 *
 * Same shape and the same `HERO_STAT` row as the per-hero pips directly below
 * it, which is the point: "ARMY ATTACK +12%" and the hero's own "ATK 840" are
 * the same stat at two scales, and they used to be drawn by two different
 * hand-rolled boxes with two different palettes.
 */
export function HeroBuffPod({ type, label, value, active }: {
  type: 'atk' | 'def' | 'hp'; label: string; value: string; active: boolean;
}) {
  const st = HERO_STAT[type];
  return (
    <Well style={s.flex1} contentStyle={s.heroStatPip}>
      <View style={s.heroStatEyebrow}>
        <Icon3D name={st.glyph} size={11} material={st.material} flat />
        <Label localize size={8} ink="primary" numberOfLines={1}>{label}</Label>
      </View>
      <ValueSm size={14} align="center" ink={active ? 'good' : 'muted'} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </ValueSm>
    </Well>
  );
}

/**
 * One of the three roster bays.
 *
 * ⚠️ The empty bay's hole was branched on the THEME, and that was wrong in
 * both directions: an empty bay's button is always `material="slate"`, and
 * `slate` is one of the two theme-independent constants this kit keeps (the
 * tab bar depends on it for exactly the same reason). So the surface behind
 * the hole is dark in light mode too, and the light branch painted a pale
 * grey socket — plus a `#475569` plus sign — onto it. The hole is recessed
 * against its BUTTON, never against the page.
 */
export function EquipBay({ heroId, canFill, onPress }: {
  heroId: string | null; canFill: boolean; onPress: () => void;
}) {
  const def = heroId ? HERO_BY_ID[heroId] : null;
  return (
    <Btn3D
      material={def ? RARITY_MATERIAL[def.rarity] : 'slate'}
      size="sm" block style={s.flex1} contentStyle={s.bay}
      onPress={onPress}
      accessibilityLabel={def ? `Stand down ${def.name}` : canFill ? 'Fill this bay with your strongest hero' : 'Empty roster bay'}
    >
      {def ? (
        <>
          <HeroPortrait hero={def.id} size={42} material={RARITY_MATERIAL[def.rarity]}
            flourish={RARITY_FLOURISH[def.rarity]} />
          <T3D variant="label" size={8} align="center" numberOfLines={1} stroke={0}
            containerStyle={s.bayLabel}>
            {shortName(def)}
          </T3D>
          <Chip label="ACTIVE" material="green" compact />
        </>
      ) : (
        <>
          <View style={s.bayHole}>
            <Icon3D name="plus" size={18} material="paper" flat />
          </View>
          <T3D localize variant="label" size={8} align="center" numberOfLines={1} stroke={0}
            containerStyle={s.bayLabel}>
            {canFill ? 'Tap to fill' : 'Empty'}
          </T3D>
        </>
      )}
    </Btn3D>
  );
}

export function HeroesSection() {
  const [tab, setTab] = useState<'roster' | 'recruit'>('roster');
  const heroShards   = useGameStore(st => st.heroShards);
  const ownedHeroes  = useGameStore(st => st.ownedHeroes);
  const nextFreeAt   = useGameStore(st => st.nextFreeRecruitAt);
  const now = useScreenNow(5_000);

  const recruitable = HERO_CATALOG.filter(h => !ownedHeroes[h.id] && (heroShards[h.id] ?? 0) >= RECRUIT_SHARD_COST).length;
  const evolvable = HERO_CATALOG.filter(h => {
    const o = ownedHeroes[h.id];
    return o && o.star < MAX_STAR && (heroShards[h.id] ?? 0) >= EVOLVE_SHARD_COST[o.star];
  }).length;
  const freeReady = (nextFreeAt.standard <= now ? 1 : 0) + (nextFreeAt.premium <= now ? 1 : 0);

  return (
    <View style={s.flex1}>
      <View style={s.tabsWrap}>
        <Tabs3D
          tabs={[
            { key: 'roster', label: 'Roster', badge: recruitable + evolvable },
            { key: 'recruit', label: 'Recruit', badge: freeReady },
          ]}
          active={tab}
          onChange={k => setTab(k as 'roster' | 'recruit')}
          material="gold"
        />
      </View>
      {tab === 'roster' ? <HeroRosterTab /> : <HeroRecruitTab />}
    </View>
  );
}

export function HeroRosterTab() {
  const toast = useToast();
  const heroShards      = useGameStore(st => st.heroShards);
  const heroXp = useGameStore(st => st.heroXp);
  const ownedHeroes     = useGameStore(st => st.ownedHeroes);
  const activeHeroIds   = useGameStore(st => st.activeHeroIds);
  const money           = useGameStore(st => st.money);
  const recruitFromShards = useGameStore(st => st.recruitHeroFromShards);
  const evolveHero      = useGameStore(st => st.evolveHero);
  const levelUpHero     = useGameStore(st => st.levelUpHero);
  const setHeroActive   = useGameStore(st => st.setHeroActive);
  const heroPower       = useGameStore(st => st.heroPower);
  const totalActiveHeroPower = useGameStore(st => st.totalActiveHeroPower);
  const heroAttackBonus  = useGameStore(st => st.heroAttackBonus);
  const heroDefenseBonus = useGameStore(st => st.heroDefenseBonus);
  const heroHealthBonus  = useGameStore(st => st.heroHealthBonus);

  // Owned heroes first (rarest first — the ones worth showing off), then the
  // still-locked roster with shard progress toward recruiting them.
  const owned = HERO_CATALOG.filter(h => ownedHeroes[h.id])
    .sort((a, b) => RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity]);
  const locked = HERO_CATALOG.filter(h => !ownedHeroes[h.id])
    .sort((a, b) => (heroShards[b.id] ?? 0) / RECRUIT_SHARD_COST - (heroShards[a.id] ?? 0) / RECRUIT_SHARD_COST);

  // Who is producing the bonus, who should be on the field, and which bays are
  // sitting empty — all three from `data/heroRoster.ts`, which is pure and
  // tested. See rosterContributions() for why the shares are scaled.
  const contributions = rosterContributions(activeHeroIds ?? [], ownedHeroes ?? {}, heroXp);
  const contribById = new Map(contributions.map(c => [c.id, c]));
  const bays = activeBays(activeHeroIds ?? [], MAX_ACTIVE_HEROES);
  const swap = suggestSwap(activeHeroIds ?? [], ownedHeroes ?? {}, MAX_ACTIVE_HEROES, heroXp);
  const swapIn = swap ? HERO_BY_ID[swap.inId] : null;
  const swapOut = swap?.outId ? HERO_BY_ID[swap.outId] : null;
  const capped = Math.max(heroAttackBonus(), heroDefenseBonus(), heroHealthBonus()) >= HERO_BONUS_CAP - 1e-9;

  /** Bring `inId` on, standing `outId` down first when the roster is full. */
  const applySwap = () => {
    if (!swap || !swapIn) return;
    if (swap.outId) setHeroActive(swap.outId, false);
    if (setHeroActive(swap.inId, true)) {
      toast.show({
        variant: 'success',
        title: `${shortName(swapIn)} equipped`,
        subtitle: swapOut ? `${shortName(swapOut)} stood down` : `+${fmtN(swap.gain)} hero power`,
      });
    }
  };

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      {/* Active Roster Command Deck */}
      <Panel padding={12} headerTone="gold" title="Active roster"
        titleIcon={<Icon3D name="medal" size={18} material="paper" flat />}
        titleRight={<Chip label={`${activeHeroIds.length}/${MAX_ACTIVE_HEROES}`} material="gold" compact />}>
        <Caption localize size={11} numberOfLines={3}>
          Commanders never fight themselves — an equipped hero converts their own stats into
          an army-wide percentage that applies in every battle, attacking or defending.
        </Caption>

        {/* 3 Command Bays */}
        <View style={[s.bayRow, s.mt8]}>
          {bays.map((id, i) => (
            <EquipBay
              key={id ?? `empty-${i}`}
              heroId={id}
              canFill={!!swap && !swap.outId}
              onPress={() => {
                if (id) {
                  const def = HERO_BY_ID[id];
                  if (setHeroActive(id, false)) {
                    toast.show({ variant: 'warning', title: `${def ? shortName(def) : 'Hero'} stood down` });
                  }
                } else if (swap && !swap.outId) {
                  applySwap();
                } else {
                  toast.show({ variant: 'warning', title: 'Nobody on the bench', subtitle: 'Recruit or level a hero first' });
                }
              }}
            />
          ))}
        </View>

        {/* What an equipped roster is actually paying out, army-wide. */}
        <View style={s.heroBuffGrid}>
          <HeroBuffPod type="atk" label="ARMY ATTACK"
            value={`+${Math.round(heroAttackBonus() * 100)}%`} active={heroAttackBonus() > 0} />
          <HeroBuffPod type="def" label="ARMY DEFENSE"
            value={`+${Math.round(heroDefenseBonus() * 100)}%`} active={heroDefenseBonus() > 0} />
          <HeroBuffPod type="hp" label="ARMY HEALTH"
            value={`+${Math.round(heroHealthBonus() * 100)}%`} active={heroHealthBonus() > 0} />
        </View>

        <View style={[s.row, s.mt8]}>
          <Icon3D name="target" size={15} material="gold" flat />
          <Caption localize size={10} ink="soft" containerStyle={s.shrink} numberOfLines={2}>
            {activeHeroIds.length === 0
              ? 'Nothing equipped — these three are all at zero until you bring someone on.'
              : capped
                ? <GameLocalizedMessage message={"Roster bonus is at its {{v1}}% ceiling. {{v2}} hero power on the field."} values={{v1: (Math.round(HERO_BONUS_CAP * 100)), v2: (fmtN(totalActiveHeroPower()))}} />
                : <GameLocalizedMessage message={"Stacks with Military Research, and the attack planner shows the combined figure. {{v1}} hero power on the field."} values={{v1: (fmtN(totalActiveHeroPower()))}} />}
          </Caption>
        </View>

        {/* Tactical Swap Suggestion */}
        {swap && swapIn ? (
          // ⚠️ Not a saturated gold surface, however much an advisory card
          // wants one. `gold`'s face is a LIGHT one, and the `soft` ink a
          // `Caption` takes on a dark-tone material lands mid-grey on top of
          // it — measured at 1.5:1 when the same swap was tried on the War
          // Room's counter callout. The gold is carried by the medallion, the
          // "+N PWR" chip and the button, all of which draw their own ground.
          <Well contentStyle={s.heroSwapAdvisor} style={s.mt10}>
            <View style={s.heroSwapAdvisorTop}>
              {/* `glyphOn`, not the slot's own material — a glyph drawn in the
                  material its container is painted from traces that container's
                  outline and reads as a blank square. */}
              <Slot3D size={36} material="gold" icon={<Icon3D name="crown" size={18} material={glyphOn('gold')} />} />
              <View style={s.shrink}>
                <View style={s.rowBetween}>
                  {/* `primary`, not `warn`: amber at 9px on a light well
                      measures 3.35:1, and the gold is already carried by the
                      medallion, the PWR chip and the button. */}
                  <Label localize size={9} ink="primary">TACTICAL UPGRADE SUGGESTION</Label>
                  <Chip label={`+${fmtN(swap.gain)} PWR`} material="gold" compact />
                </View>
                <Caption localize size={11} style={s.mt4}>
                  {swapOut
                    ? <GameLocalizedMessage message={"Deploy {{v1}} to replace {{v2}} for increased army power."} values={{v1: (shortName(swapIn)), v2: (shortName(swapOut))}} />
                    : <GameLocalizedMessage message={"Deploy {{v1}} into your empty command bay."} values={{v1: (shortName(swapIn))}} />}
                </Caption>
              </View>
            </View>
            <Btn3D
              label={swapOut
                ? `Swap in ${shortName(swapIn)} (+${fmtN(swap.gain)} power)`
                : `Deploy ${shortName(swapIn)} (+${fmtN(swap.gain)} power)`}
              material="gold" size="sm" fullWidth style={s.mt8}
              accessibilityLabel={`Equip ${swapIn.name}`}
              onPress={applySwap}
            />
          </Well>
        ) : owned.length > MAX_ACTIVE_HEROES ? (
          <Caption localize size={10} ink="good" style={s.mt8} numberOfLines={2}><GameLocalizedMessage2 message={"This is the strongest {{v1}} you own — level or evolve someone to move the needle."} values={{v1: (MAX_ACTIVE_HEROES)}} /></Caption>
        ) : null}
      </Panel>

      {owned.length === 0 && (
        <Panel padding={16}>
          <View style={s.emptyRoster}>
            <HeroPortrait hero="_unknown" size={54} material="slate" silhouette />
            <Caption localize size={11} align="center" numberOfLines={3}><GameLocalizedMessage2 message={"No heroes recruited yet — collect {{v1}} shards of the same hero on the Recruit tab to bring them on."} values={{v1: (RECRUIT_SHARD_COST)}} /></Caption>
          </View>
        </Panel>
      )}

      {owned.map(def => {
        const o = ownedHeroes[def.id]!;
        const stats = heroStatsAt(def, o.level, o.star);
        const xp = heroXp[def.id] ?? 0;
        const power = heroPower(def.id);
        const cap = LEVEL_CAP_BY_STAR[o.star];
        const atCap = o.level >= cap;
        const atMaxStar = o.star >= MAX_STAR;
        const shards = heroShards[def.id] ?? 0;
        const evolveCost = atMaxStar ? 0 : EVOLVE_SHARD_COST[o.star];
        const isActive = activeHeroIds.includes(def.id);

        const nextLevelCost = atCap ? 0 : heroLevelUpCost(def.rarity, o.level);
        const canLevelUp = !atCap && !money.lt(nextLevelCost);
        const maxLevelCost = atCap ? 0 : heroLevelUpCostRange(def.rarity, o.level, cap);
        const canLevelMax = !atCap && !money.lt(maxLevelCost);

        // What the next level actually buys, so the delta sits beside the price.
        const nextStats = atCap ? null : heroStatsAt(def, o.level + 1, o.star);
        const contrib = contribById.get(def.id);

        return (
          <Panel
            key={def.id}
            padding={12}
            headerTone={RARITY_MATERIAL[def.rarity]}
            // The equipped card wears a green keyline. Both colours come off
            // the `green` material itself rather than a pair of hand-picked
            // Tailwind hexes per theme — `green` is a theme-independent accent,
            // so there was never a second version of it to pick.
            style={isActive ? { borderColor: GREEN.rim, borderBottomColor: GREEN.edge } : undefined}
          >
            <View style={s.heroHead}>
              <HeroPortrait hero={def.id} size={62} material={RARITY_MATERIAL[def.rarity]}
                flourish={RARITY_FLOURISH[def.rarity]} />
              <View style={s.shrink}>
                <View style={s.titleRow}>
                  <Value localize size={14} numberOfLines={1} containerStyle={s.shrink}>{def.name}</Value>
                  {isActive && <Chip label="ACTIVE COMMANDER" material="green" compact />}
                </View>
                <View style={s.titleRow}>
                  <Chip label={RARITY_LABEL[def.rarity].toUpperCase()} material={RARITY_MATERIAL[def.rarity]} compact />
                  <Caption localize size={11} numberOfLines={1} containerStyle={s.shrink}>{def.title}</Caption>
                </View>
                <StarRow star={o.star} />
                  <Caption localize size={10} style={{marginTop: 4}}><GameLocalizedMessage2 message={"Veterancy +{{v1}}% / {{v2}} XP"} values={{v1: (Math.round(heroVeterancy(xp) * 100)), v2: (xp)}} /></Caption>
              </View>
            </View>

            <Caption localize size={11} style={s.mt6} numberOfLines={2}>{def.description}</Caption>
            <WorldRoleLine heroId={def.id} />

            {/* 4-Stat Tactical Matrix */}
            <View style={s.statStrip}>
              <HeroStatPip label="ATK" value={stats.attack} delta={nextStats ? nextStats.attack - stats.attack : undefined} type="atk" />
              <HeroStatPip label="DEF" value={stats.defense} delta={nextStats ? nextStats.defense - stats.defense : undefined} type="def" />
              <HeroStatPip label="HP" value={stats.health} delta={nextStats ? nextStats.health - stats.health : undefined} type="hp" />
              <HeroStatPip label="PWR" value={power} type="pwr" />
            </View>

            {/* Battle Contribution Hub */}
            {isActive && contrib && (
              <Well contentStyle={s.wellPad} style={s.mt8}>
                <View style={s.rowBetween}>
                  <Label localize size={9}>Adding to every battle</Label>
                  <Caption localize size={10} ink="soft">their share of the roster</Caption>
                </View>
                <View style={[s.contribRow, s.mt4]}>
                  <ValueSm localize size={11} ink="good"><GameLocalizedMessage2 message={"{{v1}} attack"} values={{v1: (pctOf(contrib.attack))}} /></ValueSm>
                  <ValueSm localize size={11} ink="good"><GameLocalizedMessage2 message={"{{v1}} defense"} values={{v1: (pctOf(contrib.defense))}} /></ValueSm>
                  <ValueSm localize size={11} ink="good"><GameLocalizedMessage2 message={"{{v1}} health"} values={{v1: (pctOf(contrib.health))}} /></ValueSm>
                </View>
              </Well>
            )}

            {/* Level (money) and star (shards) are two separate progressions,
                so they get two separate tracks in one recessed area. */}
            <Well contentStyle={s.heroDualTrack} style={s.mt8}>
              <View style={s.rowBetween}>
                <Caption localize size={11}>Level Mastery</Caption>
                <ValueSm size={12} ink={atCap ? 'warn' : 'primary'}>
                  {o.level} / {cap}{atCap ? ' — at star ceiling' : ''}
                </ValueSm>
              </View>
              <Bar3D value={cap > 0 ? o.level / cap : 0} material={RARITY_MATERIAL[def.rarity]} height={10} style={s.mt4} />

              <View style={[s.rowBetween, s.mt8]}>
                <Caption localize size={11}><GameLocalizedMessage2 message={"Star Ascension ({{v1}} / {{v2}})"} values={{v1: (starDisplay(o.star)), v2: (starDisplay(MAX_STAR))}} /></Caption>
                <ValueSm localize size={12} ink={!atMaxStar && shards >= evolveCost ? 'good' : 'soft'}>
                  {atMaxStar ? 'Max Star Reached' : <GameLocalizedMessage message={"{{v1}} / {{v2}} shards"} values={{v1: (shards.toLocaleString()), v2: (evolveCost)}} />}
                </ValueSm>
              </View>
              {!atMaxStar && (
                <>
                  <Bar3D value={evolveCost > 0 ? Math.min(1, shards / evolveCost) : 0}
                    material="purple" height={10} style={s.mt4} />
                  <Caption localize size={10} ink="soft" style={s.mt4} numberOfLines={2}><GameLocalizedMessage2 message={"Ascending to Star {{v1}} elevates level cap to {{v2}}."} values={{v1: (starDisplay(o.star + 1)), v2: (LEVEL_CAP_BY_STAR[o.star + 1])}} /></Caption>
                </>
              )}
            </Well>

            <Btn3D
              label={isActive ? 'Stood Down' : 'Equip in Active Bay'}
              material={isActive ? 'red' : actionMaterial(activeHeroIds.length < MAX_ACTIVE_HEROES || isActive, 'green')}
              muted={!isActive && activeHeroIds.length >= MAX_ACTIVE_HEROES}
              disabled={!isActive && activeHeroIds.length >= MAX_ACTIVE_HEROES}
              fullWidth style={s.mt8}
              accessibilityLabel={`${isActive ? 'Unequip' : 'Equip'} ${def.name}`}
              onPress={() => {
                if (setHeroActive(def.id, !isActive)) {
                  toast.show({ variant: isActive ? 'warning' : 'success', title: isActive ? `${def.name} stood down` : `${def.name} equipped` });
                } else if (!isActive) {
                  toast.show({ variant: 'warning', title: 'Roster full', subtitle: `Unequip someone first — max ${MAX_ACTIVE_HEROES}` });
                }
              }}
            />

            {!atCap ? (
              <>
                <Btn3D
                  label={canLevelUp ? `Level up · ${fmt(nextLevelCost)}` : `Need ${fmt(nextLevelCost)}`}
                  material={actionMaterial(canLevelUp, 'blue')}
                  muted={!canLevelUp} disabled={!canLevelUp} fullWidth style={s.mt8}
                  accessibilityLabel={`Level up ${def.name}`}
                  onPress={() => { if (levelUpHero(def.id, 1)) toast.show({ variant: 'success', title: `${def.name} → Lv ${o.level + 1}` }); }}
                />
                {cap - o.level > 1 && (
                  <Btn3D
                    label={canLevelMax ? `Max to Lv ${cap} · ${fmt(maxLevelCost)}` : `Max · need ${fmt(maxLevelCost)}`}
                    material={actionMaterial(canLevelMax, 'blue')}
                    muted={!canLevelMax} disabled={!canLevelMax} size="sm" fullWidth style={s.mt6}
                    accessibilityLabel={`Level ${def.name} to the cap`}
                    onPress={() => { if (levelUpHero(def.id, cap - o.level)) toast.show({ variant: 'success', title: `${def.name} → Lv ${cap}` }); }}
                  />
                )}
              </>
            ) : atMaxStar ? (
              <Well contentStyle={s.wellPad} style={s.mt8}>
                <ValueSm localize size={12} align="center" ink="money">Max star, max level</ValueSm>
              </Well>
            ) : (
              <Btn3D
                label={shards >= evolveCost ? `Evolve Star · ${evolveCost} shards` : `Need ${evolveCost} shards (have ${shards})`}
                material={actionMaterial(shards >= evolveCost, 'purple')}
                muted={shards < evolveCost} disabled={shards < evolveCost} fullWidth style={s.mt8}
                accessibilityLabel={`Evolve ${def.name} to Star ${o.star + 1}`}
                onPress={() => { if (evolveHero(def.id)) toast.show({ variant: 'success', title: `${def.name} evolved`, subtitle: `Star ${o.star + 1} — level cap ${LEVEL_CAP_BY_STAR[o.star + 1]}` }); }}
              />
            )}
          </Panel>
        );
      })}

      {locked.length > 0 && (
        <>
          <SectionTitle title="Not yet recruited" action={`closest first · ${locked.length} left`} />
          {locked.map(def => {
            const shards = heroShards[def.id] ?? 0;
            const ready = shards >= RECRUIT_SHARD_COST;
            return (
              <Panel key={def.id} padding={12} headerTone={ready ? RARITY_MATERIAL[def.rarity] : 'slate'}>
                <View style={s.heroHead}>
                  <HeroPortrait hero={def.id} size={50}
                    material={RARITY_MATERIAL[def.rarity]}
                    flourish={ready ? RARITY_FLOURISH[def.rarity] : 'none'}
                    silhouette={!ready} />
                  <View style={s.shrink}>
                    <View style={s.titleRow}>
                      <ValueSm localize size={13} numberOfLines={1} containerStyle={s.shrink}
                        ink={ready ? 'primary' : 'soft'}>{def.name}</ValueSm>
                      <Chip label={RARITY_LABEL[def.rarity].toUpperCase()} material={RARITY_MATERIAL[def.rarity]} compact />
                      {ready && <Chip label="READY" material="green" compact />}
                    </View>
                    <Caption localize size={11} numberOfLines={1}>{def.title}</Caption>
                    <Caption localize size={11} ink={ready ? 'good' : 'soft'}><GameLocalizedMessage2 message={"{{v1}} / {{v2}} shards collected"} values={{v1: (shards.toLocaleString()), v2: (RECRUIT_SHARD_COST)}} /></Caption>
                  </View>
                </View>
                <Bar3D value={Math.min(1, shards / RECRUIT_SHARD_COST)}
                  material={ready ? RARITY_MATERIAL[def.rarity] : 'slate'} height={10} style={s.mt8} />
                <Btn3D
                  label={ready ? `Recruit ${shortName(def)}` : `Need ${RECRUIT_SHARD_COST - shards} more shards`}
                  material={actionMaterial(ready, 'green')}
                  muted={!ready} disabled={!ready} fullWidth style={s.mt8}
                  accessibilityLabel={`Recruit ${def.name}`}
                  onPress={() => { if (recruitFromShards(def.id)) toast.show({ variant: 'success', title: `${def.name} recruited!`, subtitle: def.title }); }}
                />
              </Panel>
            );
          })}
        </>
      )}
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

export const RARITY_ORDER: Record<HeroRarity, number> = { legendary: 2, epic: 1, rare: 0 };
export const POOL_MATERIAL: Record<RecruitPool, MaterialName> = { standard: 'blue', premium: 'gold' };
/** Rarest first — the row is read top-down as "what are my chances of the good one". */
export const RARITY_ODDS_ORDER: HeroRarity[] = ['legendary', 'epic', 'rare'];

export function HeroRecruitTab() {
  const toast = useToast();
  const money         = useGameStore(st => st.money);
  const nextFreeAt    = useGameStore(st => st.nextFreeRecruitAt);
  const recruitDraw   = useGameStore(st => st.recruitDraw);
  const lastResult    = useGameStore(st => st.lastHeroRecruitResult);
  const clearResult   = useGameStore(st => st.clearHeroRecruitResult);
  const heroShards    = useGameStore(st => st.heroShards);
  const ownedHeroes   = useGameStore(st => st.ownedHeroes);

  const haul = useMemo(() => {
    if (!lastResult) return [];
    const byHero = new Map<string, number>();
    for (const p of lastResult.pulls) byHero.set(p.heroId, (byHero.get(p.heroId) ?? 0) + p.shards);
    return [...byHero.entries()]
      .map(([id, shards]) => ({ def: HERO_BY_ID[id], shards }))
      .filter(r => !!r.def)
      .sort((a, b) => RARITY_ORDER[b.def.rarity] - RARITY_ORDER[a.def.rarity]);
  }, [lastResult]);

  /* The three you are closest to owning — what a pull is actually FOR. */
  const closest = HERO_CATALOG
    .filter(h => !ownedHeroes[h.id])
    .map(def => ({ def, shards: heroShards[def.id] ?? 0 }))
    .sort((a, b) => b.shards - a.shards)
    .slice(0, 3)
    .filter(r => r.shards > 0);

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      {lastResult && haul.length > 0 && (
        <Panel padding={12} title="Recruitment results" headerTone={POOL_MATERIAL[lastResult.pool]}
          titleIcon={<Icon3D name={lastResult.pool === 'premium' ? 'gem' : 'gift'} size={18} material="paper" flat />}>
          <View style={s.haulRow}>
            {haul.map(({ def, shards }) => {
              const held = heroShards[def.id] ?? 0;
              const isOwned = !!ownedHeroes[def.id];
              return (
                <View key={def.id} style={s.haulItem}>
                  <HeroPortrait hero={def.id} size={52} material={RARITY_MATERIAL[def.rarity]}
                    flourish={RARITY_FLOURISH[def.rarity]} silhouette={!isOwned} />
                  <T3D variant="label" size={8} align="center" numberOfLines={1} stroke={0}>
                    {shortName(def)}
                  </T3D>
                  <ValueSm size={11} align="center" ink="money">+{shards}</ValueSm>
                  {!isOwned && (
                    <Caption localize size={10} align="center" ink={held >= RECRUIT_SHARD_COST ? 'good' : 'soft'}>
                      {held >= RECRUIT_SHARD_COST ? 'Ready' : `${held}/${RECRUIT_SHARD_COST}`}
                    </Caption>
                  )}
                </View>
              );
            })}
          </View>
          <Caption localize size={10} ink="soft" style={s.mt6} numberOfLines={2}><GameLocalizedMessage2 message={"Shards stack per hero. Recruit them from the Roster tab once one of them reaches {{v1}}."} values={{v1: (RECRUIT_SHARD_COST)}} /></Caption>
          <Btn3D label="Dismiss" material="slate" size="sm" fullWidth style={s.mt8} onPress={clearResult} />
        </Panel>
      )}

      {closest.length > 0 && (
        <Panel padding={12} title="Closest to recruiting" headerTone="purple"
          titleIcon={<Icon3D name="target" size={18} material="paper" flat />}>
          {closest.map(({ def, shards }, i) => (
            <View key={def.id} style={i > 0 ? s.mt8 : undefined}>
              <View style={s.row}>
                <HeroPortrait hero={def.id} size={34} material={RARITY_MATERIAL[def.rarity]}
                  silhouette={shards < RECRUIT_SHARD_COST} />
                <View style={s.shrink}>
                  <ValueSm localize size={12} numberOfLines={1}>{def.name}</ValueSm>
                  <Caption localize size={11}>{def.title}</Caption>
                </View>
                <ValueSm size={12} ink={shards >= RECRUIT_SHARD_COST ? 'good' : 'soft'}>
                  {shards}/{RECRUIT_SHARD_COST}
                </ValueSm>
              </View>
              <Bar3D value={Math.min(1, shards / RECRUIT_SHARD_COST)}
                material={RARITY_MATERIAL[def.rarity]} height={8} style={s.mt4} />
            </View>
          ))}
        </Panel>
      )}

      {(['standard', 'premium'] as RecruitPool[]).map(pool => {
        const freeReady = Date.now() >= (nextFreeAt[pool] ?? 0);
        const cost = RECRUIT_COST[pool];
        const canAfford1 = !money.lt(cost);
        const canAfford10 = !money.lt(cost * 10);
        const odds = poolOdds(pool);
        return (
          <Panel key={pool} padding={12} title={POOL_LABEL[pool]} headerTone={POOL_MATERIAL[pool]}
            titleIcon={<Icon3D name={pool === 'premium' ? 'gem' : 'gift'} size={18} material="paper" flat />}>
            <View style={s.row}>
              <Slot3D size={44} material={POOL_MATERIAL[pool]}
                icon={<Icon3D name={pool === 'premium' ? 'gem' : 'gift'} size={21} material={POOL_MATERIAL[pool]} />} />
              <View style={s.shrink}>
                <Caption localize size={11} numberOfLines={3}><GameLocalizedMessage2 message={"{{v1}} shards per pull, spread across the catalogue.{{v2}} of one hero recruits them; {{v3}} more raises their star."} values={{v1: (SHARDS_PER_PULL), v2: (RECRUIT_SHARD_COST), v3: (EVOLVE_SHARD_COST[0])}} /></Caption>
              </View>
            </View>

            {/* The published odds. Each pod carries its RARITY material rather
                than one shared grey — the three are read across as a ladder,
                and `poolOdds` is the thing that makes the ladder checkable. */}
            <View style={s.heroOddsGrid}>
              {RARITY_ODDS_ORDER.map(r => (
                <Well key={r} style={s.flex1} contentStyle={s.heroStatPip}>
                  {/* The same rarity chip the hero cards wear, not a glyph:
                      the label is already one word, so a mark beside it would
                      buy an <Svg> to repeat what the word said — while the
                      chip's material is the rarity colour these pods were
                      missing entirely. */}
                  <Chip label={RARITY_LABEL[r].toUpperCase()} material={RARITY_MATERIAL[r]} compact />
                  <ValueSm size={12} align="center" numberOfLines={1} adjustsFontSizeToFit
                    ink={r === 'legendary' ? 'money' : r === 'epic' ? 'warn' : 'soft'}>
                    {(odds[r] * 100).toFixed(odds[r] < 0.1 ? 1 : 0)}%
                  </ValueSm>
                </Well>
              ))}
            </View>

            {freeReady ? (
              <Btn3D
                label="Free Recruit ×1"
                material="green" glow fullWidth style={s.mt8}
                accessibilityLabel={`Free recruit from ${POOL_LABEL[pool]}`}
                onPress={() => { if (recruitDraw(pool, 1, true)) toast.show({ variant: 'success', title: 'Free recruit claimed' }); }}
              />
            ) : (
              <CooldownButton readyAt={nextFreeAt[pool] ?? 0} />
            )}

            {/* One extra STANDARD pull a day, on the same free path the
                cooldown recruit uses — so the odds, the shard maths and the
                result modal are the published ones and not a second
                implementation. Premium is deliberately not offered: it is the
                priced pool, and a daily free premium draw would undo the
                re-anchor that made a chased legendary cost ~0.7B. */}
            {pool === 'standard' && (
              <AdRescueButton
                boost="heroShard"
                material="purple"
                label="One more standard draw"
                sublabel="Same odds as the free recruit"
                successTitle="Draw claimed"
                successSubtitle="Shards added to your roster."
              />
            )}

            <View style={[s.row, s.mt8]}>
              <Btn3D
                label={`Recruit ×1 — ${fmt(cost)}`}
                material={actionMaterial(canAfford1, POOL_MATERIAL[pool])}
                muted={!canAfford1} disabled={!canAfford1} style={s.flex1}
                accessibilityLabel={`Recruit once from ${POOL_LABEL[pool]}`}
                onPress={() => { if (recruitDraw(pool, 1, false)) toast.show({ variant: 'success', title: 'Recruitment complete' }); }}
              />
              <Btn3D
                label={`×10 — ${fmt(cost * 10)}`}
                material={actionMaterial(canAfford10, POOL_MATERIAL[pool])}
                muted={!canAfford10} disabled={!canAfford10} style={s.flex1}
                accessibilityLabel={`Recruit ten times from ${POOL_LABEL[pool]}`}
                onPress={() => { if (recruitDraw(pool, 10, false)) toast.show({ variant: 'success', title: 'Recruitment complete', subtitle: '×10' }); }}
              />
            </View>
          </Panel>
        );
      })}
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// SCREEN — hub + drill-down, mirroring EmpireScreen
// ═════════════════════════════════════════════════════════════════════════════
/**
 * "Ready in 4m 12s" for whatever this section finishes soonest.
 *
 * Its own component so the once-a-second clock re-renders THIS LABEL and
 * nothing else. Calling useScreenNow() up in ArmyScreen would re-render all
 * four cards, their stat wells and their medallions every single second.
 */

/** A hero who also leads World marches says so — one commander cast (data/worldGenerals.ts). */
function WorldRoleLine({ heroId }: { heroId: string }) {
  const g = generalForHero(heroId);
  if (!g) return null;
  const rule = WORLD_GENERALS[g];
  return <Caption size={11} ink="good" style={s.mt4}>{t('Also leads World marches as {{v1}}: {{v2}}', { v1: t(rule.role), v2: t(rule.effect) })}</Caption>;
}
