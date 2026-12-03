import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { View, ScrollView } from 'react-native';
import { useScreenNow } from '../../context/ClockContext';
import { useGameStore } from '../../store/gameStore';
import { CommsModal } from '../CommsModal';
import { WorldModal } from '../world/WorldModal';
import { WorldBrief } from '../world/WorldBrief';
import { WorldMilitaryBrief, type WorldDestination } from '../world/WorldMilitaryBrief';
import type { WarRoomSection } from '../world/WorldWarRoom';
import { ProfileModal } from '../ProfileModal';
import { useToast } from '../ui';
import { resolveMaterial } from '../../theme/skin';
import { Tabs3D, Panel, Well, Btn3D, IconBtn3D, Bar3D, Slot3D, Surface3D, Modal3D, Divider3D, Icon3D, T3D, Value, ValueSm, Caption, Label, glyphOn, type MaterialName, type InkRole, type GlyphName } from '../ui3d';
import { Icons, type IconName } from '../../theme/icons';
import { fmt } from '../../theme/tokens';
import { TROOP_BY_ID, COMBAT_CLASSES, COUNTER_MATRIX, counterHint, type TroopClassId } from '../../data/troops';
import { emptyComposition, compositionTotal, compositionPower, resolveBattle, NO_MODS, rngForBattle, type ArmyComposition, type SideMods } from '../../data/combat';
import { unlockLevelFor } from '../../data/facilities';
import { researchTargetTotal } from '../../data/militaryResearch';
import { WARLORD_CATALOG, WARLORD_BY_ID, ARMY_CAMPAIGNS, campaignLock, warlordLootPool, deriveGhostArmy, type GhostSource } from '../../data/warlords';
import { ATTACK_STANCES, attackStanceMods, type AttackStance } from '../../data/armyDoctrine';
import { threatFromRatio, bestCounter, haulFraction, haulShortfall, suggestForce, THREAT_LABEL, THREAT_BLURB, type ThreatLevel, espionageForecast, spiesForTier, INTEL_TIER_FOR_VERDICT, SPY_VERDICT_LABEL, INTEL_TIER_UNLOCK, type SpyVerdict } from '../../data/warRoom';
import { marchSupplyCost, SPY_INFLUENCE_PER_UNIT, type BattleReport, type IntelDossier } from '../../store/slices/armySlice';
import { HERO_BY_ID } from '../../data/heroes';
import { isShieldedUntil } from '../../data/shield';
import { fetchLeaderboard, type LeaderboardRow } from '../../hooks/useCloudSync';
import { toNumberSafe } from '../../lib/num';
import { t } from '../../i18n';
import { LocalizedMessage as GameLocalizedMessage } from '../../i18n/LocalizedText';
import { LocalizedMessage as GameLocalizedMessage2 } from '../../i18n/LocalizedText';
import { Cell, Chip, CompositionRow, CooldownButton, Countdown, FORCE_PRESETS, SectionTitle, Stepper, THREAT_GLYPH, THREAT_INK, THREAT_MATERIAL, TIER_MATERIAL, TIER_OF, TroopIcon3D, WARLORD_TIER_GLYPH, actionMaterial, fmtDuration, fmtN, pctMod, stepFor } from './armyShared';
import { StatStrip } from '../ui/StatStrip';
import { HeroStatPip } from './HeroesSection';
import { s } from './armyStyles';

export interface TargetVM {
  id: string;
  kind: 'npc' | 'ghost';
  name: string;
  subtitle: string;
  icon: IconName;
  material: MaterialName;
  power: number;
  lootPool: number;
  army: ArmyComposition;
  defSpies: number;
  /** One-way march seconds; the round trip is twice this. */
  marchSec: number;
  ghost?: GhostSource;
}

/**
 * WarSection owns the leaderboard fetch and the derived target list, so
 * switching between Targets/Espionage/Reports never re-fetches or flickers —
 * both tabs read the exact same list, which is also what lets Espionage
 * finally offer ghost players as spy targets (previously only NPC warlords
 * were reachable there, even though the store always supported ghost
 * missions — the UI just never listed any).
 */
/**
 * `open` is a one-shot request from the hub, carried as `{ tab, seq }`.
 *
 * ⚠️ Not a `key` remount and not a plain prop. Remounting would re-run the
 * leaderboard fetch this component exists to hoist (see the note above), and a
 * plain prop cannot fire twice for the same value — "3 unread battle reports"
 * has to land on Reports every time it is tapped, including when the player is
 * already standing in the War Room on Targets. The counter is what makes a
 * repeat request distinguishable from no request.
 */
export type WarTab = 'multiplayer' | 'campaigns' | 'targets' | 'spy' | 'reports';
export function WarSection({ open }: { open?: { tab: WarTab; seq: number } }) {
  const [tab, setTab] = useState<WarTab>(open?.tab ?? 'multiplayer');
  const [commsOpen, setCommsOpen] = useState(false);
  const [worldOpen, setWorldOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [contactCode, setContactCode] = useState('');
  const [scoutTarget, setScoutTarget] = useState('');
  const [worldQuery, setWorldQuery] = useState('');
  const [worldTab, setWorldTab] = useState<'map' | 'forces' | 'reports'>('map');
  const [warSection, setWarSection] = useState<WarRoomSection>('command');
  const openMilitaryProfile = useCallback(() => setProfileOpen(true), []);
  const openMilitary = useCallback((destination: WorldDestination) => {
    setWorldQuery('');
    setWorldTab(destination === 'map' || destination === 'reports' ? destination : 'forces');
    if (destination !== 'map' && destination !== 'reports') setWarSection(destination);
    setWorldOpen(true);
  }, []);
  const openSeq = open?.seq ?? 0;
  const openTab = open?.tab;
  useEffect(() => {
    if (openSeq > 0 && openTab) setTab(openTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSeq]);
  const reports     = useGameStore(st => st.battleReports);
  const spyMissions = useGameStore(st => st.spyMissions);
  const totalEarned = useGameStore(st => st.totalEarned);
  const now = useScreenNow(5_000);

  const [ghosts, setGhosts] = useState<LeaderboardRow[]>([]);
  const [ghostsLoading, setGhostsLoading] = useState(true);
  const [localTargetsRequested, setLocalTargetsRequested] = useState(tab === 'targets' || tab === 'spy');
  useEffect(() => { if (tab === 'targets' || tab === 'spy') setLocalTargetsRequested(true); }, [tab]);

  useEffect(() => {
    if (!localTargetsRequested) return;
    let alive = true;
    fetchLeaderboard().then(({ rows, error }) => {
      if (!alive) return;
      // Shielded accounts never appear as a raidable ghost — this is the
      // enforcement side of the new-player shield for OTHER players' War
      // Rooms; each account still keeps its own countdown in its own
      // ArmyHero (see ShieldBadge below).
      const raidable = rows.filter(row => !isShieldedUntil(row.army_shield_until, Date.now()));
      if (!error) setGhosts(raidable.slice(0, 20));
      setGhostsLoading(false);
    });
    return () => { alive = false; };
  }, [localTargetsRequested]);

  const targets: TargetVM[] = useMemo(() => {
    const npc: TargetVM[] = WARLORD_CATALOG.map(w => ({
      id: w.id, kind: 'npc', name: w.name, subtitle: w.title, icon: w.icon,
      material: TIER_MATERIAL[w.tier], power: compositionPower(w.army),
      lootPool: warlordLootPool(w, toNumberSafe(totalEarned)), army: w.army,
      defSpies: w.spies, marchSec: w.marchSec,
    }));
    const ghost: TargetVM[] = ghosts.map(row => {
      const g = deriveGhostArmy(row);
      return {
        id: g.id, kind: 'ghost', name: row.username, subtitle: 'Local rival simulation', icon: 'user',
        material: 'teal', power: g.power, lootPool: g.lootPool, army: g.army,
        defSpies: g.spies, marchSec: g.marchSec,
        ghost: { username: row.username, net_worth: row.net_worth, prestige_count: row.prestige_count },
      };
    });
    return [...npc, ...ghost];
  }, [ghosts, totalEarned]);

  const unread = reports.filter(r => !r.read).length;
  const spyBadge = spyMissions.filter(m => m.returnsAt <= now).length;

  return (
    <View style={s.flex1}>
      <View style={s.tabsWrap}>
        <Tabs3D
          tabs={[
            { key: 'multiplayer', label: 'Multiplayer', glyph: 'shield' as const },
            { key: 'campaigns', label: 'Campaign', glyph: 'medal' as const },
            { key: 'targets', label: 'Skirmishes', glyph: 'target' as const },
            { key: 'spy',     label: 'Local intel', glyph: 'spy' as const, badge: spyBadge },
            { key: 'reports', label: 'Reports', glyph: 'ledger' as const, badge: unread },
          ]}
          active={tab}
          onChange={k => setTab(k as typeof tab)}
          material="red"
          scrollable
        />
      </View>
      {tab !== 'multiplayer' && <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
        <WorldBrief compact onOpen={() => openMilitary('command')} />
        <Caption localize size={10} style={{ marginVertical: 8 }}>Targets below are local simulations. Shared-world missions use your verified roster.</Caption>
      </View>}
      {tab === 'multiplayer' && <WorldMilitaryBrief onOpen={openMilitary} onProfile={openMilitaryProfile} />}
      {tab === 'campaigns' && <TargetsTab targets={targets.filter(target => !!WARLORD_BY_ID[target.id]?.campaign)} ghostsLoading={false} campaign onScout={id => { setScoutTarget(id); setTab('spy'); }} />}
      {tab === 'targets' && <TargetsTab targets={targets.filter(target => !WARLORD_BY_ID[target.id]?.campaign)} ghostsLoading={ghostsLoading} />}
      {tab === 'spy'     && <EspionageTab targets={targets} ghostsLoading={ghostsLoading} scoutTarget={scoutTarget} />}
      {tab === 'reports' && <ReportsTab />}
      <View style={{ paddingHorizontal: 12, paddingVertical: 8 }}><Btn3D label="Comms" sublabel="Players / Friends / Messages"
        material="teal" size="sm" fullWidth onPress={() => { setContactCode(''); setCommsOpen(true); }} /></View>
      {worldOpen && <WorldModal initialPlayerCode={worldQuery} initialTab={worldTab} initialWarSection={warSection} onClose={() => setWorldOpen(false)}
        onContact={code => { setContactCode(code); setCommsOpen(true); }} onOpenProfile={() => setProfileOpen(true)} />}
      {profileOpen && <ProfileModal visible onClose={() => setProfileOpen(false)}
        onOpenWorld={() => { setProfileOpen(false); openMilitary('command'); }} />}
      {commsOpen && <CommsModal visible initialQuery={contactCode} initialContactCode={contactCode} onClose={() => setCommsOpen(false)}
        onOpenWorld={code => { setCommsOpen(false); setWorldQuery(code); setWorldTab('map'); setWorldOpen(true); }} />}
    </View>
  );
}

/**
 * The threat verdict, as a real material.
 *
 * ⚠️ This replaced a `<View>` whose background and border were chosen by a
 * SIX-BRANCH ternary chain — written out twice, once for each theme — mapping
 * a `MaterialName` back to a hardcoded pastel. Twelve literals restating what
 * `resolveMaterial()` already publishes, and the chain covered only five of
 * `THREAT_MATERIAL`'s six values: `slate` (unknown) fell through to a neutral
 * default, so the ramp happened to look right while being one retune away from
 * silently mis-colouring a verdict.
 *
 * It is drawn at full saturation deliberately. The verdict is the answer to the
 * only question this card exists to ask, so it should be the most saturated
 * thing on it — the pods below are recessed and neutral for the same reason.
 */
export function VerdictPill({ threat }: { threat: ThreatLevel }) {
  const mat = THREAT_MATERIAL[threat];
  return (
    <Surface3D material={mat} radius={8} depth={2} stroke={1.5} grow={false}
      contentStyle={s.verdictPill}>
      {/* `Icon3D` does not flip itself off SurfaceContext the way `T3D` does. */}
      <Icon3D name={THREAT_GLYPH[threat]} size={11} material={glyphOn(mat)} flat />
      <T3D variant="label" size={9} stroke={0} numberOfLines={1}>
        {THREAT_LABEL[threat].toUpperCase()}
      </T3D>
    </Surface3D>
  );
}

/** One recessed figure on a target card. See the pod comment in `renderTarget`. */
export function StatPod({ glyph, glyphMaterial, label, value, ink }: {
  glyph: GlyphName; glyphMaterial: MaterialName; label: string; value: string; ink: InkRole;
}) {
  return (
    <Well style={s.flex1} contentStyle={s.targetStatPod}>
      <View style={s.targetStatEyebrow}>
        <Icon3D name={glyph} size={11} material={glyphMaterial} flat />
        {/* `primary` — see HeroStatPip: `soft` at 8px is 3.08:1 on a light well. */}
        <Label localize size={8} ink="primary" numberOfLines={1}>{label}</Label>
      </View>
      <ValueSm size={14} ink={ink} numberOfLines={1} adjustsFontSizeToFit>{value}</ValueSm>
    </Well>
  );
}

export function TargetsTab({ targets, ghostsLoading, campaign = false, onScout }: {
  targets: TargetVM[]; ghostsLoading: boolean; campaign?: boolean; onScout?: (id: string) => void;
}) {
  const toast = useToast();
  const troops       = useGameStore(st => st.troops);
  const supplies     = useGameStore(st => st.supplies);
  const activeMarch  = useGameStore(st => st.activeMarch);
  const additionalMarches = useGameStore(st => st.additionalMarches);
  const cooldowns    = useGameStore(st => st.targetCooldowns);
  const dossiers     = useGameStore(st => st.intelDossiers);
  const launchAttack = useGameStore(st => st.launchAttack);
  const ownSideMods  = useGameStore(st => st.ownSideMods);
  const barracksLevel = useGameStore(st => st.barracksLevel);
  const campaignWins = useGameStore(st => st.armyCampaignWins);
  const researchLevels = useGameStore(st => st.militaryResearchLevels);
  const activeHeroes = useGameStore(st => st.activeHeroIds);
  const ownedHeroes = useGameStore(st => st.ownedHeroes);
  const heroXp = useGameStore(st => st.heroXp);
  const facilities = useGameStore(st => st.facilities);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- The structural signature contains every scene flag; counters must not rebuild the scene.
  const combatMods = useMemo(() => ownSideMods(false), [ownSideMods, researchLevels,
    activeHeroes, ownedHeroes, heroXp, facilities]);
  const now = useScreenNow(5_000);

  const [picked, setPicked] = useState<TargetVM | null>(null);

  const marches = activeMarch ? [activeMarch, ...additionalMarches] : additionalMarches;

  const npcTargets = targets.filter(t => t.kind === 'npc');
  const ghostTargets = targets.filter(t => t.kind === 'ghost');

  // Your whole standing army, as the yardstick every card is measured against.
  const myPower = compositionPower(troops as ArmyComposition);

  const renderTarget = (t: TargetVM) => {
    const cd = (cooldowns[t.id] ?? 0) - now;
    const inFlight = marches.some(m => m.targetId === t.id);
    const intel = dossiers[t.id];
    const hasIntel = !!intel && intel.expiresAt > now && intel.tier >= 2;
    const threat = threatFromRatio(myPower, t.power, hasIntel);
    const counter = hasIntel ? bestCounter(t.army) : null;
    const isNpc = t.kind === 'npc';
    const wDef = isNpc ? WARLORD_BY_ID[t.id] : null;
    const locked = wDef ? campaignLock(wDef, barracksLevel, campaignWins) : null;
    const needsIntel = !!wDef?.campaign?.intelRequired && !(intel?.expiresAt > now);
    const tierNum = TIER_OF[t.id] ?? 1;
    const tierMat = TIER_MATERIAL[tierNum] ?? 'slate';
    const headerTone: MaterialName = isNpc
      ? (threat === 'unknown' ? tierMat : THREAT_MATERIAL[threat])
      : 'teal';

    return (
      <Panel
        key={t.id}
        padding={14}
        headerTone={headerTone}
        title={t.name}
        titleIcon={
          <Icon3D
            name={isNpc ? (WARLORD_TIER_GLYPH[tierNum] ?? 'crosshair') : 'user'}
            size={18}
            material="paper"
            flat
          />
        }
        titleRight={
          isNpc ? (
            <Chip label={wDef?.campaign ? (campaignWins[t.id] > 0 ? 'CLEARED' : `CH ${wDef.campaign.chapter}`) : `TIER ${tierNum}`} material={campaignWins[t.id] > 0 ? 'green' : tierMat} compact />
          ) : (
            <Chip label="PLAYER" material="teal" compact />
          )
        }
      >
        {/* Top Dossier Header */}
        <View style={s.targetDossierRow}>
          <Slot3D
            size={48}
            material={threat === 'unknown' ? tierMat : THREAT_MATERIAL[threat]}
            icon={
              <Icon3D
                name={isNpc ? ((wDef?.icon as any) ?? THREAT_GLYPH[threat]) : 'user'}
                size={24}
                material={threat === 'unknown' ? tierMat : THREAT_MATERIAL[threat]}
              />
            }
          />
          <View style={s.shrink}>
            {/* Verdict FIRST. The flavour tag used to lead and the answer to
                "can I win this" trailed it. */}
            <View style={s.targetTagRow}>
              <VerdictPill threat={threat} />
              <Chip
                label={isNpc ? t.subtitle.toUpperCase() : 'RIVAL EMPIRE'}
                material={isNpc ? 'slate' : 'teal'}
                compact
              />
            </View>
            <Caption size={11} numberOfLines={2} style={s.mt4}>
              {isNpc && wDef?.backstory ? wDef.backstory : THREAT_BLURB[threat]}
            </Caption>
          </View>
        </View>

        {/*
          ⚠️ These three pods carried SIX hand-written palettes — three light
          ones in the stylesheet and three dark ones inline behind `isDark` —
          i.e. eighteen literal colours re-deriving what a `Material` already
          publishes. A `Well` is the kit's recessed pod and follows the theme by
          itself; meaning is carried by the glyph and by semantic ink, which is
          the rule the kit states ("say what text MEANS, never what colour it
          is"). The verdict pill above is then the only saturated thing on the
          card, which is correct — it is the answer.

          Two of the three marks were BITMAPS. `Icons.money` and `Icons.swords`
          are `createImageGameIcon` overrides, so `size={11}` drew a 26px
          picture in an unclipped 11px box and the `color` prop was discarded
          outright — which meant the swords' `hasIntel ? gold : grey`, the only
          thing distinguishing a real enemy-force reading from a guess, never
          rendered at all.
        */}
        <View style={s.targetStatGrid}>
          <StatPod
            glyph="money" glyphMaterial="gold" label="EST. LOOT"
            value={fmt(t.lootPool)} ink="money"
          />
          <StatPod
            glyph="crosshair" glyphMaterial={hasIntel ? 'red' : 'slate'} label="THEIR FORCE"
            value={hasIntel ? fmtN(t.power) : '???'} ink={hasIntel ? 'warn' : 'muted'}
          />
          {/* The ratio, not your power. `threatFromRatio` branches on exactly
              this number, so printing it makes the verdict above checkable and
              shows how far off the next band you are — the bands are 0.6 /
              1.15 / 1.6 / 2.5, and `even` starts at 1.15 rather than parity
              because the defender holds DEFENDER_HOME_DEFENSE. */}
          <StatPod
            glyph="target" glyphMaterial={hasIntel ? THREAT_MATERIAL[threat] : 'slate'} label="VS YOU"
            value={!hasIntel ? '???' : t.power <= 0 ? '∞' : `${(myPower / t.power).toFixed(2)}×`}
            ink={hasIntel ? THREAT_INK[threat] : 'muted'}
          />
        </View>

        {/* Intel / Composition Counter */}
        {hasIntel ? (
          <Well contentStyle={s.wellPad} style={s.mt8}>
            <View style={s.rowBetween}>
              <Label localize size={9}>DEFENDING GARRISON</Label>
              <Chip label="INTEL ACTIVE" material="teal" compact />
            </View>
            <CompositionRow army={t.army} />
            {/* ⚠️ Deliberately NOT its own saturated surface. This replaced a
                mint `#ECFDF5` box (plus a hand-written dark twin), and the
                obvious swap — a `green` Surface3D — measured 1.5:1 on its own
                caption: `green`'s face is a light one, so the `soft` ink a
                Caption takes on a dark-tone material lands mid-grey on top of
                it. Two lines of advice do not need a background to be found
                inside a well that holds nothing else; the glyph and the inked
                class name carry it, which is what the recon callout below and
                the rest of this screen already do. */}
            {counter && (
              <View style={[s.counterRow, s.mt6]}>
                <TroopIcon3D id={counter} size={18} />
                <Caption size={11} containerStyle={s.shrink} numberOfLines={2}>
                  Bring <Caption localize size={11} ink="good">{TROOP_BY_ID[counter].name}</Caption>{' '}
                  — they counter this garrison.
                </Caption>
              </View>
            )}
          </Well>
        ) : (
          <Well contentStyle={s.reconCallout} style={s.mt8}>
            <Icon3D name="spy" size={20} material="purple" flat />
            <Caption size={11} containerStyle={s.shrink} numberOfLines={2}>
              Unscouted. Send Operatives from the <Caption localize size={11} ink="good">Espionage</Caption>{' '}
              tab to reveal their garrison and unlock the win estimate.
            </Caption>
          </Well>
        )}

        {wDef?.campaign && <View style={s.mt8}>
          <Label localize size={9}>MISSION OBJECTIVE</Label>
          <Caption localize size={11} style={s.mt4}>{wDef.campaign.objective}</Caption>
          {wDef.enemyMods && <Caption localize size={10} ink="warn" style={s.mt4}>Fortified: +20% defense / +10% health</Caption>}
        </View>}
        {locked ? <Btn3D label={locked} material="dim" fullWidth disabled style={s.mt10} />
        : needsIntel ? <Btn3D label="Scout before deploying" material="purple" fullWidth style={s.mt10} onPress={() => onScout?.(t.id)} />
        : inFlight || marches.length >= 3 ? (
          <Btn3D
            label={inFlight ? 'Operation in progress' : 'All operation slots in use'}
            material="dim"
            size="md"
            fullWidth
            disabled
            style={s.mt10}
          />
        ) : cd > 0 ? (
          <CooldownButton readyAt={cooldowns[t.id]} />
        ) : (
          <Btn3D
            label="Plan attack"
            material="red"
            size="md"
            fullWidth
            style={s.mt10}
            accessibilityLabel={`Plan attack on ${t.name}`}
            onPress={() => setPicked(t)}
          />
        )}
      </Panel>
    );
  };

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      {campaign && <View style={{ gap: 8, paddingVertical: 8 }}>
        <Value localize size={20}>District Liberation</Value>
        <Caption localize size={11}><GameLocalizedMessage2 message={"{{v1}} / {{v2}} chapters secured"} values={{v1: (ARMY_CAMPAIGNS.filter(mission => campaignWins[mission.id] > 0).length), v2: (ARMY_CAMPAIGNS.length)}} /></Caption>
        <Bar3D value={ARMY_CAMPAIGNS.filter(mission => campaignWins[mission.id] > 0).length / ARMY_CAMPAIGNS.length} material="teal" height={12} />
      </View>}
      {marches.length > 0 && (
        <Panel padding={14} title={`Operations in the field · ${marches.length}/3`} headerTone="orange">
          {marches.map((march, index) => (
            <View key={`${march.targetId}:${march.returnsAt}`} style={index > 0 ? s.mt10 : undefined}>
              <View style={s.row}>
                <Slot3D size={44} material="orange" icon={<Icon3D name="army" size={21} material="orange" />} />
                <View style={s.shrink}>
                  <Value size={15}>{march.targetName}</Value>
                  <Countdown target={march.returnsAt} prefix="Returns in " ink="warn" />
                </View>
              </View>
              <CompositionRow army={march.army} />
            </View>
          ))}
          <Caption localize size={11} style={s.mt8}>
            Troops in the field are reserved. Raids strike only the garrison left at home.
          </Caption>
        </Panel>
      )}
      {/*
        The tab opens on YOUR side of every fight.

        ⚠️ "Your power" used to be the third stat pod on EVERY target card —
        the same number reprinted 28 times down a scrolling list, because a
        standing army does not vary by who you point it at. It belongs here,
        once, as the yardstick the cards below are measured against; the pod it
        vacated now carries the RATIO, which is the per-target figure
        `threatFromRatio` actually branches on. Troops and supplies join it
        because those are the other two things that can stop a march, and both
        used to be discoverable only from inside the planner modal.

        This also replaced a hand-rolled cream card (`#FFFDF9` on `#CBD5E1`,
        with its own `isDark &&` colour branch and a 6px dot named "pulse" that
        never pulsed) whose entire content was the fair-play notice — a
        boilerplate disclaimer rendered as the largest, brightest element on the
        screen, sitting above the targets it was a footnote to.
      */}
      <Panel padding={12} title="Your standing army" headerTone="blue"
        titleIcon={<Icon3D name="army" size={18} material="paper" flat />}>
        <StatStrip>
          <Cell value={fmtN(myPower)} label="Power" ink={myPower > 0 ? 'good' : 'bad'} />
          <Cell value={fmtN(compositionTotal(troops as ArmyComposition))} label="Troops" />
          <Cell value={fmtN(Math.floor(supplies))} label="Food" ink="warn" />
        </StatStrip>
        {myPower === 0 && (
          <Caption localize size={11} ink="warn" style={s.mt8} numberOfLines={2}>
            Nothing to send. Recruit a force in the Barracks before picking a target.
          </Caption>
        )}
        {/* The ghost-PvP guarantee. `deriveGhostArmy` builds a rival's force
            from their public leaderboard row and their save is never read or
            written — that promise has to keep being made on screen. */}
        <Caption size={11} style={s.mt8}>
          Rival raids are simulated from public standings — their save is never read or
          written. Your <Caption localize size={11} ink="good">Legal Vault</Caption> is never
          lootable, and shielded accounts never appear here.
        </Caption>
      </Panel>

      <SectionTitle title={campaign ? 'Campaign chapters' : 'Warlords'} action={`${Math.max(0, 3 - marches.length)} operation slots free`} />
      {npcTargets.map(renderTarget)}

      {!campaign && <><SectionTitle title="Rival Empires" action={ghostsLoading ? 'loading…' : `${ghostTargets.length} on the board`} />
      {ghostsLoading ? (
        <Panel padding={16}>
          <Caption localize size={11} align="center">Pulling the global leaderboard…</Caption>
        </Panel>
      ) : ghostTargets.length === 0 ? (
        <Panel padding={16}>
          <Caption localize size={11} align="center">No rival empires on the leaderboard yet.</Caption>
        </Panel>
      ) : ghostTargets.map(renderTarget)}</>}
      <View style={s.bottomPad} />

      {picked && (
        <AttackPlanner
          target={picked}
          troops={troops}
          supplies={supplies}
          hasIntel={!!dossiers[picked.id] && dossiers[picked.id].expiresAt > Date.now() && dossiers[picked.id].tier >= 2}
          mods={combatMods}
          onClose={() => setPicked(null)}
          onLaunch={(force, stance) => {
            if (launchAttack(picked.id, picked.kind, force, picked.ghost, stance)) {
              toast.show({ variant: 'success', title: 'Army on the march', subtitle: picked.name });
              setPicked(null);
            } else {
              toast.show({ variant: 'error', title: 'Cannot launch', subtitle: 'Check intel, cooldown, slots and available troops' });
            }
          }}
        />
      )}
    </ScrollView>
  );
}

export function AttackPlanner({
  target, troops, supplies, hasIntel, mods, onClose, onLaunch,
}: {
  target: TargetVM;
  troops: Record<TroopClassId, number>;
  supplies: number;
  hasIntel: boolean;
  mods: SideMods;
  onClose: () => void;
  onLaunch: (army: ArmyComposition, stance: AttackStance) => void;
}) {
  const suggest = () => suggestForce(troops, hasIntel ? target.army : emptyComposition(), marchSupplyCost, Math.max(1, Math.floor(supplies)));
  const [force, setForce] = useState<ArmyComposition>(suggest);
  const [stance, setStance] = useState<AttackStance>('balanced');
  const [confirmedPlan, setConfirmedPlan] = useState<string | null>(null);
  const planKey = `${target.id}:${stance}:${COMBAT_CLASSES.map(id => force[id]).join(',')}`;
  const shieldConfirmed = confirmedPlan === planKey;
  const shielded = useGameStore(st => st.isShielded)();
  const researchLevels = useGameStore(st => st.militaryResearchLevels);
  const garrisonLeft = COMBAT_CLASSES.reduce((sum, id) => sum + Math.max(0, (troops[id] ?? 0) - force[id]), 0);
  const combatMods = useMemo(() => attackStanceMods(mods, stance), [mods, stance]);
  const enemyMods = WARLORD_BY_ID[target.id]?.enemyMods ?? NO_MODS;
  const armyPresets = useGameStore(st => st.armyPresets) ?? {};
  const saveArmyPreset = useGameStore(st => st.saveArmyPreset);
  const deleteArmyPreset = useGameStore(st => st.deleteArmyPreset);
  const toast = useToast();

  const total = compositionTotal(force);
  const supplyCost = marchSupplyCost(force);
  const validForce = COMBAT_CLASSES.every(id => Number.isSafeInteger(force[id])
    && force[id] >= 0 && force[id] <= (troops[id] ?? 0));
  const canLaunch = total > 0 && supplies >= supplyCost && validForce;

  // The force the player has PICKED, not their whole army — the briefing has
  // to describe the march they are about to launch, not the one they could.
  const myPower = compositionPower(force);
  const threat = threatFromRatio(myPower, target.power, hasIntel);
  const capacity = COMBAT_CLASSES.reduce((sum, id) => sum + force[id] * TROOP_BY_ID[id].carryCapacity, 0);
  const shortfall = haulShortfall(capacity, target.lootPool);
  const anyTroops = COMBAT_CLASSES.some(id => (troops[id] ?? 0) > 0);
  const noBonuses = mods.attackMult <= 1 && mods.defenseMult <= 1 && mods.healthMult <= 1;

  /**
   * Bounded Monte Carlo trials, seeded off the exact force + target — so nudging
   * the stepper by one unit and back gives back the SAME win%, rather than a
   * fresh random sample jittering ±5 points around the true probability.
   * Computed inside useMemo, so it only re-runs when the force actually
   * changes rather than on every render.
   */
  const prediction = useMemo(() => {
    if (!hasIntel || total === 0) return null;
    const seedKey = `predict:${target.id}:${COMBAT_CLASSES.map(id => force[id]).join(',')}`;
    const rng = rngForBattle(seedKey);
    let wins = 0;
    let losses = 0;
    let haul = 0;
    const TRIALS = 48;
    for (let i = 0; i < TRIALS; i++) {
      const result = resolveBattle(force, combatMods, target.army, enemyMods, rng);
      losses += compositionTotal(result.attackerLosses);
      if (result.outcome === 'attacker_win') {
        wins++;
        haul += Math.floor(Math.min(result.lootCapacity, target.lootPool * result.marginOfVictory));
      }
    }
    return {
      winPct: Math.round((wins / TRIALS) * 100),
      expectedLosses: Math.round(losses / TRIALS),
      expectedHaul: Math.round(haul / TRIALS),
    };
  }, [force, hasIntel, combatMods, enemyMods, target.army, target.id, target.lootPool, total]);

  // The "which class should I bring" answer now lives in data/warRoom.ts as
  // `bestCounter`, so the TARGET CARD can show it too — advice that only
  // existed one modal deep gave the list a number and no reason to act on it.

  return (
    <Modal3D
      visible
      onClose={onClose}
      // Just the name. "Attack The Scrapyard Kings" is 26 characters and the
      // header has room for about 20 at 360dp — measured, it ellipsised. The
      // red band and the crossed-swords glyph already say "attack".
      title={target.name}
      titleIcon={<Icon3D name="army" size={20} material="paper" flat />}
      headerTone="red"
      scrollable
      maxWidth={420}
      footer={
        <Btn3D
          label={
            total === 0 ? 'Select a force'
            : !validForce ? 'Adjust force to available troops'
            : supplies < supplyCost ? t('Need {{v1}} more supplies', {v1: Math.ceil(supplyCost - supplies).toLocaleString()})
            : shielded && !shieldConfirmed ? 'Confirm: end protection and march'
            : `March — ${total.toLocaleString()} troops`
          }
          material={actionMaterial(canLaunch, 'red')}
          size="lg" fullWidth muted={!canLaunch} disabled={!canLaunch} glow={canLaunch}
          onPress={() => {
            if (shielded && !shieldConfirmed) { setConfirmedPlan(planKey); return; }
            onLaunch(force, stance);
          }}
        />
      }
    >
      <Label localize size={10}>ATTACK STANCE</Label>
      <Tabs3D tabs={Object.entries(ATTACK_STANCES).map(([key, rule]) => ({ key, label: rule.label }))}
        active={stance} onChange={key => { setStance(key as AttackStance); setConfirmedPlan(null); }} material="red" style={s.mt6} />
      <Caption localize size={11} style={s.mt6}>
        {stance === 'assault' ? '+15% attack / -15% defense' : stance === 'cautious' ? '-10% attack / +20% defense / 20% longer journey' : 'Standard attack, defense and journey time'}
      </Caption>
      {shielded && <Caption localize size={11} ink="warn" style={s.mt8}>Launching an attack permanently ends your new-player protection.</Caption>}
      <View style={s.mt10}><Divider3D horizontal /></View>
      {/*
        The briefing, ABOVE the pickers.
        The modal used to open straight onto four steppers with no statement of
        what the player was walking into — the win estimate was below the fold,
        under the fold's own fold. You decide whether to fight, then how.
      */}
      <Panel padding={12} headerTone={THREAT_MATERIAL[threat]}
        title={THREAT_LABEL[threat]}
        titleIcon={<Icon3D name={THREAT_GLYPH[threat]} size={18} material="paper" flat />}>
        <Caption localize size={11}>{THREAT_BLURB[threat]}</Caption>
        <StatStrip style={s.mt8}>
          <Cell value={fmtN(myPower)} label="Your force" ink={myPower > 0 ? 'good' : 'muted'} />
          <Cell value={hasIntel ? fmtN(target.power) : '???'} label="Their force" ink={hasIntel ? 'warn' : 'muted'} />
          <Cell
            value={!hasIntel ? '—' : total === 0 ? '—' : `${prediction?.winPct}%`}
            label="Win chance"
            ink={!hasIntel || total === 0 ? 'muted' : prediction!.winPct >= 60 ? 'good' : prediction!.winPct >= 35 ? 'warn' : 'bad'}
          />
        </StatStrip>
        {prediction && (
          <View style={[s.rowBetween, s.mt8]}>
            <View style={s.shrink}>
              <Label localize size={9}>EXPECTED HAUL</Label>
              <ValueSm size={13} ink="money">{fmt(prediction.expectedHaul)}</ValueSm>
            </View>
            <View style={s.alignEnd}>
              <Label localize size={9}>AVG. LOSSES</Label>
              <ValueSm localize size={13} ink={prediction.expectedLosses > total * .2 ? 'bad' : 'warn'}><GameLocalizedMessage2 message={"{{v1}} troops"} values={{v1: (fmtN(prediction.expectedLosses))}} /></ValueSm>
            </View>
          </View>
        )}
      </Panel>

      {/*
        Your multipliers, ATTRIBUTED.
        `ownSideMods()` folds Military Research and equipped Heroes into one
        set of numbers that silently decide every battle — so a player who had
        spent hours on both had no way to see either of them working, and no
        reason to believe the investment mattered. Naming the two sources also
        makes this modal the place that points at the other two sections.
      */}
      <Well contentStyle={s.wellPad} style={s.mt10}>
        <View style={s.rowBetween}>
          <Label localize size={9}>Your combat bonuses</Label>
          <Caption localize size={10} ink="soft" containerStyle={s.shrink} align="right">Research / Heroes / Industry / Stance</Caption>
        </View>
        <StatStrip style={s.mt6}>
          <Cell value={pctMod(combatMods.attackMult)}  label="Attack"  ink={combatMods.attackMult > 1 ? 'good' : combatMods.attackMult < 1 ? 'bad' : 'muted'} />
          <Cell value={pctMod(combatMods.defenseMult)} label="Defense" ink={combatMods.defenseMult > 1 ? 'good' : combatMods.defenseMult < 1 ? 'bad' : 'muted'} />
          <Cell value={pctMod(combatMods.healthMult)}  label="Health"  ink={combatMods.healthMult  > 1 ? 'good' : 'muted'} />
        </StatStrip>
        {noBonuses && (
          <Caption localize size={10} ink="soft" style={s.mt6} numberOfLines={2}>
            No research or commander bonuses assigned. Stance modifiers still apply.
          </Caption>
        )}
      </Well>

      <SectionTitle title="Choose your force" action={`${total.toLocaleString()} marching`} />
        {Object.keys(armyPresets ?? {}).length > 0 && (
           <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8}}>
             {Object.keys(armyPresets ?? {}).map(presetName => (
               <Btn3D key={presetName} label={presetName} material="gold" size="sm" onPress={() => {
                 const saved = armyPresets[presetName];
                 setForce(Object.fromEntries(COMBAT_CLASSES.map(id =>
                   [id, Math.min(troops[id] ?? 0, Math.max(0, Math.floor(saved?.[id] || 0)))])) as ArmyComposition);
               }} onLongPress={() => {
                 deleteArmyPreset(presetName);
                 toast.show({ variant: 'info', title: 'Preset deleted' });
               }} />
             ))}
           </View>
        )}

      {/*
        One tap instead of four steppers.
        Weighted toward whatever counters their composition, and it always
        leaves a fifth of each class at home — an empty barracks is what turns
        a counter-raid from annoying into catastrophic. See suggestForce().
      */}
      <View style={s.presetRow}>
        <Btn3D
          label="Use affordable formation"
          size="sm" material={anyTroops ? 'blue' : 'dim'}
          muted={!anyTroops} disabled={!anyTroops}
          style={s.flex1}
          onPress={() => { setForce(suggest()); setConfirmedPlan(null); }}
        />
        <Btn3D
            label="Clear" size="sm" material="slate" style={s.flex1}
            onPress={() => setForce(emptyComposition())}
          />
          <Btn3D
            label="Save Preset" size="sm" material="green" style={s.flex1} disabled={total === 0}
            onPress={() => {
               if (Object.keys(armyPresets).length >= 12) {
                 toast.show({ variant: 'error', title: 'Formation library full', subtitle: 'Remove a formation before saving another' });
                 return;
               }
               let num = 1;
               while (armyPresets[`Preset ${num}`]) num++;
               saveArmyPreset(`Preset ${num}`, force);
               toast.show({ variant: 'success', title: 'Preset saved', subtitle: 'Long press preset to delete' });
            }}
          />
      </View>

      {COMBAT_CLASSES.map(id => {
        const def = TROOP_BY_ID[id];
        const have = troops[id] ?? 0;
        const picked = force[id];
        // Counter score against THIS enemy, so the row can say whether the
        // class is a good idea here rather than just how many you own.
        const matchup = !hasIntel ? null
          : COMBAT_CLASSES.reduce((sum, t) => sum + (target.army[t] ?? 0) * COUNTER_MATRIX[id][t], 0)
            / Math.max(1, COMBAT_CLASSES.reduce((n, t) => n + (target.army[t] ?? 0), 0));

        return (
          <Panel key={id} padding={10} style={have === 0 ? s.dim : undefined}>
            <View style={s.row}>
              <Slot3D size={34} material={have > 0 ? def.material : 'dim'}
                icon={<TroopIcon3D id={id} size={17} material={have > 0 ? def.material : 'dim'} />} />
              <View style={s.shrink}>
                <View style={s.titleRow}>
                  <ValueSm localize size={13} numberOfLines={1} containerStyle={s.shrink}>{def.name}</ValueSm>
                  {matchup !== null && matchup > 1.02 && <Chip label="STRONG HERE" material="green" compact />}
                  {matchup !== null && matchup < 0.98 && <Chip label="COUNTERED" material="red" compact />}
                </View>
                <Caption localize size={10}>
                  {have === 0 ? 'None in the barracks' : <GameLocalizedMessage message={"{{v1}} available"} values={{v1: (have.toLocaleString())}} />}
                </Caption>
              </View>
              <Value size={16} ink={picked > 0 ? 'primary' : 'muted'}>{picked.toLocaleString()}</Value>
            </View>

            {have > 0 && (
              // Full-width controls on their OWN line.
              // The shared Stepper sat in the third column of this row, roughly
              // 90px wide — its preset labels clipped to bare slivers and the
              // "+" was pushed off the card entirely. Nothing in a modal this
              // narrow may assume it has room beside a medallion and a label.
              <>
                <View style={[s.presetRow, s.mt8]}>
                  {FORCE_PRESETS.map(pc => (
                    <Btn3D
                      key={pc}
                      label={pc === 1 ? 'ALL' : `${Math.round(pc * 100)}%`}
                      size="sm" style={s.flex1}
                      material={picked === Math.floor(have * pc) && picked > 0 ? 'green' : 'slate'}
                      onPress={() => setForce(f => ({ ...f, [id]: Math.floor(have * pc) }))}
                    />
                  ))}
                </View>
                <View style={[s.stepper, s.mt6]}>
                  <IconBtn3D icon={<Icons.minus size={14} color="#FFFFFF" />} size={30} material="slate"
                    accessibilityLabel={`Fewer ${def.name}`}
                    onPress={() => setForce(f => ({ ...f, [id]: Math.max(0, f[id] - stepFor(have)) }))} />
                  <Bar3D value={have > 0 ? picked / have : 0} material={def.material} height={16}
                    style={s.flex1} label={`${picked.toLocaleString()} / ${have.toLocaleString()}`} />
                  <IconBtn3D icon={<Icons.plus size={14} color="#FFFFFF" />} size={30} material="blue"
                    accessibilityLabel={`More ${def.name}`}
                    onPress={() => setForce(f => ({ ...f, [id]: Math.min(have, f[id] + stepFor(have)) }))} />
                </View>
              </>
            )}
          </Panel>
        );
      })}

      <SectionTitle title="The march" />
      <Well contentStyle={s.wellPad}>
        <View style={s.rowBetween}>
          <Caption localize size={11}>Food needed</Caption>
          <ValueSm size={12} ink={supplies >= supplyCost ? 'primary' : 'bad'}>
            {supplyCost.toLocaleString()} / {Math.floor(supplies).toLocaleString()}
          </ValueSm>
        </View>
        <View style={[s.rowBetween, s.mt4]}>
          <Caption localize size={11}>Round trip</Caption>
          <ValueSm size={12} ink="warn">{fmtDuration(Math.round(target.marchSec * 2 * 1000
            * ATTACK_STANCES[stance].travel * (1 - researchTargetTotal(researchLevels, 'marchSpeed'))))}</ValueSm>
        </View>
        <View style={[s.rowBetween, s.mt4]}>
          <Caption localize size={11}>Combat troops left at home</Caption>
          <ValueSm size={12} ink={garrisonLeft === 0 && total > 0 ? 'bad' : 'good'}>{fmtN(garrisonLeft)}</ValueSm>
        </View>
        {garrisonLeft === 0 && total > 0 && <Caption localize size={11} ink="bad" style={s.mt6}>An empty garrison cannot defend your unprotected cash.</Caption>}
        {/*
          Haul capacity vs the pool. `carryCapacity` is per unit and the loot
          pool is fixed, so it is entirely possible to WIN and leave most of
          the money on the floor — a rule the planner never mentioned, which
          made the payout on a won raid look like a bug.
        */}
        <View style={[s.rowBetween, s.mt4]}>
          <Caption localize size={11}>Can carry home</Caption>
          <ValueSm localize size={12} ink={shortfall > 0 ? 'warn' : 'money'}><GameLocalizedMessage2 message={"{{v1}} of {{v2}}"} values={{v1: (fmt(capacity)), v2: (fmt(target.lootPool))}} /></ValueSm>
        </View>
        <Bar3D value={haulFraction(capacity, target.lootPool)}
          material={shortfall > 0 ? 'orange' : 'gold'} height={12} style={s.mt6}
          label={`${Math.round(haulFraction(capacity, target.lootPool) * 100)}% of the pool`} />
        {shortfall > 0 && total > 0 && (
          <Caption localize size={10} ink="warn" style={s.mt6} numberOfLines={2}><GameLocalizedMessage2 message={"{{v1}} would be left behind — Raiders haul the most per unit."} values={{v1: (fmt(shortfall))}} /></Caption>
        )}
      </Well>

      {!hasIntel && (
        <View style={[s.row, s.mt10]}>
          <Icon3D name="spy" size={18} material="slate" flat />
          <Caption localize size={11} containerStyle={s.shrink} numberOfLines={3}>
            Marching blind. Operatives from the Espionage tab reveal their composition,
            which unlocks the win estimate and the matchup tags above.
          </Caption>
        </View>
      )}

      {/* The counter ring, so the matchup tags above are explainable without
          leaving the modal. Derived from COUNTER_MATRIX via counterHint(),
          never hand-authored, so it cannot drift from a balance change.
          Wardens correctly contribute no row — they have no hard counter, and
          a legend must not imply one that does not exist. */}
      <Well contentStyle={s.wellPad} style={s.mt10}>
        <Label localize size={9}>Counter ring</Label>
        {COMBAT_CLASSES.filter(id => counterHint(id).beats.length > 0).map((id, i) => {
          const atk = TROOP_BY_ID[id];
          const beats = counterHint(id).beats.map(b => TROOP_BY_ID[b].name);
          return (
            <View key={id} style={[s.row, i > 0 && s.mt6]}>
              <Slot3D size={26} material={atk.material} icon={<TroopIcon3D id={id} size={13} material="paper" />} />
              <View style={s.shrink}>
                <ValueSm localize size={12}>{atk.name}</ValueSm>
                <Caption localize size={11}><GameLocalizedMessage2 message={"beats {{v1}}"} values={{v1: (beats.join(' & '))}} /></Caption>
              </View>
            </View>
          );
        })}
      </Well>
    </Modal3D>
  );
}

export function EspionageTab(
{ targets, ghostsLoading, scoutTarget }: { targets: TargetVM[]; ghostsLoading: boolean; scoutTarget?: string }) {
  const toast = useToast();
  const troops           = useGameStore(st => st.troops);
  const influence        = useGameStore(st => st.influence);
  const spyMissions      = useGameStore(st => st.spyMissions);
  const dossiers         = useGameStore(st => st.intelDossiers);
  const launchSpyMission = useGameStore(st => st.launchSpyMission);
  const isTroopUnlocked  = useGameStore(st => st.isTroopUnlocked);
  const researchLevels   = useGameStore(st => st.militaryResearchLevels);
  const barracksLevel = useGameStore(st => st.barracksLevel);
  const campaignWins = useGameStore(st => st.armyCampaignWins);

  const [send, setSend] = useState<Record<string, number>>({});
  const unlocked = isTroopUnlocked('spy');
  const spies = troops.spy ?? 0;

  if (!unlocked) {
    return (
      <ScrollView contentContainerStyle={s.content}>
        <Panel padding={14}>
          <View style={s.row}>
            {/* `Icons.eye` was a `createImageGameIcon` BITMAP: it fits its PNG
                at 2.4× the requested size inside an unclipped box and ignores
                `color` entirely, so a `size={20} color="#FFFFFF"` request drew
                a 48px picture in its own palette, spilling out of the 44px
                slot meant to contain it. */}
            <Slot3D size={44} material="dim" locked
              icon={<Icon3D name="spy" size={20} material={glyphOn('dim')} />} />
            <View style={s.shrink}>
              <Value localize size={15}>Espionage locked</Value>
              <Caption localize size={11}><GameLocalizedMessage2 message={"Operatives are recruited from Barracks Level {{v1}}. Upgrade the barracks to open the clandestine wing."} values={{v1: (unlockLevelFor('spy'))}} /></Caption>
            </View>
          </View>
        </Panel>
        <View style={s.bottomPad} />
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <Panel padding={12} title="Clandestine service">
        <StatStrip>
          <Cell value={spies.toLocaleString()} label="Operatives" />
          <Cell value={fmtN(influence)} label="Influence" ink="money" />
          <Cell value={String(researchLevels.spy_tradecraft ?? 0)} label="Tradecraft" ink="warn" />
        </StatStrip>
        <Caption localize size={11} style={s.mt8}>
          Operatives never fight in a battle and can only be killed by other operatives.
          Keep some home — idle operatives automatically counter enemy spies.
        </Caption>
      </Panel>

      {spyMissions.length > 0 && (
        <>
          <SectionTitle title="Missions in progress" />
          {spyMissions.map(m => (
            <Panel key={m.targetId} padding={12}>
              <View style={s.row}>
                <Slot3D size={38} material="purple"
                  icon={<Icon3D name="spy" size={18} material="purple" />} />
                <View style={s.shrink}>
                  <ValueSm size={13}>{m.targetName}</ValueSm>
                  <Caption localize size={11}><GameLocalizedMessage2 message="Operatives in the field: {{count}}" values={{count: m.spies}} /></Caption>
                </View>
                <Countdown target={m.returnsAt} />
              </View>
            </Panel>
          ))}
        </>
      )}

      <SectionTitle title="Run a mission" action={`${SPY_INFLUENCE_PER_UNIT} influence each`} />

      {/* The rule the whole tab hinged on and never printed. It is stated ONCE
          here rather than repeated on every card — 28 copies of a paragraph is
          the wall of grey the Targets tab's fair-play notice was demoted for. */}
      <Well contentStyle={s.wellPad}>
        <View style={s.row}>
          <Icon3D name="target" size={16} material="blue" flat />
          <Caption localize size={10} containerStyle={s.shrink} numberOfLines={3}><GameLocalizedMessage2 message={"Team size is judged against their counter-intelligence, not your barracks. Tier {{v1}} is what unlocks the win estimate on Targets — a smaller team can succeed and still leave the card unscouted."} values={{v1: (INTEL_TIER_FOR_VERDICT)}} /></Caption>
        </View>
      </Well>

      {(['npc', 'ghost'] as const).map(kind => {
        const group = targets.filter(t => t.kind === kind && (!WARLORD_BY_ID[t.id]
          || !campaignLock(WARLORD_BY_ID[t.id], barracksLevel, campaignWins)))
          .sort((a, b) => Number(b.id === scoutTarget) - Number(a.id === scoutTarget));
        if (kind === 'ghost' && group.length === 0) return null;
        return (
          <View key={kind}>
            {/* Sectioned to match the Targets tab. One flat list of 8 warlords
                followed by up to 20 ghosts read as an undifferentiated stack of
                28 identical panels. */}
            <SectionTitle
              title={kind === 'npc' ? 'Warlords' : 'Rival Empires'}
              action={`${group.length} ${kind === 'npc' ? 'known' : 'on the board'}`}
            />
            {group.map(t => (
              <SpyTargetCard
                key={t.id}
                t={t}
                n={Math.min(send[t.id] ?? 0, spies)}
                onPick={v => setSend(c => ({ ...c, [t.id]: v }))}
                spies={spies}
                influence={influence}
                tradecraft={researchLevels.spy_tradecraft ?? 0}
                busy={spyMissions.length >= 3 || spyMissions.some(m => m.targetId === t.id)}
                intel={dossiers[t.id]}
                onSend={n => {
                  if (launchSpyMission(t.id, n, t.kind, t.ghost)) {
                    toast.show({ variant: 'success', title: 'Operatives deployed', subtitle: `${n} sent to ${t.name}` });
                    setSend(c => ({ ...c, [t.id]: 0 }));
                  } else toast.show({ variant: 'error', title: 'Scouting unavailable', subtitle: 'Check influence, operatives and mission slots' });
                }}
              />
            ))}
          </View>
        );
      })}

      {ghostsLoading && (
        <Caption localize size={11} align="center" style={s.mt4}>Loading rival empires…</Caption>
      )}
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

/** Spy verdict → the same risk ramp the threat verdict uses, for the same reason. */
export const SPY_MATERIAL: Record<SpyVerdict, MaterialName> = {
  none: 'slate', blown: 'red', risky: 'orange',
  even: 'gold', likely: 'teal', certain: 'green',
};
export const SPY_INK: Record<SpyVerdict, InkRole> = {
  none: 'soft', blown: 'bad', risky: 'warn',
  even: 'warn', likely: 'good', certain: 'good',
};

/**
 * One espionage target.
 *
 * ⚠️ This replaced a bare `Stepper` from 0 to N with an "Infiltrate" button
 * under it. That control asked the player to commit operatives AND influence
 * with no odds, no expected losses, and — worst — no hint that the intel tier
 * they would come back with is decided by the RATIO against this target's
 * counter-intelligence rather than by how many operatives they own.
 *
 * The consequence was the ugliest failure state in the War Room: send a small
 * team, get a report saying the run SUCCEEDED, and find the target card still
 * reading "Unscouted" — because `TargetsTab` gates its verdict on tier 2 and a
 * thin team returns tier 1. Nothing on any screen explained that.
 *
 * So the presets are generated from `spiesForTier`, not from a fraction of the
 * barracks: each button is a named OUTCOME ("Full sweep — unlocks the win
 * estimate") priced at the exact team that reaches it against THIS target. The
 * briefing above them re-forecasts live off whatever is currently picked.
 */
export function SpyTargetCard({
  t, n, onPick, spies, influence, tradecraft, busy, intel, onSend,
}: {
  t: TargetVM;
  n: number;
  onPick: (v: number) => void;
  spies: number;
  influence: number;
  tradecraft: number;
  busy: boolean;
  intel?: IntelDossier;
  onSend: (n: number) => void;
}) {
  const live = !!intel && intel.expiresAt > Date.now();
  const cost = n * SPY_INFLUENCE_PER_UNIT;
  const affordable = Math.floor(influence / SPY_INFLUENCE_PER_UNIT);
  const maxN = Math.max(0, Math.min(spies, affordable));
  const canSend = !busy && n > 0 && n <= maxN;

  const forecast = espionageForecast(n, tradecraft, t.defSpies);

  /**
   * The three rungs, priced against THIS target. A rung the player cannot
   * currently field is still SHOWN — with the number it would take — because
   * "you need 40 operatives for a full sweep" is the actionable fact, and
   * hiding the button hides the goal. It is `dim` only when genuinely
   * unreachable, which is what `dim` means.
   */
  const rungs = useMemo(() => {
    const t2 = spiesForTier(2, tradecraft, t.defSpies);
    const t3 = spiesForTier(3, tradecraft, t.defSpies);
    return [
      { key: 'probe', label: 'Probe',      sub: 'Cash only',        need: 1 },
      { key: 'sweep', label: 'Full sweep', sub: 'Unlocks estimate', need: t2 },
      { key: 'deep',  label: 'Deep run',   sub: 'Everything',       need: t3 },
    ].filter((r, i, all) => i === 0 || r.need > all[i - 1].need);
  }, [tradecraft, t.defSpies]);

  return (
    <Panel padding={12}
      title={t.name}
      headerTone={n > 0 ? SPY_MATERIAL[forecast.verdict] : 'purple'}
      titleIcon={
        <Icon3D
          name={t.kind === 'ghost' ? 'user' : (WARLORD_TIER_GLYPH[TIER_OF[t.id] ?? 1] ?? 'store')}
          size={18} material="paper" flat
        />
      }
      titleRight={t.kind === 'ghost' ? <Chip label="PLAYER" material="teal" compact /> : undefined}>

      {/* Their defence is the denominator of every number below it, so it
          leads — it used to be an 11px caption under the name. */}
      <View style={s.row}>
        <Slot3D size={38} material="purple" icon={<Icon3D name="spy" size={19} material="purple" />} />
        <View style={s.shrink}>
          <Label localize size={9}>COUNTER-INTELLIGENCE</Label>
          <ValueSm localize size={13} ink={t.defSpies > 0 ? 'warn' : 'good'}>
            {t.defSpies > 0 ? <GameLocalizedMessage message={"{{v1}} operatives on watch"} values={{v1: (t.defSpies)}} /> : 'Undefended'}
          </ValueSm>
        </View>
        {live && <Chip label={`TIER ${intel!.tier}`} material="green" compact />}
      </View>

      {live && (
        <Well contentStyle={s.wellPad} style={s.mt8}>
          {intel!.tier >= 1 && (
            <View style={s.rowBetween}>
              <Caption localize size={11}>Unprotected cash</Caption>
              <ValueSm size={12} ink="money">{fmt(intel!.cash ?? 0)}</ValueSm>
            </View>
          )}
          {intel!.tier >= 2 && intel!.army && (
            <>
              <Label localize size={9} style={s.mt4}>Composition</Label>
              <CompositionRow army={intel!.army} />
            </>
          )}
          {/* Tier 1 is a SUCCESS that leaves Targets unscouted. Saying so on
              the dossier is the only place the player can connect the two. */}
          {intel!.tier < INTEL_TIER_FOR_VERDICT && (
            <Caption localize size={10} ink="warn" style={s.mt4} numberOfLines={2}><GameLocalizedMessage2 message={"Tier {{v1}} — not enough for a win estimate. Run tier {{v2}} to unlock it."} values={{v1: (intel!.tier), v2: (INTEL_TIER_FOR_VERDICT)}} /></Caption>
          )}
          <Countdown target={intel!.expiresAt} prefix="Intel expires in " />
        </Well>
      )}

      {busy ? (
        <View style={[s.row, s.mt8]}>
          <Icon3D name="clock" size={16} material="slate" flat />
          <Caption localize size={11} containerStyle={s.shrink}>A team is already inside.</Caption>
        </View>
      ) : (
        <>
          <View style={s.presetRow2}>
            {rungs.map(r => {
              const reachable = r.need <= maxN;
              const picked = n === r.need;
              return (
                <Btn3D
                  key={r.key}
                  // `block`, not `size="sm"`: a small button keeps the kit's
                  // fixed control height, which clips a three-line stack.
                  block
                  material={picked ? 'purple' : reachable ? 'slate' : 'dim'}
                  muted={!reachable && !picked}
                  style={s.presetBtn}
                  contentStyle={s.presetBtnContent}
                  onPress={() => onPick(Math.min(r.need, maxN) || r.need)}
                  disabled={!reachable}
                  accessibilityLabel={`${r.label}: send ${r.need} operatives`}>
                  <T3D localize variant="label" size={9} stroke={0} numberOfLines={1} align="center">{r.label}</T3D>
                  <T3D variant="valueSm" size={12} numberOfLines={1} align="center">{r.need}</T3D>
                  <T3D localize variant="label" size={8} stroke={0} numberOfLines={1} align="center">{r.sub}</T3D>
                </Btn3D>
              );
            })}
          </View>

          <View style={s.mt8}>
            <Stepper value={n} max={maxN} step={Math.max(1, Math.floor(spies / 5) || 1)} onChange={onPick} />
          </View>

          {/* ── The briefing ────────────────────────────────────────────────
              Everything the player was previously asked to guess. It appears
              only once a team is picked, so an untouched card stays quiet. */}
          {n > 0 && (
            <Well contentStyle={s.wellPad} style={s.mt8}>
              <View style={s.statsRow}>
                <View style={s.stat}>
                  <ValueSm size={14} ink={SPY_INK[forecast.verdict]} numberOfLines={1} adjustsFontSizeToFit>
                    {Math.round(forecast.successChance * 100)}%
                  </ValueSm>
                  <Label localize size={9} align="center">Get in</Label>
                </View>
                <Divider3D height={22} />
                <View style={s.stat}>
                  <ValueSm localize size={14} ink={forecast.unlocksVerdict ? 'good' : 'warn'} numberOfLines={1} adjustsFontSizeToFit><GameLocalizedMessage message={"Tier {{v1}}"} values={{v1: (forecast.tier)}} /></ValueSm>
                  <Label localize size={9} align="center">If it lands</Label>
                </View>
                <Divider3D height={22} />
                <View style={s.stat}>
                  <ValueSm size={14} ink="bad" numberOfLines={1} adjustsFontSizeToFit>
                    ~{forecast.expectedLosses}
                  </ValueSm>
                  <Label localize size={9} align="center">Losses</Label>
                </View>
              </View>
              <Caption size={11} style={s.mt6} numberOfLines={2}>
                <Caption localize size={11} ink={SPY_INK[forecast.verdict]}>{SPY_VERDICT_LABEL[forecast.verdict]}</Caption>
                {' — '}{INTEL_TIER_UNLOCK[forecast.tier]}.
              </Caption>
              {!forecast.unlocksVerdict && (
                <Caption localize size={10} ink="warn" style={s.mt4} numberOfLines={2}><GameLocalizedMessage2 message={"Not enough for a win estimate — {{v1}} operatives would be."} values={{v1: (spiesForTier(2, tradecraft, t.defSpies))}} /></Caption>
              )}
            </Well>
          )}

          <Btn3D
            label={n === 0 ? 'Choose a team size'
              : n > spies ? `Only ${spies} operatives available`
              : influence < cost ? `Need ${cost} influence`
              : `Infiltrate — ${cost} influence`}
            material={actionMaterial(canSend, 'purple')}
            muted={!canSend} disabled={!canSend} glow={canSend} fullWidth style={s.mt8}
            onPress={() => onSend(n)}
          />
        </>
      )}
    </Panel>
  );
}

export function fmtAgo(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return `${Math.max(1, Math.floor(diff / 1000))}s ago`;
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d ago`;
}

export type ReportFilter = 'all' | 'attack' | 'defense' | 'spy' | 'victories' | 'defeats';

export function tacticalReadout(reports: BattleReport[]): { title: string; detail: string; filter: ReportFilter } | null {
  const combat = reports.filter(r => r.kind !== 'spy').slice(0, 8);
  if (combat.length === 0) return null;
  const bledOut = combat.reduce((sum, r) => sum + (r.bledOut ?? 0), 0);
  const lost = combat.reduce((sum, r) => sum + compositionTotal(r.ownLosses), 0);
  const survived = combat.reduce((sum, r) => sum + compositionTotal(r.ownSurvivors), 0);
  const defeats = combat.filter(r => !r.victory).length;
  if (bledOut > 0) return {
    title: `${fmtN(bledOut)} troops lost without a bed`,
    detail: 'Hospital capacity is costing survivors after battle.', filter: defeats ? 'defeats' : 'all',
  };
  if (defeats > 0 && combat.some(r => r.kind === 'defense' && !r.victory)) return {
    title: 'The home line was breached',
    detail: 'Keep a garrison and review defensive research.', filter: 'defeats',
  };
  if (combat.length >= 2 && lost / Math.max(1, lost + survived) >= .3) return {
    title: 'Attrition is running high',
    detail: 'Scout counters before committing another large force.', filter: defeats ? 'defeats' : 'all',
  };
  if (defeats > 0) return {
    title: `${defeats} recent engagement${defeats === 1 ? '' : 's'} lost`,
    detail: 'Compare the force and enemy in each report.', filter: 'defeats',
  };
  return {
    title: 'The campaign has momentum',
    detail: 'Review successful raids for efficient force compositions.', filter: 'victories',
  };
}

export function ReportsTab() {
  const reports          = useGameStore(st => st.battleReports);
  const markReportsRead  = useGameStore(st => st.markReportsRead);
  const totalBattlesWon  = useGameStore(st => st.totalBattlesWon);
  const totalBattlesLost = useGameStore(st => st.totalBattlesLost);
  const totalLooted      = useGameStore(st => st.totalLooted);
  const troopsLostTotal  = useGameStore(st => st.troopsLostTotal);

  const [open, setOpen] = useState<BattleReport | null>(null);
  const [filter, setFilter] = useState<ReportFilter>('all');
  const insight = useMemo(() => tacticalReadout(reports), [reports]);

  /**
   * ⚠️ Which reports were NEW has to be captured before they are marked read.
   *
   * The tab clears the unread flag on mount — correct, since arriving here IS
   * reading them — but that also erased the only signal saying which of twenty
   * rows had just arrived. You'd get a badge reading "3" on the tab, open it,
   * and be handed an undifferentiated list with nothing marked. The ids are
   * snapshotted into a ref (never state, so re-renders can't refill it and the
   * marker can't come back after being cleared) and drive a NEW chip that lasts
   * exactly as long as this visit.
   */
  const wasUnread = React.useRef<Set<string> | null>(null);
  if (wasUnread.current === null) {
    wasUnread.current = new Set(reports.filter(r => !r.read).map(r => r.id));
  }

  useEffect(() => { markReportsRead(); }, [markReportsRead]);

  const filtered = filter === 'all' ? reports
    : filter === 'victories' ? reports.filter(r => r.kind !== 'spy' && r.victory)
    : filter === 'defeats' ? reports.filter(r => r.kind !== 'spy' && !r.victory)
    : reports.filter(r => r.kind === filter);
  const counts = {
    all: reports.length,
    attack: reports.filter(r => r.kind === 'attack').length,
    defense: reports.filter(r => r.kind === 'defense').length,
    spy: reports.filter(r => r.kind === 'spy').length,
  };

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <Panel padding={10}>
        <StatStrip>
          <Cell value={String(totalBattlesWon)}  label="Won"  ink="good" />
          <Cell value={String(totalBattlesLost)} label="Lost" ink="bad" />
          <Cell value={fmt(totalLooted)}         label="Looted" ink="money" />
          <Cell value={fmtN(troopsLostTotal)}    label="Casualties" />
        </StatStrip>
        {/* Won and Lost were printed as two raw counts, so the one figure that
            says whether you are picking good fights — the rate between them —
            was left for the player to divide in their head. Hidden until the
            first battle: "0%" on a fresh account reads as a failure. */}
        {totalBattlesWon + totalBattlesLost > 0 && (
          <View style={s.mt8}>
            <Bar3D
              value={totalBattlesWon / (totalBattlesWon + totalBattlesLost)}
              material={totalBattlesWon >= totalBattlesLost ? 'green' : 'orange'}
              label={`${Math.round((totalBattlesWon / (totalBattlesWon + totalBattlesLost)) * 100)}% win rate`}
            />
          </View>
        )}
      </Panel>

      {insight && (
        <Well contentStyle={s.trainingPlan}>
          <Label localize size={9}>AFTER-ACTION INTELLIGENCE</Label>
          <ValueSm localize size={14} numberOfLines={2}>{insight.title}</ValueSm>
            <Caption localize size={11}>{insight.detail}</Caption>
          <Btn3D label={insight.filter === 'victories' ? 'Review victories'
            : insight.filter === 'defeats' ? 'Review defeats' : 'Review reports'}
            material={insight.filter === 'victories' ? 'green' : 'orange'} size="sm"
            fullWidth onPress={() => setFilter(insight.filter)} />
        </Well>
      )}

      {reports.length > 0 && (
        <Tabs3D
          tabs={[
            { key: 'all', label: `All (${counts.all})` },
            { key: 'attack', label: `Raids (${counts.attack})` },
            { key: 'defense', label: `Defense (${counts.defense})` },
            { key: 'spy', label: `Recon (${counts.spy})` },
            { key: 'victories', label: 'Victories' },
            { key: 'defeats', label: 'Defeats' },
          ]}
          active={filter}
          onChange={k => setFilter(k as ReportFilter)}
          material="red"
          scrollable
        />
      )}

      {filtered.length === 0 ? (
        <Panel padding={16}>
          <Caption localize size={11} align="center">
            {reports.length === 0
              ? 'No engagements yet. Recruit a force in the Barracks, then pick a target.'
              : 'Nothing in this category yet.'}
          </Caption>
        </Panel>
      ) : filtered.map(r => {
        const material: MaterialName = r.kind === 'spy' ? 'purple' : r.victory ? 'green' : 'red';
        // Report kind, as a glyph: watched / held the line / went out.
        const kindGlyph: GlyphName = r.kind === 'spy' ? 'eye' : r.kind === 'defense' ? 'shield' : 'army';
        return (
          <Panel key={r.id} padding={12}>
            <View style={s.row}>
              <Slot3D size={40} material={material} icon={<Icon3D name={kindGlyph} size={19} material={material} />} />
              <View style={s.shrink}>
                <View style={s.titleRow}>
                  <ValueSm size={13} numberOfLines={1} containerStyle={s.shrink}>{r.targetName}</ValueSm>
                  {wasUnread.current!.has(r.id) && <Chip label="NEW" material="blue" compact />}
                  <Chip
                    label={r.kind === 'spy' ? 'Recon' : r.kind === 'defense' ? 'Defense' : 'Raid'}
                    material={r.kind === 'defense' ? 'orange' : 'slate'}
                  />
                </View>
                <Caption localize size={11} numberOfLines={2}>{r.summary}</Caption>
                <Caption size={10} ink="soft">{fmtAgo(r.t)}</Caption>
              </View>
              <Btn3D label="Open" size="sm" material="blue" onPress={() => setOpen(r)} />
            </View>
          </Panel>
        );
      })}
      <View style={s.bottomPad} />

      {open && <ReportModal report={open} onClose={() => setOpen(null)} />}
    </ScrollView>
  );
}

/** Best-effort visual for the enemy medallion — an exact catalog match for
 *  NPC warlords, a generic rival-empire look otherwise (ghost usernames
 *  aren't in any catalog to look up). */
export function reportEnemyVisual(targetName: string): { glyph: GlyphName; material: MaterialName } {
  const w = WARLORD_CATALOG.find(x => x.name === targetName);
  // Same tier escalation the Targets list uses, so a report is recognisably
  // about the card you attacked from.
  if (w) return { glyph: WARLORD_TIER_GLYPH[w.tier] ?? 'store', material: TIER_MATERIAL[w.tier] };
  // Ghost players are the common opponent and have no catalog entry. `user`
  // is your own side's mark, so head-to-head the two medallions would read as
  // twins — a rival empire gets `crown` and the teal material instead.
  return { glyph: 'crown', material: 'teal' };
}

/** Absolute wall-clock stamp for a report. `fmtAgo` answers "how long ago";
 *  this answers "when", which is what you want once a report is open. */
export function fmtStamp(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/**
 * One row of the "You" vs "Them" comparison table.
 *
 * Values are `string | number` so a row can print '—' for a figure we do not
 * model on the enemy's side. Printing '0' there would be a claim that the
 * enemy took no wounded, when the truth is that enemy wounded are not
 * simulated at all.
 *
 * `alt` stripes the row. With five rows of two numbers, the stripe is what
 * lets the eye track a value across to its label without a ruler.
 */
export function CompareRow({
  label, own, enemy, ownInk = 'primary', enemyInk = 'primary', alt = false,
}: {
  label: string; own: string | number; enemy: string | number;
  ownInk?: InkRole; enemyInk?: InkRole; alt?: boolean;
}) {
  const show = (v: string | number) => (typeof v === 'number' ? v.toLocaleString() : v);
  return (
    <View style={[s.compareRow, alt && s.compareRowAlt]}>
      <ValueSm size={13} ink={ownInk} align="center" style={s.compareCell}>{show(own)}</ValueSm>
      <Caption localize size={11} ink="soft" align="center" style={s.compareLabelCell}>{label}</Caption>
      <ValueSm size={13} ink={enemyInk} align="center" style={s.compareCell}>{show(enemy)}</ValueSm>
    </View>
  );
}

/**
 * The head-to-head banner: two combatant cards butted together with the
 * outcome badge straddling the seam.
 *
 * The halves are coloured by SIDE (blue = yours, red = theirs), not by the
 * opponent's identity. Identity lives on the medallion inside. Tying the half
 * to the enemy's own material meant a teal warlord sat next to a green VICTORY
 * badge and the two blurred together; side-colour is constant, so the banner
 * reads the same way in every single report.
 *
 * Each side also states its own casualty count, which is the number a player
 * looks for first.
 */
export function VersusBanner({
  enemyName, enemyGlyph, enemyMaterial, victory, ownLost, enemyLost,
}: {
  enemyName: string; enemyGlyph: GlyphName; enemyMaterial: MaterialName;
  victory: boolean; ownLost: number; enemyLost: number;
}) {
  return (
    <View style={s.vsSplit}>
      <Surface3D material="blue" radius={12} depth={3} stroke={2} grow={false}
        style={s.vsHalf} contentStyle={s.vsHalfInner}>
        <Slot3D size={48} material="blue" icon={<Icon3D name="army" size={23} material="blue" />} />
        <ValueSm localize size={12} align="center" numberOfLines={1}>You</ValueSm>
        <ValueSm localize size={11} ink={ownLost > 0 ? 'bad' : 'good'} align="center">
          {ownLost > 0 ? `−${fmtN(ownLost)}` : 'No losses'}
        </ValueSm>
      </Surface3D>

      <Surface3D material="red" radius={12} depth={3} stroke={2} grow={false}
        style={s.vsHalf} contentStyle={s.vsHalfInner}>
        <Slot3D size={48} material={enemyMaterial} icon={<Icon3D name={enemyGlyph} size={23} material={enemyMaterial} />} />
        <ValueSm size={12} align="center" numberOfLines={2}>{enemyName}</ValueSm>
        <ValueSm localize size={11} ink={enemyLost > 0 ? 'good' : 'soft'} align="center">
          {enemyLost > 0 ? `−${fmtN(enemyLost)}` : 'No losses'}
        </ValueSm>
      </Surface3D>

      {/* Straddles the seam, so the verdict reads as belonging to the whole
          fight rather than to either combatant. */}
      <View pointerEvents="none" style={s.vsVerdict}>
        <Chip label={victory ? 'VICTORY' : 'DEFEAT'} material={victory ? 'green' : 'red'} />
      </View>
    </View>
  );
}

export function ReportModal({ report, onClose }: { report: BattleReport; onClose: () => void }) {
  const enemyVisual = reportEnemyVisual(report.targetName);
  const ownSurvivors = report.ownSurvivors ?? emptyComposition();
  const enemySurvivors = report.enemySurvivors ?? emptyComposition();
  const ownSent = compositionTotal(report.ownLosses) + compositionTotal(ownSurvivors);
  const enemySent = compositionTotal(report.enemyLosses) + compositionTotal(enemySurvivors);

  return (
    <Modal3D
      visible
      onClose={onClose}
      title="Battle Report"
      titleIcon={<Icon3D name="ledger" size={20} material="paper" flat />}
      headerTone={report.victory ? 'green' : 'red'}
      scrollable
      maxWidth={420}
      footer={<Btn3D label="Close" material="blue" size="lg" fullWidth onPress={onClose} />}
    >
      {/* Where and when, pinned above the fold — a report you have opened from
          a list of twenty needs to say which engagement it is. */}
      <Well contentStyle={s.reportMeta}>
        <Chip
          label={report.kind === 'spy' ? 'RECON' : report.kind === 'defense' ? 'DEFENSE' : 'RAID'}
          material={report.kind === 'defense' ? 'orange' : report.kind === 'spy' ? 'purple' : 'slate'}
        />
        <View style={s.shrink}>
          <ValueSm size={13} numberOfLines={2}>{report.targetName}</ValueSm>
          <Caption size={10} ink="soft">{fmtStamp(report.t)}</Caption>
        </View>
      </Well>

      {report.kind !== 'spy' && (
        <View style={s.mt10}>
          <VersusBanner
            enemyName={report.targetName}
            enemyGlyph={enemyVisual.glyph}
            enemyMaterial={enemyVisual.material}
            victory={report.victory}
            ownLost={compositionTotal(report.ownLosses)}
            enemyLost={compositionTotal(report.enemyLosses)}
          />
        </View>
      )}

      <Well contentStyle={s.wellPad} style={s.mt10}>
        <ValueSm localize size={13} ink={report.victory ? 'good' : 'bad'} align="center">{report.summary}</ValueSm>
      </Well>

      {report.kind !== 'spy' && (
        <>
          <Panel flush title="Force Ledger" headerTone={report.victory ? 'green' : 'red'} style={s.mt10}>
            <View style={s.compareHead}>
              <Caption localize size={10} ink="soft" align="center" style={s.compareCell}>YOU</Caption>
              <View style={s.compareLabelCell} />
              <Caption localize size={10} ink="soft" align="center" style={s.compareCell} numberOfLines={2}>
                Enemy
              </Caption>
            </View>
            <CompareRow label="Committed" own={ownSent} enemy={enemySent} alt />
            <CompareRow
              label="Casualties"
              own={compositionTotal(report.ownLosses)} ownInk="bad"
              enemy={compositionTotal(report.enemyLosses)} enemyInk="good"
            />
            {/* Wounded and bled-out used to be prose under the class breakdown,
                which buried the one casualty figure the player can act on. */}
            <CompareRow label="Wounded" own={report.wounded ?? 0} ownInk="warn" enemy="—" alt />
            <CompareRow label="Permanent" own={Math.max(0, compositionTotal(report.ownLosses) - (report.wounded ?? 0))} ownInk="bad" enemy="—" />
            <CompareRow
              label="Bled Out"
              own={report.bledOut ?? 0} ownInk={(report.bledOut ?? 0) > 0 ? 'bad' : 'primary'}
              enemy="—"
            />
            <CompareRow
              label="Survivors"
              own={compositionTotal(ownSurvivors)} ownInk="good"
              enemy={compositionTotal(enemySurvivors)} enemyInk="bad"
              alt
            />
          </Panel>

          {(report.bledOut ?? 0) > 0 && (
            <Caption localize size={11} ink="bad" style={s.mt8}><GameLocalizedMessage2 message={"{{v1}} survived the fight but found no free bed — upgrade the Field Hospital."} values={{v1: ((report.bledOut ?? 0).toLocaleString())}} /></Caption>
          )}

          {report.amount > 0 && (
            <Panel padding={10} title={report.kind === 'defense' ? 'Losses' : 'Spoils'}
              headerTone={report.kind === 'defense' ? 'red' : 'gold'} style={s.mt10}>
              <View style={s.spoilsRow}>
                {/* `Icons.money` is a `createImageGameIcon` bitmap: it draws at
                    2.4× the requested size in an unclipped box and discards
                    `color`, so `size={20}` painted a 48px picture inside the
                    44px slot meant to frame it — it spilled past its own
                    medallion, in its own palette, on every spoils panel. */}
                <Slot3D
                  size={44}
                  material={report.kind === 'defense' ? 'red' : 'gold'}
                  icon={
                    <Icon3D
                      name="money" size={21}
                      material={glyphOn(report.kind === 'defense' ? 'red' : 'gold')}
                    />
                  }
                />
                <View style={s.shrink}>
                  <Caption localize size={11}>{report.kind === 'defense' ? 'Stolen from you' : 'Hauled home'}</Caption>
                  <Value size={17} ink={report.kind === 'defense' ? 'bad' : 'money'}>
                    {report.kind === 'defense' ? `−${fmt(report.amount)}` : `+${fmt(report.amount)}`}
                  </Value>
                </View>
              </View>
            </Panel>
          )}

          <Well contentStyle={s.wellPad} style={s.mt10}>
            <Label localize size={9}>Your losses by class</Label>
            <CompositionRow army={report.ownLosses} empty="None — not a scratch." />
          </Well>
          <Well contentStyle={s.wellPad} style={s.mt8}>
            <Label localize size={9}>Enemy losses by class</Label>
            <CompositionRow army={report.enemyLosses} empty="None." />
          </Well>
        </>
      )}

      {report.kind === 'spy' && (
        <Well contentStyle={s.wellPad} style={s.mt10}>
          <View style={s.rowBetween}>
            <Caption localize size={11}>Intel tier</Caption>
            <ValueSm size={12}>{report.intelTier ?? 0}</ValueSm>
          </View>
          <View style={s.rowBetween}>
            <Caption localize size={11}>Operatives lost</Caption>
            <ValueSm size={12} ink="bad">{report.spiesLost ?? 0}</ValueSm>
          </View>
        </Well>
      )}

      {report.briefing && <View style={{ gap: 8, marginTop: 12 }}>
        <Label localize size={10}>OPERATION RECORD</Label>
        <Caption localize size={11}><GameLocalizedMessage2 message={"{{v1}} / {{v2}} supplies committed"} values={{v1: (report.briefing.stance.toUpperCase()), v2: (fmtN(report.briefing.supplies))}} /></Caption>
        {report.briefing.firstClear && <Chip label="FIRST CHAPTER CLEAR" material="gold" />}
        <Caption localize size={11}><GameLocalizedMessage2 message={"Commanders: {{v1}}"} values={{v1: (report.briefing.commanders.map(id => HERO_BY_ID[id]?.name ?? id).join(', ') || 'None')}} /></Caption>
        <StatStrip>
          <Cell label="Attack" value={pctMod(report.briefing.ownMods.attackMult)} />
          <Cell label="Defense" value={pctMod(report.briefing.ownMods.defenseMult)} />
          <Cell label="Health" value={pctMod(report.briefing.ownMods.healthMult)} />
        </StatStrip>
        {report.briefing.rounds.map((round, index) => <View key={index} style={{ gap: 4 }}>
          <Divider3D horizontal />
          <Label localize size={9}>{round.phase === 'volley' ? 'OPENING VOLLEY' : <GameLocalizedMessage message={"ENGAGEMENT {{v1}}"} values={{v1: (round.index)}} />}</Label>
          {round.events.slice(0, 8).map((event, i) => <Caption key={i} size={11}>{event}</Caption>)}
        </View>)}
      </View>}
      {!report.briefing && report.events.length > 0 && (
        <>
          <Label localize size={9} style={s.mt10}>Blow by blow</Label>
          {report.events.slice(0, 24).map((e, i) => (
            <Caption key={i} size={11}>· {e}</Caption>
          ))}
        </>
      )}
    </Modal3D>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// SECTION 4 — MILITARY RESEARCH
// ═════════════════════════════════════════════════════════════════════════════
/** A REDUCING node's effect is a fraction taken OFF a multiplier — show it
 *  with a minus sign so "12%" doesn't read as a dial going the wrong way. */
