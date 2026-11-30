import { ArmyForcesSummary } from '../components/army/ArmyForcesSummary';
import { useState, useEffect } from 'react';
import { FeatureGuide } from '../components/FeatureGuide';
import { AdvancedOptions } from '../components/AdvancedOptions';
import { useGuidedView } from '../hooks/useGuidedView';
import { View, ScrollView } from 'react-native';
import { DistrictScreen } from '../components/town/DistrictScreen';
import { LocalArmyDistrict, OnlineArmyDistrict } from '../components/districts/DistrictBriefs';
import { useFacilityBack, useFacilityRoute } from '../components/districts/FacilityDistrict';
import { useDirectEntryBack } from '../hooks/useDirectEntryBack';
import { useGameStore } from '../store/gameStore';
import { useFocusSection } from '../lib/navFocus';
import { ActionCue } from '../components/ActionCue';
import { CommsModal } from '../components/CommsModal';
import { WorldModal, WorldCommand } from '../components/world/WorldModal';
import { useAuthStore } from '../store/authStore';
import { ARMY_HOME, armyDestination, offlineArmySection, type ArmyDestination } from '../lib/armyNavigation';
import type { NotifFocus } from '../data/notifications';
import { WorldBrief } from '../components/world/WorldBrief';
import { ProfileModal } from '../components/ProfileModal';
import { Panel, Btn3D, Icon3D, Caption, type InkRole } from '../components/ui3d';
import { TROOP_CATALOG, COMBAT_CLASSES } from '../data/troops';
import { MILITARY_RESEARCH } from '../data/militaryResearch';
import { ArmyCommandDesk } from '../components/army/ArmyCommandDesk';
import { ControlNetworkBrief } from '../components/ControlNetwork';
import { HERO_CATALOG, MAX_STAR, RECRUIT_SHARD_COST, EVOLVE_SHARD_COST, MAX_ACTIVE_HEROES } from '../data/heroes';
import { ArmyHero, ArmyIntroModal, SECTIONS, SECTION_LABEL, Section, SectionCard, ShieldBanner, StarvationBanner, fmtN } from '../components/army/armyShared';
import { BarracksSection } from '../components/army/BarracksSection';
import { HospitalSection } from '../components/army/HospitalSection';
import { WarSection, WarTab } from '../components/army/WarSection';
import { ResearchSection } from '../components/army/ResearchSection';
import { HeroesSection } from '../components/army/HeroesSection';
import { s } from '../components/army/armyStyles';

function LocalArmyScreen({ initialFocus, routeSeq = 0, legacy = false, onExit, entryFacility, onOpenMap }: {
  initialFocus?: NotifFocus; routeSeq?: number; legacy?: boolean; onExit?: () => void; entryFacility?: 'command' | 'walls' | 'supplies'; onOpenMap?: () => void;
}) {
  const { guided } = useGuidedView();
  const [active, setActive] = useState<Section | null>(null);
  const [warOpen, setWarOpen] = useState<{ tab: WarTab; seq: number }>(
    { tab: 'campaigns', seq: 0 },
  );

  // The one two-level destination in the app: `reports` names a tab inside a
  // section, so it opens the War Room AND puts it on Reports. Everything else
  // is a section on this hub. See lib/navFocus.ts.
  useEffect(() => {
    const f = initialFocus;
    if (f === 'campaigns') {
      setActive('war');
      setWarOpen(p => ({ tab: 'campaigns', seq: p.seq + 1 }));
      return;
    }
    if (f === 'reports') {
      setActive('war');
      setWarOpen(p => ({ tab: 'reports', seq: p.seq + 1 }));
      return;
    }
    if (f === 'skirmishes') {
      setActive('war');
      setWarOpen(p => ({ tab: 'targets', seq: p.seq + 1 }));
      return;
    }
    if (f === 'barracks' || f === 'hospital' || f === 'war' || f === 'research' || f === 'heroes') setActive(f);
  }, [initialFocus, routeSeq]);

  const troops          = useGameStore(st => st.troops);
  const trainingQueue   = useGameStore(st => st.trainingQueue);
  const hospital        = useGameStore(st => st.hospital);
  const activeHealing   = useGameStore(st => st.activeHealing);
  const activeMarch     = useGameStore(st => st.activeMarch);
  const additionalMarches = useGameStore(st => st.additionalMarches);
  const spyMissions     = useGameStore(st => st.spyMissions);
  const battleReports   = useGameStore(st => st.battleReports);
  const barracksLevel   = useGameStore(st => st.barracksLevel);
  const hospitalLevel   = useGameStore(st => st.hospitalLevel);
  const activeBarracksUpgrade = useGameStore(st => st.activeBarracksUpgrade);
  const activeHospitalUpgrade = useGameStore(st => st.activeHospitalUpgrade);
  const activeResearch  = useGameStore(st => st.activeMilitaryResearch);
  const researchLevels  = useGameStore(st => st.militaryResearchLevels);
  const totalBattlesWon = useGameStore(st => st.totalBattlesWon);
  const maxBatchSize     = useGameStore(st => st.maxBatchSize);
  const hospitalCapacity = useGameStore(st => st.hospitalCapacity);
  const queueSlots       = useGameStore(st => st.queueSlots);
  const heroShards       = useGameStore(st => st.heroShards);
  const ownedHeroes      = useGameStore(st => st.ownedHeroes);
  const activeHeroIds    = useGameStore(st => st.activeHeroIds);
  const nextFreeRecruitAt = useGameStore(st => st.nextFreeRecruitAt);
  const totalActiveHeroPower = useGameStore(st => st.totalActiveHeroPower);

  const totalTroops = TROOP_CATALOG.reduce((sum, d) => sum + (troops[d.id] ?? 0), 0);
  const wounded  = COMBAT_CLASSES.reduce((sum, id) => sum + (hospital[id] ?? 0), 0);
  const unread = battleReports.filter(r => !r.read).length;
  const totalResearchLevels = MILITARY_RESEARCH.reduce((sum, d) => sum + (researchLevels[d.id] ?? 0), 0);
  const heroesOwnedCount = HERO_CATALOG.filter(h => ownedHeroes[h.id]).length;
  const heroRecruitable = HERO_CATALOG.filter(h => !ownedHeroes[h.id] && (heroShards[h.id] ?? 0) >= RECRUIT_SHARD_COST).length;
  const heroEvolvable = HERO_CATALOG.filter(h => {
    const o = ownedHeroes[h.id];
    return o && o.star < MAX_STAR && (heroShards[h.id] ?? 0) >= EVOLVE_SHARD_COST[o.star];
  }).length;
  // Snapshot, not a live subscription — the hub already re-renders whenever
  // hero state changes (a claim, a purchase), and a ticking clock up here
  // would re-render all five section cards every few seconds for a badge
  // that only needs to be roughly right (see the perf rule on useNow()).
  const heroesNow = Date.now();
  const heroFreeReady = (nextFreeRecruitAt.standard <= heroesNow ? 1 : 0) + (nextFreeRecruitAt.premium <= heroesNow ? 1 : 0);

  const slots = queueSlots();

  const stats: Record<Section, { val: string; ink: InkRole; lbl: string }[]> = {
    barracks: [
      { val: `LV ${barracksLevel}`, ink: 'primary', lbl: 'Barracks' },
      { val: fmtN(totalTroops), ink: 'primary', lbl: 'Troops' },
      { val: fmtN(maxBatchSize()), ink: 'warn', lbl: 'Max batch' },
      { val: `${trainingQueue.length}/${slots}`, ink: trainingQueue.length ? 'warn' : 'muted', lbl: 'Queues' },
    ],
    hospital: [
      { val: `LV ${hospitalLevel}`, ink: 'primary', lbl: 'Hospital' },
      { val: `${wounded + activeHealing.reduce((sum, batch) => sum + batch.count, 0)}/${hospitalCapacity()}`, ink: wounded > 0 ? 'bad' : 'muted', lbl: 'Occupied beds' },
    ],
    war: [
      { val: String(totalBattlesWon), ink: 'good', lbl: 'Local wins' },
      { val: activeMarch ? `${1 + additionalMarches.length}/3` : 'HOME', ink: activeMarch ? 'warn' : 'muted', lbl: 'Local ops' },
      { val: unread > 0 ? String(unread) : '—', ink: unread > 0 ? 'warn' : 'muted', lbl: 'Local reports' },
    ],
    research: [
      { val: String(totalResearchLevels), ink: 'warn', lbl: 'Levels' },
      { val: activeResearch ? 'BUSY' : 'IDLE', ink: activeResearch ? 'good' : 'muted', lbl: 'Lab' },
    ],
    heroes: [
      { val: `${heroesOwnedCount}/${HERO_CATALOG.length}`, ink: 'primary', lbl: 'Recruited' },
      { val: `${activeHeroIds.length}/${MAX_ACTIVE_HEROES}`, ink: 'warn', lbl: 'Equipped' },
      { val: fmtN(totalActiveHeroPower()), ink: 'good', lbl: 'Power' },
    ],
  };

  /**
   * A badge means "something in here needs you", never merely "something is
   * happening" — anything in flight already shows a countdown instead. Badging
   * work that is simply underway trains players to ignore the bubble.
   */
  const badges: Record<Section, number> = {
    barracks: 0,
    hospital: wounded,
    war: unread,
    // An idle lab is wasted real time — the one thing that can never be caught up.
    research: activeResearch ? 0 : 1,
    heroes: heroRecruitable + heroEvolvable + heroFreeReady,
  };

  /** Soonest completion per section, or undefined when nothing is in flight. */
  const soonest = (times: number[]) =>
    times.length > 0 ? Math.min(...times) : undefined;

  const trainAt = soonest([
    ...trainingQueue.map(b => b.completesAt),
    ...(activeBarracksUpgrade ? [activeBarracksUpgrade.completesAt] : []),
  ]);
  const healAt = soonest([
    ...activeHealing.map(b => b.readyAt),
    ...(activeHospitalUpgrade ? [activeHospitalUpgrade.completesAt] : []),
  ]);
  const warAt    = soonest([
    ...(activeMarch ? [activeMarch.returnsAt] : []),
    ...additionalMarches.map(m => m.returnsAt),
    ...spyMissions.map(m => m.returnsAt),
  ]);

  // Only worth a countdown when NEITHER free pull is ready yet — one ready now
  // is an action to take, not a wait, so it surfaces via the badge instead.
  const heroFreeAt = heroFreeReady === 0
    ? soonest([nextFreeRecruitAt.standard, nextFreeRecruitAt.premium])
    : undefined;

  const nextUp: Record<Section, { at: number; verb: string } | undefined> = {
    barracks: trainAt !== undefined ? { at: trainAt, verb: activeBarracksUpgrade ? 'Upgrade ready in' : 'Next batch in' } : undefined,
    hospital: healAt  !== undefined ? { at: healAt,  verb: activeHospitalUpgrade ? 'Upgrade ready in' : 'Next treated in' } : undefined,
    war:      warAt   !== undefined ? { at: warAt,   verb: 'Returns in' } : undefined,
    research: activeResearch ? { at: activeResearch.completesAt, verb: 'Completes in' } : undefined,
    heroes:   heroFreeAt !== undefined ? { at: heroFreeAt, verb: 'Next free recruit in' } : undefined,
  };

  // ── Drill-down ────────────────────────────────────────────────────────────
  if (active !== null) {
    return (
      <DistrictScreen district="Army" compact title={legacy ? `Offline ${SECTION_LABEL[active]}` : SECTION_LABEL[active]} onBack={() => {if(onExit&&!legacy)onExit();else setActive(null);}}>
        <View style={s.flex1}>
          {active === 'barracks' && <BarracksSection />}
          {active === 'hospital' && <HospitalSection />}
          {active === 'war'      && <WarSection open={warOpen} />}
          {active === 'research' && <ResearchSection />}
          {active === 'heroes'   && <HeroesSection />}
        </View>
      </DistrictScreen>
    );
  }

  if(entryFacility)return <DistrictScreen district="Army" compact title={entryFacility==='walls'?'Defenses':entryFacility==='supplies'?'Supply Depot':'Army Command'} eyebrow="Military Compound" onBack={onExit}>
    <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
      <ArmyHero/><StarvationBanner/><ShieldBanner/>
      <ArmyCommandDesk onOpen={destination=>{if(destination==='campaigns'||destination==='spy'||destination==='reports'){setWarOpen(p=>({tab:destination,seq:p.seq+1}));setActive('war');}else setActive(destination);}}/>
    </ScrollView>
  </DistrictScreen>;
  // ── Landing ───────────────────────────────────────────────────────────────
  return (
    <DistrictScreen district="Army" eyebrow={legacy ? 'PRESERVED OFFLINE PROGRESS' : 'Military'} title={legacy ? 'Offline Campaign Command' : 'Army Command'} onBack={onExit}>
      <ArmyIntroModal />
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <ArmyHero />
        <ArmyForcesSummary />
        <ShieldBanner />
        <StarvationBanner />
        <FeatureGuide message="Train a small force first. Scout before a raid, keep food stocked and treat wounded troops afterward." />
        <AdvancedOptions key={guided ? 'guided-command' : 'full-command'} title="Command details" initiallyOpen={!guided}>
        <ControlNetworkBrief compact />
        <ArmyCommandDesk onOpen={destination => {
          if (destination === 'campaigns' || destination === 'spy' || destination === 'reports') {
            setWarOpen(p => ({ tab: destination, seq: p.seq + 1 })); setActive('war');
          } else setActive(destination);
        }} />
        </AdvancedOptions>
        <Panel padding={10} headerTone={activeMarch ? 'gold' : 'teal'}
          title={activeMarch ? 'Active World Expedition' : 'World Operations & Map'}
          titleIcon={<Icon3D name="target" size={18} material="paper" flat />}
          titleRight={onOpenMap ? <Btn3D label={activeMarch ? 'Track on Map' : 'View World Map'} size="xs" material={activeMarch ? 'gold' : 'teal'} onPress={onOpenMap} /> : undefined}>
          <Caption size={11} ink={activeMarch ? 'warn' : 'soft'}>
            {activeMarch
              ? `A force is currently deployed on the world map (${1 + additionalMarches.length}/3 marches active). Track their movement or manage operations.`
              : `${fmtN(totalTroops)} troops ready in garrison. Scout rival estates, raid silver mines, or deploy reinforcements.`}
          </Caption>
        </Panel>
        <ActionCue
          eyebrow="COMMAND BOARD"
          title={unread > 0 ? `${unread} new field report${unread === 1 ? '' : 's'}`
            : wounded > 0 ? `${fmtN(wounded)} troops need treatment`
            : trainingQueue.length === 0 ? 'Barracks are idle'
            : !activeResearch ? 'Research lab is idle' : activeMarch ? 'A force is on the march'
            : 'Choose your next operation'}
          detail={unread > 0 ? 'Review the result and adjust your next force.'
            : wounded > 0 ? 'Return survivors to duty before the next raid.'
            : trainingQueue.length === 0 ? 'Set a recruitment focus and fill the queue.'
            : !activeResearch ? 'Invest in permanent combat or logistics gains.'
            : activeMarch ? 'Track the operation from the War Room.'
            : 'Scout a target, then assemble a force.'}
          action={unread > 0 ? 'Open Reports' : wounded > 0 ? 'Open Hospital'
            : trainingQueue.length === 0 ? 'Open Barracks'
            : !activeResearch ? 'Open Research' : 'Open War Room'}
          glyph={unread > 0 ? 'ledger' : wounded > 0 ? 'medal'
            : trainingQueue.length === 0 ? 'helmet' : !activeResearch ? 'research' : 'target'}
          material={unread > 0 ? 'gold' : wounded > 0 ? 'red'
            : trainingQueue.length === 0 ? 'blue' : !activeResearch ? 'purple' : 'teal'}
          onPress={() => {
            if (unread > 0) {
              setWarOpen(p => ({ tab: 'reports', seq: p.seq + 1 }));
              setActive('war');
            } else setActive(wounded > 0 ? 'hospital' : trainingQueue.length === 0 ? 'barracks'
              : !activeResearch ? 'research' : 'war');
          }}
        />
        <WorldBrief onOpen={() => { setWarOpen(p => ({ tab: 'multiplayer', seq: p.seq + 1 })); setActive('war'); }} />
        <View style={s.quickActions}>
          <Btn3D label="Train" material="blue" size="sm" style={s.flex1}
            onPress={() => setActive('barracks')} />
          <Btn3D label="Plan Raid" material="red" size="sm" style={s.flex1}
            onPress={() => { setWarOpen(p => ({ tab: 'targets', seq: p.seq + 1 })); setActive('war'); }} />
          <Btn3D label="Reports" material="gold" size="sm" style={s.flex1}
            onPress={() => {
              setWarOpen(p => ({ tab: 'reports', seq: p.seq + 1 }));
              setActive('war');
            }} />
        </View>
        <View style={s.sectorList}>
          {SECTIONS.filter(def => !guided || !['research', 'heroes'].includes(def.id)).map(def => (
            <SectionCard
              key={def.id}
              def={def}
              stats={stats[def.id]}
              badge={badges[def.id]}
              nextUp={nextUp[def.id]}
              onPress={() => setActive(def.id)}
            />
          ))}
          {guided && <AdvancedOptions title="Command and research" forceOpen={!!activeResearch}>
            {SECTIONS.filter(def => ['research', 'heroes'].includes(def.id)).map(def => (
              <SectionCard key={def.id} def={def} stats={stats[def.id]} badge={badges[def.id]}
                nextUp={nextUp[def.id]} onPress={() => setActive(def.id)} />
            ))}
          </AdvancedOptions>}
        </View>
        <View style={s.bottomPad} />
      </ScrollView>
    </DistrictScreen>
  );
}

export default function ArmyScreen() {
  const [districtOpen, setDistrictOpen] = useState(false), [mapOpen, setMapOpen] = useState(false);
  const [localFacility, setLocalFacility] = useState<'command' | 'walls' | 'supplies'>();
  useFacilityRoute(districtOpen);
  const exitSection = useDirectEntryBack(() => setDistrictOpen(false));
  useFacilityBack(!districtOpen, exitSection);
  const userId = useAuthStore(s => s.user?.id);
  const [destination, setDestination] = useState<ArmyDestination>(ARMY_HOME);
  const [sequence, setSequence] = useState(0);
  const [localFocus, setLocalFocus] = useState<NotifFocus>();
  const [legacy, setLegacy] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [contact, setContact] = useState<string | null>(null);
  const [targetCode, setTargetCode] = useState('');
  useEffect(() => {
    setDistrictOpen(false); setMapOpen(false); setLocalFacility(undefined);
    setLegacy(false); setDestination(ARMY_HOME); setLocalFocus(undefined);
    setTargetCode(''); setContact(null); setProfileOpen(false);
  }, [userId]);
  useFocusSection('Army', focus => {
    setLocalFacility(undefined);
    setDistrictOpen(false);
    setSequence(n => n + 1);
    const offline = offlineArmySection(focus);
    if (userId && (offline || focus === 'campaigns' || focus === 'skirmishes' || focus === 'heroes')) {
      setLegacy(true); setLocalFocus(offline ?? focus); return;
    }
    setLegacy(false); setDestination(armyDestination(focus));
    setLocalFocus(focus.startsWith('world_') ? focus === 'world_reports' ? 'reports'
      : focus === 'world_training' ? 'barracks' : focus === 'world_medical' ? 'hospital'
        : focus === 'world_development' ? 'research' : undefined : focus);
  }, () => { setDistrictOpen(false); setMapOpen(false); setLocalFacility(undefined); setLegacy(false); setDestination(ARMY_HOME); setLocalFocus(undefined); setTargetCode(''); setContact(null); setProfileOpen(false); });
  const openFacility = (id: string) => {
    if (id === 'gate' && !userId) { setMapOpen(true); return; }
    setLegacy(false); setLocalFacility(!userId && (id === 'command' || id === 'walls' || id === 'supplies') ? id : undefined); setSequence(n => n + 1);
    if (userId) { setDestination(id === 'inventory' || id === 'mines' || id === 'generals' ? { ...ARMY_HOME, section: id } : id === 'reports' ? { ...ARMY_HOME, tab: 'reports' } : id === 'activity' ? { ...ARMY_HOME, tab: 'activity' } : id === 'gate' ? { ...ARMY_HOME, tab: 'map' } : id === 'barracks' ? { ...ARMY_HOME, section: 'training' } : id === 'hospital' ? { ...ARMY_HOME, section: 'medical' } : id === 'research' || id === 'walls' ? { ...ARMY_HOME, section: 'development' } : id === 'supplies' ? { ...ARMY_HOME, section: 'treasury' } : ARMY_HOME); }
    else setLocalFocus(id === 'command' || id === 'walls' || id === 'supplies' ? undefined : id as NotifFocus);
    setDistrictOpen(false);
  };
  const openList = () => { setLegacy(false); setLocalFacility(undefined); setDestination(ARMY_HOME); setLocalFocus(undefined); setSequence(n => n + 1); setDistrictOpen(false); };
  return <>
    {districtOpen ? (userId ? <OnlineArmyDistrict onEnter={openFacility} onList={openList} /> : <LocalArmyDistrict onEnter={openFacility} onList={openList} />)
      : (!userId || legacy ? <LocalArmyScreen initialFocus={localFocus} routeSeq={sequence} legacy={!!userId} entryFacility={!userId ? localFacility : undefined}
        onExit={() => { setLegacy(false); setDestination(ARMY_HOME); exitSection(); }} onOpenMap={() => setMapOpen(true)} />
        : <WorldCommand embedded initialTab={destination.tab} initialWarSection={destination.section} initialPlayerCode={targetCode} routeSeq={sequence}
          onClose={() => {}} onContact={setContact} onOpenProfile={() => setProfileOpen(true)}
          onOpenHub={exitSection}
          onOpenLegacy={() => { setLocalFocus(undefined); setLegacy(true); }} />)}
    {mapOpen&&<WorldModal initialTab="map" onClose={()=>setMapOpen(false)}
      onCampaign={() => { setMapOpen(false); setLocalFocus('campaigns'); setSequence(n => n + 1); }} onContact={code=>{setMapOpen(false);setContact(code);}} onOpenProfile={()=>setProfileOpen(true)}/>}
    {profileOpen && <ProfileModal visible onClose={() => setProfileOpen(false)} onOpenWorld={() => { setProfileOpen(false);setMapOpen(false);setDistrictOpen(false); setLegacy(false); setDestination({ ...ARMY_HOME, tab: 'map' }); setSequence(n => n + 1); }} />}
    {contact !== null && <CommsModal visible initialQuery={contact} initialContactCode={contact} onClose={() => setContact(null)}
      onOpenWorld={code => { setContact(null);setDistrictOpen(false); setTargetCode(code); setDestination({ ...ARMY_HOME, tab: 'map' }); setSequence(n => n + 1); }} />}
  </>;
}
