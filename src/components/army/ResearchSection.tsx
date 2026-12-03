import { useState } from 'react';
import { View, ScrollView } from 'react-native';
import { useGameStore } from '../../store/gameStore';
import { useToast } from '../ui';
import { Tabs3D, Panel, Well, Btn3D, Slot3D, Icon3D, Value, ValueSm, Caption } from '../ui3d';
import { fmt } from '../../theme/tokens';
import { MILITARY_RESEARCH, RESEARCH_BY_ID, BRANCH_LABEL, BRANCH_BLURB, BRANCH_GATE, researchCost, researchDuration, researchSupplies, researchEffect, researchEffectDelta, REDUCING_TARGETS, type MilitaryResearchDef, type ResearchBranch } from '../../data/militaryResearch';
import { MAX_STAR } from '../../data/heroes';
import { toNumberSafe } from '../../lib/num';
import { LocalizedMessage as GameLocalizedMessage } from '../../i18n/LocalizedText';
import { LocalizedMessage as GameLocalizedMessage2 } from '../../i18n/LocalizedText';
import { BatchProgress, Cell, Chip, Countdown, RESEARCH_EFFECT_BLURB, RESEARCH_GLYPH, actionMaterial, fmtDuration } from './armyShared';
import { StatStrip } from '../ui/StatStrip';
import { starDisplay } from './HeroesSection';
import { s } from './armyStyles';

export function fmtEffect(def: MilitaryResearchDef, v: number): string {
  const sign = REDUCING_TARGETS.has(def.target) ? '-' : '+';
  return def.display === 'percent' ? `${sign}${Math.round(v * 100)}%` : `${sign}${Math.round(v)}`;
}

/**
 * Every active multiplier in one place. Idle-game players want to see the
 * whole stack without opening 14 individual cards — this is that sheet.
 * One row per node, in the same three-branch order as the tabs above it.
 */
export function DoctrineSummary({ levels }: { levels: Record<string, number> }) {
  return (
    <Panel padding={12} title="Doctrine summary" headerTone="purple">
      <View style={s.summaryGrid}>
        {MILITARY_RESEARCH.map(def => {
          const level = levels[def.id] ?? 0;
          const effect = researchEffect(def, level);
          return (
            <View key={def.id} style={s.summaryCell}>
              <Caption localize size={10} numberOfLines={1}>{def.name}</Caption>
              <ValueSm size={12} ink={level > 0 ? 'good' : 'muted'}>{fmtEffect(def, effect)}</ValueSm>
            </View>
          );
        })}
      </View>
    </Panel>
  );
}

export function ResearchSection() {
  const toast = useToast();
  const money           = useGameStore(st => st.money);
  const supplies        = useGameStore(st => st.supplies);
  const barracksLevel   = useGameStore(st => st.barracksLevel);
  const levels          = useGameStore(st => st.militaryResearchLevels);
  const active          = useGameStore(st => st.activeMilitaryResearch);
  const startResearch   = useGameStore(st => st.startMilitaryResearch);
  const cancelResearch  = useGameStore(st => st.cancelMilitaryResearch);

  const [branch, setBranch] = useState<ResearchBranch>('combat');

  const totalLevels = MILITARY_RESEARCH.reduce((sum, d) => sum + (levels[d.id] ?? 0), 0);
  const researchedNodes = MILITARY_RESEARCH.filter(d => (levels[d.id] ?? 0) > 0).length;
  const nodes = MILITARY_RESEARCH.filter(d => d.branch === branch);
  const branchUnlocked = barracksLevel >= BRANCH_GATE[branch];

  return (
    <View style={s.flex1}>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <Panel padding={12} headerTone="purple" title="The lab"
          titleIcon={<Icon3D name="research" size={18} material="paper" flat />}>
          <Caption localize size={11} numberOfLines={4}>
            Permanent multipliers on every battle you fight and every troop you train.
            One project at a time; each level costs money, supplies AND real time, and
            survives prestige.
          </Caption>
          {/* Where the numbers actually LAND. Research was a wall of percentages
              with no statement of what they multiplied — this is the line that
              ties the section to the War Room and the Barracks. */}
          <View style={[s.row, s.mt8]}>
            <Icon3D name="target" size={16} material="purple" flat />
            <Caption localize size={10} containerStyle={s.shrink} numberOfLines={3}>
              Combat levels feed the attack planner's win estimate; logistics and medical
              feed the Barracks and the Field Hospital.
            </Caption>
          </View>
          <StatStrip style={s.mt8}>
            <Cell value={String(totalLevels)} label="Levels held" ink={totalLevels > 0 ? 'warn' : 'muted'} />
            <Cell value={String(researchedNodes)} label="Nodes opened" ink={researchedNodes > 0 ? 'good' : 'muted'} />
            <Cell value={active ? 'Busy' : 'Idle'} label="Lab status" ink={active ? 'warn' : 'good'} />
          </StatStrip>
        </Panel>

        {/* Pinned above the branch tabs — an active project belongs to exactly
            one branch, but its countdown matters no matter which tab you're on. */}
        {active && (() => {
          const def = RESEARCH_BY_ID[active.id];
          return (
            <Panel padding={12} title="In the lab" headerTone="purple">
              <View style={s.row}>
                <Slot3D size={42} material={def?.material ?? 'purple'}
                  icon={<Icon3D name={def ? (RESEARCH_GLYPH[def.target] ?? 'research') : 'research'}
                    size={21} material={def?.material ?? 'purple'} />} />
                <View style={s.shrink}>
                  <Value localize size={14}><GameLocalizedMessage2 message={"{{v1}} — Level {{v2}}"} values={{v1: (def?.name ?? active.id), v2: (active.level)}} /></Value>
                  <Countdown target={active.completesAt} prefix="Completes in " ink="warn" />
                </View>
              </View>
              {def && (
                <BatchProgress
                  completesAt={active.completesAt}
                  totalMs={researchDuration(def, active.level - 1) * 1000}
                  material="purple"
                />
              )}
              <Btn3D
                label="Abort project — no refund"
                material="red" size="sm" fullWidth style={s.mt10}
                onPress={() => {
                  cancelResearch();
                  toast.show({ variant: 'warning', title: 'Research aborted', subtitle: 'The funding is gone' });
                }}
              />
            </Panel>
          );
        })()}

        <View style={s.tabsWrap}>
          <Tabs3D
            tabs={(['combat', 'logistics', 'medical'] as const).map(b => ({
              key: b, label: BRANCH_LABEL[b],
            }))}
            active={branch}
            onChange={k => setBranch(k as ResearchBranch)}
            material="purple"
          />
        </View>
        <Caption localize size={11} style={s.mt4}>{BRANCH_BLURB[branch]}</Caption>

        {!branchUnlocked ? (
          <Well contentStyle={s.warnWell} style={s.mt8}>
            <ValueSm localize size={12} ink="warn"><GameLocalizedMessage2 message={"Requires Barracks L{{v1}}"} values={{v1: (BRANCH_GATE[branch])}} /></ValueSm>
            <Caption localize size={11}><GameLocalizedMessage2 message={"Upgrade the barracks to open {{v1}}."} values={{v1: (BRANCH_LABEL[branch])}} /></Caption>
          </Well>
        ) : nodes.map(def => {
          const level = levels[def.id] ?? 0;
          const cost = researchCost(def, level);
          const supplyCost = researchSupplies(def, level);
          const durSec = researchDuration(def, level);
          const affordable = !money.lt(cost) && supplies >= supplyCost;
          const isRunning = active?.id === def.id;
          const labBusy = !!active && !isRunning;
          const canStart = !active && affordable;
          const delta = researchEffectDelta(def, level);

          const blocker =
            isRunning ? null
            : labBusy ? 'A project is already running'
            : money.lt(cost) ? `Short ${fmt(cost - toNumberSafe(money))}`
            : supplies < supplyCost ? `Short ${Math.ceil(supplyCost - supplies).toLocaleString()} supplies`
            : null;

          return (
            <Panel key={def.id} padding={12}>
              <View style={s.row}>
                <Slot3D size={42} material={def.material}
                  icon={<Icon3D name={RESEARCH_GLYPH[def.target] ?? 'research'} size={21} material={def.material} />} />
                <View style={s.shrink}>
                  <View style={s.titleRow}>
                    <Value localize size={14} numberOfLines={1} containerStyle={s.shrink}>{def.name}</Value>
                    <Chip label={`LV ${level}`} material={level > 0 ? 'green' : 'slate'} compact />
                    {isRunning && <Chip label="IN LAB" material="purple" compact />}
                  </View>
                  <Caption localize size={11} numberOfLines={2}>{def.description}</Caption>
                </View>
              </View>

              {/* WHAT IT DOES, in plain words.
                  The card used to print a name, some flavour and "+3% → +5%",
                  leaving the player to work out five percent of WHAT, applied
                  WHEN. This is the sentence that makes the percentage mean
                  something — and it is keyed on `target`, so three attack
                  nodes in three branches all explain themselves identically. */}
              <View style={[s.row, s.mt6]}>
                <Icon3D name={RESEARCH_GLYPH[def.target] ?? 'research'} size={14} material={def.material} flat />
                <Caption localize size={10} ink="soft" containerStyle={s.shrink} numberOfLines={3}>
                  {RESEARCH_EFFECT_BLURB[def.target] ?? 'Improves your army.'}
                </Caption>
              </View>

              {/* The upgrade, as a before → after the eye can compare. */}
              <Well contentStyle={s.wellPad} style={s.mt8}>
                <View style={s.rowBetween}>
                  <Caption localize size={11}>Effect</Caption>
                  <View style={s.upgradeVal}>
                    <ValueSm size={13} ink={level > 0 ? 'primary' : 'muted'}>
                      {fmtEffect(def, researchEffect(def, level))}
                    </ValueSm>
                    <Caption size={11} ink="soft">→</Caption>
                    <ValueSm size={13} ink="good">{fmtEffect(def, researchEffect(def, level + 1))}</ValueSm>
                  </View>
                </View>
                {def.curve === 'asymptotic' && delta < (def.display === 'percent' ? 0.001 : 0.5) && (
                  <Caption localize size={10} ink="warn" style={s.mt4} numberOfLines={2}>
                    Diminishing — this node is near its ceiling. Spend elsewhere first.
                  </Caption>
                )}
                <View style={[s.rowBetween, s.mt6]}>
                  <Caption localize size={11}>Cost</Caption>
                  <Caption size={11}>
                    <Caption size={11} ink={money.lt(cost) ? 'bad' : 'money'}>{fmt(cost)}</Caption>
                    {' + '}
                    <Caption localize size={11} ink={supplies < supplyCost ? 'bad' : 'soft'}><GameLocalizedMessage message={"{{v1}} kit"} values={{v1: (supplyCost.toLocaleString())}} /></Caption>
                  </Caption>
                </View>
                <View style={[s.rowBetween, s.mt4]}>
                  <Caption localize size={11}>Time in the lab</Caption>
                  <ValueSm size={12} ink="warn">{fmtDuration(durSec * 1000)}</ValueSm>
                </View>
              </Well>

              <Btn3D
                label={isRunning ? 'Researching…' : `Research Lv ${level + 1}`}
                material={actionMaterial(canStart, 'purple')}
                muted={!canStart}
                disabled={!canStart}
                glow={canStart}
                fullWidth
                style={s.mt8}
                accessibilityLabel={`Research ${def.name} to level ${level + 1}`}
                onPress={() => {
                  if (startResearch(def.id)) {
                    toast.show({
                      variant: 'success',
                      title: `${def.name} Lv ${level + 1} started`,
                      subtitle: `Ready in ${fmtDuration(durSec * 1000)}`,
                    });
                  }
                }}
              />
              {!!blocker && (
                <Caption localize size={11} ink="warn" align="center" style={s.mt4}>{blocker}</Caption>
              )}
            </Panel>
          );
        })}

        <DoctrineSummary levels={levels} />
        <View style={s.bottomPad} />
      </ScrollView>
    </View>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// SECTION 5 — HEROES
//
// Heroes never fight as their own unit in resolveBattle — combat.ts stays pure
// and untouched. Up to MAX_ACTIVE_HEROES equipped heroes convert their own
// Attack/Defense/Health stats into army-wide percentage bonuses (heroes.ts),
// consumed by armySlice.ownSideMods() alongside military research.
// ═════════════════════════════════════════════════════════════════════════════
// STAR_LABEL was removed with the "Star 0 cap" line — see StarRow's note on
// why everything user-facing counts stars from ONE.

/**
 * The star row.
 *
 * ⚠️ Star 0 is a real, earned rank — a freshly recruited hero HAS one star,
 * not zero. Rendering `MAX_STAR + 1` pips filled up to `star` is correct, but
 * pairing it with the label "Star 0" made the card contradict itself: four
 * gold pips above the words "Star 0 cap". Everything user-facing now counts
 * from ONE (`starDisplay`), while the stored value keeps counting from zero.
 */
