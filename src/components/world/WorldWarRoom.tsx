import React, { memo, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View, useWindowDimensions } from 'react-native';
import { ArrowDownLeft, ArrowUpRight, ArrowRight, Building2, Check, ChevronRight, Clock3, Crosshair, Eye, Flag,
  HeartPulse, LockKeyhole, Map, Package, Plus, Shield, Swords, Truck, Wallet, X } from 'lucide-react-native';
import { Btn3D, Icon3D, Modal3D, Slot3D, Surface3D, Well, glyphOn, type MaterialName } from '../ui3d';
import { useScreenNow } from '../../context/ClockContext';
import { useSkinThemeName } from '../../theme/skinTheme';
import { WORLD_UNIT_RULES, WORLD_UNIT_SPEED, worldArmyCount, worldUnitsFor, worldUnitCount, emptyWorldArmy, type WorldArmy, type WorldAccount, type WorldAction, type WorldJob,
  type WorldJournalEntry, type WorldUnit, type WorldUpgrade } from '../../data/world';
import type { WorldSnapshot } from '../../data/world';
import { SUPPORT_BATCH_LIMIT, SUPPORT_CAPACITY, SUPPORT_RULES, SUPPORT_UNITS, logisticsTrainingQuote, supportCount, supportRosterUsed, type SupportUnit } from '../../data/worldConvoys';
import { ShowcaseCard } from '../ui3d/ShowcaseCard';
import type { SilverMine } from '../../data/armyExpedition';
import { ArmyInventory, ArmyMines, ExpeditionRecall } from '../army/ArmyExpeditions';
import { ArmyGenerals } from '../army/ArmyGenerals';
import { ARMY_ITEMS, armyJobsWithExpeditions, miningJob, type ArmyInventory as ArmyInventoryState, type ArmyItem } from '../../data/armyExpedition';
import { WORLD_GENERALS } from '../../data/worldGenerals';
import { t } from '../../i18n';
import { affordableTroopCount, defenseMultiplier, deploymentSlots, healingSlots, hospitalCapacity, rosterSummary, trainingQuote, trainingSlots,
  upgradeQuote, upgradeImpact, WORLD_UNIT_UNLOCK, WORLD_UPGRADES, trainingBatchLimit, netMilitarySupplies, WORLD_COMBAT_STATS } from '../../data/worldMilitary';
import { CommandButton, CommandCaption, CommandLabel, CommandPanel, CommandProgress, CommandTabs, CommandTitle,
  CommandValue, useCommandPalette } from './CommandUI';
import { CommandBase } from './CommandBase';
import { StatStrip, statCellStyle } from '../ui/StatStrip';
import { ArmySectionCard } from '../army/ArmySectionCard';
import { WORLD_TERRAIN, worldTerrain } from '../../data/worldTactics';
import { WorldUnitPortrait } from './WorldUnitPortrait';
import { ArmyRoster, ArmyUnitDetails } from '../army/ArmyRoster';
import { armyPriority, MILITARY_UNIT_DETAILS } from '../../data/armyRoster';
import { LocalizedMessage } from '../../i18n/LocalizedText';
import { WorldQuantity } from './WorldQuantity';
import { FieldResupply } from './FieldResupply';
import { TRANSFERABLE, TRANSFER_DAILY } from '../../data/worldTransfer';
import { useGameStore } from '../../store/gameStore';
import { HomeTroopTransfer } from './HomeTroopTransfer';
import { BusinessFunding } from './BusinessFunding';
import { TroopSlider } from './TroopSlider';
export { WorldQuantity } from './WorldQuantity';
export { WorldUnitPortrait } from './WorldUnitPortrait';

export type WarRoomSection = 'command' | 'training' | 'development' | 'medical' | 'treasury' | 'inventory' | 'mines' | 'generals';
export type MilitaryAction = (action: WorldAction, payload: Record<string, unknown>, title: string) => Promise<boolean>;
const sections = [{ key: 'command', label: 'Overview' }, { key: 'training', label: 'Recruit' },
  { key: 'development', label: 'Facilities' }, { key: 'medical', label: 'Recovery' }, { key: 'treasury', label: 'Treasury' }, { key: 'mines', label: 'Expeditions' }, { key: 'inventory', label: 'Inventory' }, {key:'generals',label:'Generals'}];
const postures = [{ key: 'balanced', label: 'Balanced' }, { key: 'fortified', label: 'Fortified' }, { key: 'counterattack', label: 'Counter' }];
const journalNames: Record<string, string> = { train: 'Troop recruitment', training_refund: 'Cancelled training refund', heal: 'Hospital treatment', raid_dispatch: 'Raid mobilization',
  field_resupply: 'Field resupply', business_funding: 'Funded by your businesses', inventory_credit_crate:'War-credit crate',inventory_supply_crate:'Supply crate',mining_dispatch:'Expeditions',
  spy_dispatch: 'Reconnaissance deployment', duel_dispatch: 'Exercise supplies', raid_loot: 'Loot delivered', raid_loss: 'Estate raided',
  raid_penalty: 'Failed raid reparations', repelled_raider: 'Raid defense reward', objective_reward: 'Joint operation reward',
  objective_dispatch: 'Objective mobilization', alliance_charter: 'Alliance charter',
  alliance_supply_sent: 'Alliance supplies sent', alliance_supply_received: 'Alliance supplies received',
  convoy_cargo_returned: 'Undelivered convoy cargo returned', reinforcement_sent: 'Reinforcements dispatched' };
export const militaryNumber = (n: number) => Math.round(Number.isFinite(n) ? n : 0).toLocaleString();
export function militaryTime(seconds: number) {
  const whole = Math.max(0, Math.ceil(Number.isFinite(seconds) ? seconds : 0));
  return whole >= 3600 ? Math.floor(whole / 3600) + 'h ' + Math.floor(whole % 3600 / 60) + 'm'
    : whole >= 60 ? Math.floor(whole / 60) + 'm ' + whole % 60 + 's' : whole + 's';
}
const deploymentKinds = new Set<WorldJob['kind']>(['raid', 'duel', 'spy', 'objective']);
const UNIT_MATERIAL: Record<WorldUnit, MaterialName> = { infantry: 'blue', armor: 'orange', artillery: 'red', spy: 'gold', raider: 'red', warden: 'teal' };

export const WorldWarRoom = memo(function WorldWarRoom({ account, jobs, incoming, journal, busy, offset, initialSection = 'command', initialUnit, routeSeq = 0,
  onAction, onEngagement, onMap, onReports, onOperations, onAlliance, onSectionChange, unreadReports = 0, snapshot, onMineMap, onExploreLoot }: {
  account: WorldAccount; jobs: WorldJob[]; incoming: WorldJob[]; journal: WorldJournalEntry[]; busy: boolean; offset: number;
  initialSection?: WarRoomSection; initialUnit?: WorldUnit; routeSeq?: number; onAction: MilitaryAction; onEngagement: (raids: boolean) => void; onMap: () => void; onReports: () => void;
  onOperations?: () => void; onAlliance?: () => void; onSectionChange?: (section: WarRoomSection) => void; unreadReports?: number;
  snapshot?: WorldSnapshot; onMineMap?: (mine: SilverMine) => void; onExploreLoot?: (item?: ArmyItem) => void;
}) {
  const [section, setSection] = useState<WarRoomSection>(initialSection);
  const [selectedUnit, setSelectedUnit] = useState<WorldUnit | null>(null);
  const [trainingView, setTrainingView] = useState('recruit');
  const [preferredUnit, setPreferredUnit] = useState<WorldUnit | null>(initialUnit ?? null);
  useEffect(() => { setSection(initialSection); setSelectedUnit(null); }, [initialSection, routeSeq, account.player_code]);
  useEffect(() => { if (initialUnit) { setPreferredUnit(initialUnit); setTrainingView('recruit'); } }, [initialUnit, routeSeq, account.player_code]);
  const openSection = (next: WarRoomSection) => { if (next === 'training') setTrainingView('recruit'); setSelectedUnit(null); setSection(next); onSectionChange?.(next); };
  const palette = useCommandPalette();
  const dark = useSkinThemeName() === 'dark';
  const { width } = useWindowDimensions();
  const wide = width >= 700;
  const compact = width < 360;
  const statusNow = useScreenNow(5000) + offset;
  const shielded = Date.parse(account.shield_until) > statusNow;
  const rosterJobs = useMemo(() => armyJobsWithExpeditions(jobs, snapshot?.mining_missions ?? [], statusNow), [jobs, snapshot?.mining_missions, statusNow]);
  const roster = useMemo(() => rosterSummary(account, rosterJobs), [account, rosterJobs]);
  const { projects, deployments, trainings, treatments } = useMemo(() => {
    const groups = { projects: [] as WorldJob[], deployments: [] as WorldJob[], trainings: [] as WorldJob[], treatments: [] as WorldJob[] };
    for (const job of jobs) {
      if (job.kind === 'upgrade') groups.projects.push(job);
      else if (job.kind === 'train') groups.trainings.push(job);
      else if (job.kind === 'heal') groups.treatments.push(job);
      else if (deploymentKinds.has(job.kind)) groups.deployments.push(job);
    }
    return groups;
  }, [jobs]);
  const rank = account.wins >= 50 ? 'Field Marshal' : account.wins >= 20 ? 'Commander' : account.wins >= 5 ? 'Captain' : 'Lieutenant';
  const fieldRoster = roster.ready + roster.deployed + roster.wounded + roster.healing;
  const readiness = fieldRoster ? Math.round(roster.ready / fieldRoster * 100) : 0;
  const nav = sections.map(item => ({ ...item, badge: item.key === 'training' ? trainings.length : item.key === 'medical'
    ? roster.wounded + roster.healing : item.key === 'development' ? projects.length : undefined }));
  const priority = armyPriority(roster, incoming);
  const availableUnits = worldUnitsFor(account);
  const unitOrder = preferredUnit && availableUnits.includes(preferredUnit)
    ? [preferredUnit, ...availableUnits.filter(unit => unit !== preferredUnit)] : [...availableUnits];
  return <View style={s.flex}>
    {section !== 'command' && !selectedUnit && <View style={s.navigation}><CommandTabs tabs={nav} active={section} material="blue" onChange={key => openSection(key as WarRoomSection)} /></View>}
    <ScrollView key={selectedUnit ?? section} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={s.body}>
        {selectedUnit ? <ArmyUnitDetails unit={selectedUnit} account={account} jobs={rosterJobs} busy={busy}
          onBack={() => setSelectedUnit(null)} onTrain={() => { setPreferredUnit(selectedUnit); openSection('training'); }}
          onHeal={() => { setPreferredUnit(selectedUnit); openSection('medical'); }} onDevelop={() => openSection('development')} /> : <>
        {section === 'command' && <>
          {incoming.length > 0 && <><SectionHeading title="Estate operations" icon={<Shield size={17} color={palette.blue} />} />
            {incoming.map(job => <WorldOperation key={job.id} job={job} offset={offset} incoming />)}</>}
          <HomeTroopsBanner enabled={!!snapshot?.home_transfer} onMove={() => openSection('training')} />
          <CommandPanel title="Garrison Overview" headerTone="blue" titleIcon={<Icon3D name="army" material="paper" size={20} flat />}>
          <View style={s.row}><View style={s.flex}><CommandLabel>WORLD {account.world_id} / {rank.toUpperCase()}</CommandLabel>
            <CommandCaption size={11}>{account.player_code} / Estate {account.x}:{account.y}</CommandCaption></View>
            <Status label={shielded ? 'SHIELDED' : account.raids ? 'CONTESTED' : 'PROTECTED'} tone={shielded || !account.raids ? 'good' : 'warn'} /></View>
          <Well contentStyle={[s.readiness, compact && s.readinessCompact]}>
            <View style={s.readinessCopy}><CommandLabel>READY POWER</CommandLabel><CommandValue size={28}>{militaryNumber(account.available_power)}</CommandValue>
              <View style={s.row}><Shield size={14} color={palette.good} /><CommandCaption localize size={11}><LocalizedMessage message="{{count}} living troops" values={{ count: militaryNumber(roster.living) }} /></CommandCaption></View>
              <View style={s.readinessBar}><CommandProgress value={readiness / 100} /><CommandCaption size={10}>{readiness}% of field roster ready</CommandCaption></View>
            </View><View style={[s.baseArt, compact && s.baseArtCompact]}><CommandBase dark={dark} /></View>
          </Well>
          <Metrics>
            <Metric label="TOTAL POWER" value={account.power} />
            <Metric label="READY TROOPS" value={roster.ready} tone="good" /><Metric label="DEPLOYED" value={roster.deployed} />

          </Metrics>
          {trainings.length > 0 && <NextCompletion jobs={trainings} offset={offset} verb="Next batch" />}
          {priority !== 'map' && <CommandButton label={priority === 'incoming' ? 'Review fortifications' : priority === 'medical' ? 'Treat wounded'
            : priority === 'training' ? 'View training queue' : priority === 'recruit' ? 'Recruit troops' : 'Tactical map'}
            disabled={busy} onPress={() => {
              if (priority === 'training') { openSection('training'); setTrainingView('queue'); }
              else if (priority === 'incoming') openSection('development');
              else if (priority === 'medical') openSection('medical');
              else if (priority === 'recruit') openSection('training');
              else onMap();
            }} />}
          <View style={s.actions}>{priority !== 'recruit' && priority !== 'training' &&
            <CommandButton label="Recruit" tone="secondary" style={s.action} onPress={() => openSection('training')} />}
            <CommandButton label="Tactical map" icon={<Map size={16} color="#FFFFFF" />} style={s.action} onPress={onMap} /></View>
          </CommandPanel>
          <SectionHeading title="Active deployments" detail={deployments.length + ' / ' + deploymentSlots(account) + ' formations / 250 troops per formation'} />
          {deployments.length ? deployments.map(job => <WorldOperation key={job.id} job={job} offset={offset} busy={busy} onAction={onAction} />)
            : <EmptyState icon={<Crosshair size={24} color={palette.muted} />} title={t('No active military operations')} detail={t('Raids, exercises and joint operations appear here.')} />}
          {jobs.some(job => job.kind === 'transport') && <><SectionHeading title="Allied support" detail="Your deployed support troops stay outside your home garrison." />
            {jobs.filter(job => job.kind === 'transport').map(job => <WorldOperation key={job.id} job={job} offset={offset} busy={busy} onAction={onAction} />)}</>}
          {!!snapshot?.mining_missions?.length && <><SectionHeading title={t('Active expeditions')} detail={t('Expeditions use separate deployment slots.')} />
            {snapshot.mining_missions.map(mission => <WorldOperation key={mission.id} job={miningJob(mission, statusNow)} offset={offset}
              busy={busy} onAction={onAction} inventory={snapshot.army_inventory} expeditionSpeedups={(account.army_expansion_version??0)>=6}
              expeditionRecall={(account.campaign_version ?? 0) >= 3} />)}</>}
          <ArmyRoster account={account} jobs={rosterJobs} onSelect={setSelectedUnit} />
          {snapshot?.generals?.active&&<CommandCaption>{`${t('Active general')}: ${WORLD_GENERALS[snapshot.generals.active]?.name??''} · ${t('Rank')} ${snapshot.generals.ranks[snapshot.generals.active]??1}`}</CommandCaption>}
          <View style={s.actions}><CommandButton label="Expeditions" style={s.actionThird} onPress={()=>openSection('mines')} /><CommandButton label="Inventory" tone="secondary" style={s.actionThird} onPress={()=>openSection('inventory')} />
            <CommandButton label="Generals" tone="secondary" style={s.actionThird} onPress={()=>openSection('generals')}/></View>
          <View style={s.sectors}>
            <ArmySectionCard title="Barracks" tag="Recruitment" description="Recruit troops and grow your ready force." glyph="helmet" material="blue"
              stats={[{ val: `Lv ${account.barracks_level}`, lbl: 'Barracks', ink: 'primary' },
                { val: `${trainings.length}/${trainingSlots(account)}`, lbl: 'Queues', ink: trainings.length ? 'good' : 'muted' },
                { val: militaryNumber(roster.training), lbl: 'In training', ink: 'primary' }]}
              nextUp={trainings.length ? <NextCompletion jobs={trainings} offset={offset} verb="Next batch" /> : undefined} onPress={() => openSection('training')} />
            <ArmySectionCard title="Field Hospital" tag="Recovery" description="Heal survivors and return them to the garrison." glyph="medal" material="green" badge={roster.wounded}
              stats={[{ val: `Lv ${account.hospital_level}`, lbl: 'Hospital', ink: 'primary' },
                { val: militaryNumber(roster.wounded), lbl: 'Wounded', ink: roster.wounded ? 'warn' : 'good' },
                { val: militaryNumber(roster.healing), lbl: 'In care', ink: 'primary' }]}
              nextUp={treatments.length ? <NextCompletion jobs={treatments} offset={offset} verb="Recovery" /> : undefined} onPress={() => openSection('medical')} />
            <ArmySectionCard title="Facilities & Research" tag="Development" description="Expand your base and improve combat capabilities." glyph="research" material="purple"
              stats={[{ val: `Lv ${account.fort_level}`, lbl: 'Fortress', ink: 'primary' },
                { val: String(account.weapons_level + account.armor_level + account.logistics_level), lbl: 'Research', ink: 'warn' },
                { val: projects.length ? 'Building' : 'Idle', lbl: 'Project', ink: projects.length ? 'good' : 'muted' }]}
              nextUp={projects.length ? <NextCompletion jobs={projects} offset={offset} verb="Project" /> : undefined} onPress={() => openSection('development')} />
            <ArmySectionCard title="Military Treasury" tag="Funding" description="Plan recruitment costs and track battle settlements." glyph="money" material="gold"
              stats={[{ val: militaryNumber(account.credits), lbl: 'War credits', ink: 'money' },
                { val: militaryNumber(account.escrow_credits), lbl: 'In transit', ink: 'primary' }]}
              onPress={() => openSection('treasury')} />
            <ArmySectionCard title="Battle Reports" tag="Dispatches" description="Review raids, defense outcomes and fresh reconnaissance." glyph="ledger" material="red" badge={unreadReports}
              stats={[{ val: String(account.wins), lbl: 'Wins', ink: 'good' }, { val: String(account.losses), lbl: 'Losses', ink: 'primary' },
                { val: String(deployments.length), lbl: 'Deployed', ink: deployments.length ? 'warn' : 'muted' }]} onPress={onReports} />
            {onAlliance && <ArmySectionCard title="Alliance" tag="Members" description="Your alliance: members, help with training, projects, rallies and chat." glyph="crown" material="purple"
              stats={[]} onPress={onAlliance} />}
            {onOperations && <ArmySectionCard title="Joint Operations" tag="Objectives" description="Coordinate your army on shared military objectives." glyph="target" material="teal"
              stats={[]} onPress={onOperations} />}
          </View>
          <SectionHeading title="Garrison" detail={militaryNumber(roster.total) + ' / ' + militaryNumber(roster.capacity) + ' roster capacity'} action="Recruit" onPress={() => openSection('training')} />
          <CommandPanel title="Home Defense" headerTone="blue" titleIcon={<Shield size={18} color="#FFFFFF" />}>
            <CommandCaption size={11}>Defense x{defenseMultiplier(account).toFixed(2)} / {WORLD_TERRAIN[worldTerrain(account.x, account.y)].name} cover x{WORLD_TERRAIN[worldTerrain(account.x, account.y)].defense.toFixed(2)}</CommandCaption>
            <CommandTabs tabs={postures} active={account.defense_posture} disabled={busy} onChange={key => {
              if (!busy && key !== account.defense_posture) void onAction('doctrine', { defense_posture: key }, 'Defensive doctrine updated');
            }} />
            <CommandCaption size={11}>{account.defense_posture === 'fortified' ? '+8% defense / -15% own casualties / -15% enemy casualty pressure'
              : account.defense_posture === 'counterattack' ? '-4% defense / +10% own casualties / +20% enemy casualty pressure' : 'Standard defense and casualty pressure'}</CommandCaption>
            <CommandCaption size={10} ink="muted">Deployed troops cannot defend your estate.</CommandCaption>
            {!!account.supply_convoy_version && <EngagementSwitch label="Accept allied reinforcements"
              detail="One allied formation can support your garrison for 30 minutes and add up to 25% defense."
              value={!!account.accept_reinforcements} busy={busy} onChange={enabled => {
                void onAction('support_orders', { enabled }, 'Allied defense preference updated');
              }} />}
          </CommandPanel>
          <ReserveOrders account={account} busy={busy} onAction={onAction} />
          <CommandPanel title="Rules of Engagement" headerTone="slate">
            <EngagementSwitch label="Friendly exercises" detail="Supplies only / No casualties or loot" value={account.duels} busy={busy}
              onChange={duels => { void onAction('settings', { raids: account.raids, duels }, 'Exercise settings updated'); }} />
            <EngagementSwitch label="Contested raids" detail={account.raids ? 'Troops and military credits at risk' : 'Off / Your estate cannot be raided'} value={account.raids} busy={busy} onChange={onEngagement} />
            <Protection account={account} offset={offset} />
          </CommandPanel>
          <Metrics><Metric label="RAID WINS" value={account.wins} /><Metric label="RAID LOSSES" value={account.losses} />
            <Metric label="ENEMY KILLED" value={account.troops_killed} /><Metric label="OWN LOSSES" value={account.troops_lost} /></Metrics>
        </>}
        {section === 'training' && <>
          <SectionTitle title="Recruitment academy" detail={'Barracks level ' + account.barracks_level + ' / ' + trainings.length + ' of ' + trainingSlots(account) + ' slots occupied'} icon={<Flag size={22} color={palette.blue} />} />
          <Metrics>
            <Metric label="Queues" value={`${trainings.length} / ${trainingSlots(account)}`}
              tone={trainings.length >= trainingSlots(account) ? 'warn' : 'primary'} />
            <Metric label="Roster capacity" value={militaryNumber(roster.total) + ' / ' + militaryNumber(roster.capacity)} />
          </Metrics>
          <CommandProgress value={roster.total / roster.capacity} tone="blue" />
          <HomeTroopTransfer snapshot={snapshot} busy={busy} onAction={onAction} />
          <CommandTabs active={trainingView} onChange={setTrainingView} material="teal" tabs={[
            { key:'recruit', label:'Recruit' }, { key:'queue', label:'Queue', badge:trainings.length },
            ...(account.supply_convoy_version ? [{ key:'logistics', label:'Logistics units' }] : []),
          ]} />
          {trainingView === 'queue' && <>
            {trainings.length ? <>
              <NextCompletion jobs={trainings} offset={offset} verb="Next batch" />
              {trainings.map(job => <WorldOperation key={job.id} job={job} offset={offset} busy={busy} onAction={onAction}
                inventory={snapshot?.army_inventory} cancelTraining={(account.army_expansion_version ?? 0) >= 7} />)}
            </> : <EmptyState icon={<Clock3 size={24} color={palette.muted} />} title="No troops in training"
              detail="Choose a troop type, pick a batch, then train." />}
            <Btn3D label="Recruit" size="sm" material="teal" fullWidth onPress={() => setTrainingView('recruit')} />
          </>}
          {trainingView === 'recruit' && <>
          <SectionHeading title="Unit selection" action="Expand barracks" onPress={() => openSection('development')} />
          <View style={s.row}>
            <View style={s.flex}>
              <CommandCaption localize size={12}>Choose a troop type, pick a batch, then train.</CommandCaption>
              <CommandCaption localize size={11}>Training uses war credits. Your balance refills over time.</CommandCaption>
            </View>
            <Btn3D label="Treasury" material="paper" size="xs" onPress={() => openSection('treasury')} />
          </View>
          {!!account.army_expansion_version && <CommandPanel title="Garrison troops" headerTone="steel" bodyStyle={s.garrisonBody}>{availableUnits.map((unit, index) => {
            const active = unitOrder[0] === unit;
            const locked = account.barracks_level < WORLD_UNIT_UNLOCK[unit];
            return <Pressable key={unit} testID={`recruit-unit-${unit}`} accessibilityRole="button"
              accessibilityLabel={t(WORLD_UNIT_RULES[unit].name)} accessibilityState={{ selected: active }}
              onPress={() => setPreferredUnit(unit)}
              style={({ pressed }) => [s.garrisonRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: palette.border },
                active && { backgroundColor: palette.inset }, pressed && { opacity: .85 }]}>
              <WorldUnitPortrait unit={unit} size={48} />
              <View style={s.flex}>
                <CommandValue localize size={14}>{WORLD_UNIT_RULES[unit].name}</CommandValue>
                <CommandCaption size={11} ink={locked ? 'warn' : 'good'}>{locked
                  ? `${t('Barracks')} ${WORLD_UNIT_UNLOCK[unit]}`
                  : t('Owned: {{v1}}', { v1: militaryNumber(worldUnitCount(account.troops, unit)) })}</CommandCaption>
                <CommandCaption localize size={10} ink="muted" numberOfLines={1}>{MILITARY_UNIT_DETAILS[unit].role}</CommandCaption>
              </View>
              {locked ? <LockKeyhole size={16} color={palette.warn} /> : active ? <Check size={18} color={palette.good} /> : <ChevronRight size={18} color={palette.muted} />}
            </Pressable>;
          })}</CommandPanel>}
          <View style={s.cardGrid}>{(account.army_expansion_version?[unitOrder[0]]:unitOrder).map(unit => <View key={unit} style={account.army_expansion_version?s.fullCard:wide ? s.halfCard : s.fullCard}>
            <RecruitCard unit={unit} account={account} busy={busy} heal={false} queueFull={trainings.length >= trainingSlots(account)}
              capacityLeft={roster.capacity - roster.total} onAction={onAction} onUpgrade={() => openSection('development')} /></View>)}</View>
          </>}
          {trainingView === 'logistics' && !!account.supply_convoy_version && <>
            <SectionHeading title="Logistics units" detail={`${supportRosterUsed(account, rosterJobs)} / ${SUPPORT_CAPACITY} logistics capacity`} action="World Map" onPress={onMap} />
            <CommandCaption localize size={11}>These units carry supplies to allies while your combat troops stay home. Select an allied estate on the World Map to plan a convoy.</CommandCaption>
            {SUPPORT_UNITS.map(unit => <LogisticsRecruitCard key={unit} unit={unit} account={account} jobs={rosterJobs} busy={busy}
              queueFull={trainings.length >= trainingSlots(account)} onAction={onAction} />)}
          </>}
        </>}
        {section==='inventory'&&snapshot&&<ArmyInventory snapshot={snapshot} busy={busy} onAction={onAction} offset={offset} onGenerals={()=>openSection('generals')} onExplore={onExploreLoot ?? (() => openSection('mines'))}/>}
        {section==='generals'&&snapshot&&<ArmyGenerals snapshot={snapshot} busy={busy} onAction={onAction} offset={offset}
          onFindSeals={snapshot.field_loot && onExploreLoot ? () => onExploreLoot('command_seal') : undefined} />}
        {section==='mines'&&snapshot&&<ArmyMines snapshot={snapshot} busy={busy} offset={offset} onViewMap={onMineMap??onMap} onAction={onAction} onFindLoot={onExploreLoot ? () => onExploreLoot() : undefined} />}
        {section === 'development' && <>
          <SectionTitle title="Base development" detail={projects.length + ' / 1 project active / Benefits apply on completion'} icon={<Building2 size={22} color={palette.warn} />} />
          {projects.map(job => <WorldOperation key={job.id} job={job} offset={offset} busy={busy} onAction={onAction} inventory={snapshot?.army_inventory} />)}
          {[false, true].map(research => <React.Fragment key={String(research)}>
            <SectionHeading title={research ? 'Research division' : 'Base infrastructure'} detail={research ? 'Attack, protection & logistics' : 'Recruitment, recovery & fortification'} />
            <View style={s.cardGrid}>{(Object.keys(WORLD_UPGRADES) as WorldUpgrade[]).filter(key => WORLD_UPGRADES[key].research === research)
              .map(key => <View key={key} style={wide ? s.halfCard : s.fullCard}><FacilityCard upgrade={key} account={account} busy={busy}
                occupied={projects.length > 0} onAction={onAction} /></View>)}</View>
          </React.Fragment>)}
        </>}
        {section === 'medical' && <>
          <SectionTitle title="Field hospital" detail={'Hospital level ' + account.hospital_level + ' / ' + treatments.length + ' of ' + healingSlots(account) + ' treatment slots occupied'} icon={<HeartPulse size={22} color={palette.good} />} />
          <Metrics><Metric label="AWAITING CARE" value={roster.wounded} tone={roster.wounded ? 'warn' : 'good'} /><Metric label="IN TREATMENT" value={roster.healing} />
            <Metric label="BEDS OCCUPIED" value={roster.beds + ' / ' + hospitalCapacity(account)} /><Metric label="PERMANENT LOSSES" value={account.troops_lost} /></Metrics>
          <CommandProgress value={roster.beds / hospitalCapacity(account)} tone={roster.beds >= hospitalCapacity(account) ? 'bad' : 'good'} />
          <CommandCaption size={10}>Up to 70% of casualties admitted, specialists first. Overflow is permanently lost; treatment still occupies beds.</CommandCaption>
          {!!treatments.length && <><SectionHeading title="Treatment queue" />{treatments.map(job => <WorldOperation key={job.id} job={job} offset={offset} busy={busy} onAction={onAction} inventory={snapshot?.army_inventory} />)}</>}
          <SectionHeading title="Recovery ward" action="Expand hospital" onPress={() => openSection('development')} />
          <View style={s.cardGrid}>{unitOrder.filter(unit => worldUnitCount(account.wounded,unit) > 0).map(unit => <View key={unit} style={wide ? s.halfCard : s.fullCard}>
            <RecruitCard unit={unit} account={account} busy={busy} heal queueFull={treatments.length >= healingSlots(account)} capacityLeft={100} onAction={onAction} /></View>)}</View>
          {!roster.wounded && <EmptyState icon={<HeartPulse size={30} color={palette.good} />} title={roster.healing ? 'Recovery underway' : 'Garrison in good health'}
            detail={roster.healing ? roster.healing + ' troops receiving treatment.' : 'No troops awaiting care.'} />}
        </>}
        {section === 'treasury' && <>
          <SectionTitle title="Military treasury" detail="Verified war chest / Funded by your businesses" icon={<Wallet size={22} color={palette.warn} />} />
          <Metrics><Metric label="AVAILABLE CREDITS" value={account.credits} tone="good" /><Metric label="LOOT IN TRANSIT" value={account.escrow_credits} />
            <Metric label="SUPPLIES" value={account.supplies} /><Metric label="TOTAL SPENDING" value={account.credits_spent} />
            <Metric label="BATTLE RECEIPTS" value={account.looted_total} /><Metric label="BATTLE LOSSES" value={account.looted_lost} tone="warn" /></Metrics>
          <Well contentStyle={s.funding}>
            <View style={s.flex}><CommandLabel>CREDIT FUNDING</CommandLabel><CommandValue size={15}>+10 / min</CommandValue><CommandCaption size={10}>20,000 cap including transit</CommandCaption></View>
            <View style={s.flex}><CommandLabel>SUPPLY PRODUCTION</CommandLabel><CommandValue size={15}>{account.campaign_version
              ? `+${account.base_supply_per_hour ?? 120} / ${t('hour')}` : '+2 / min'}</CommandValue><CommandCaption size={10}>500 supply cap</CommandCaption></View>
          </Well>
          {!!account.campaign_version && <SupplyBalance account={account} freeFieldDispatch={snapshot?.free_field_dispatch === true} />}
          <BusinessFunding snapshot={snapshot} busy={busy} onAction={onAction} />
          <FieldResupply snapshot={snapshot} busy={busy} onAction={onAction} />
          {!!account.returned_supply_reserve && <Metric label="RETURNED CARGO WAITING FOR SPACE" value={account.returned_supply_reserve} />}
          <SectionHeading title="Recent transactions" />
          {journal.map(entry => <JournalRow key={entry.id} entry={entry} />)}
          {!journal.length && <EmptyState icon={<Wallet size={26} color={palette.muted} />} title="No transfers yet" detail="No military spending or battle transfers recorded." />}
          <View style={[s.section, { borderColor: palette.border }]}><SectionHeading title="Raid settlement" />
            <CommandCaption size={11}>Victory: up to 500 credits or 8% of the defender's treasury, limited by survivors and carrying stance. Loot clears on return.</CommandCaption>
            <CommandCaption localize size={11}>{snapshot?.free_field_dispatch
              ? 'A defeat can cost up to 4% of your war credits, capped at 250.'
              : "Defeat: up to 250 credits or 4% of the attacker's available treasury paid to the defender, plus mobilization costs."}</CommandCaption>
          </View>
        </>}
        </>}
      </View>
    </ScrollView>
  </View>;
});

function NextCompletion({ jobs, offset, verb }: { jobs: WorldJob[]; offset: number; verb: string }) {
  const now = useScreenNow(1_000) + offset;
  const deadlines = jobs.map(job => Date.parse(job.due_at)).filter(Number.isFinite);
  const seconds = deadlines.length ? Math.max(0, (Math.min(...deadlines) - now) / 1000) : 0;
  return <CommandCaption size={12} ink="good">{seconds ? `${verb} in ${militaryTime(seconds)}` : 'Awaiting completion'}</CommandCaption>;
}

function SectionTitle({ icon, title, detail }: { icon: React.ReactNode; title: string; detail: string }) {
  return <View style={s.row}>{icon}<View style={s.flex}><CommandTitle size={18}>{title}</CommandTitle><CommandCaption size={12}>{detail}</CommandCaption></View></View>;
}
function SectionHeading({ title, detail, icon, action, onPress }: { title: string; detail?: string; icon?: React.ReactNode; action?: string; onPress?: () => void }) {
  const palette = useCommandPalette();
  return <View style={s.sectionHeading}>{icon}<View style={s.flex}><CommandTitle size={15}>{title}</CommandTitle>{!!detail && <CommandCaption size={10}>{detail}</CommandCaption>}</View>
    {!!action && onPress && <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={action} style={s.textAction}>
      <CommandCaption size={11} ink="good">{action}</CommandCaption><ChevronRight size={14} color={palette.good} /></Pressable>}</View>;
}
/** KPI numbers as recessed strips of at most three cells (four become two rows of two). */
function Metrics({ children }: { children: React.ReactNode }) {
  const items = React.Children.toArray(children).filter(Boolean);
  const per = items.length === 4 ? 2 : 3, rows: React.ReactNode[][] = [];
  for (let i = 0; i < items.length; i += per) rows.push(items.slice(i, i + per));
  return <View style={s.metrics}>{rows.map((row, i) => <StatStrip key={i}>{row}</StatStrip>)}</View>;
}
function Metric({ label, value, tone = 'primary' }: { label: string; value: number | string; tone?: 'primary' | 'good' | 'warn' }) {
  return <View style={statCellStyle}><CommandValue size={17} ink={tone} numberOfLines={1} adjustsFontSizeToFit>{typeof value === 'number' ? militaryNumber(value) : value}</CommandValue><CommandLabel size={9} align="center" numberOfLines={2}>{label}</CommandLabel></View>;
}
function SupplyBalance({ account, freeFieldDispatch }: { account: WorldAccount; freeFieldDispatch: boolean }) {
  const verified = account.business_supply_per_hour ?? 0;
  const upkeep = account.upkeep_per_hour ?? 0;
  const net = netMilitarySupplies(account);
  const runout = net < 0 ? militaryTime(account.supplies * 3600 / -net) : null;
  const rate = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 1 });
  return <CommandPanel title="Supply balance" headerTone={net < 0 ? 'gold' : 'teal'}>
    <Metrics>
      <Metric label="VERIFIED BUSINESS / HOUR" value={`${verified > 0 ? '+' : ''}${rate(verified)}`} />
      <Metric label="TROOP UPKEEP / HOUR" value={`${upkeep > 0 ? '−' : ''}${rate(upkeep)}`} />
      <Metric label="NET SUPPLIES / HOUR" value={`${net > 0 ? '+' : net < 0 ? '−' : ''}${rate(Math.abs(net))}`} tone={net < 0 ? 'warn' : 'good'} />
    </Metrics>
    {net < 0 && <CommandCaption size={11} ink="warn">{account.supplies > 0 ? `${t('Estimated time to empty')} · ${runout}` : t('Supply stockpile empty')}</CommandCaption>}
    <CommandCaption localize size={11}>{freeFieldDispatch
      ? 'Supplies support troop upkeep, scouting and alliance convoys.'
      : 'Verified properties and unassigned fleets produce supplies. Troops stay on your roster if supplies run out. New missions still need travel supplies.'}</CommandCaption>
  </CommandPanel>;
}
function Status({ label, tone = 'good' }: { label: string; tone?: 'good' | 'warn' | 'muted' }) {
  return <Surface3D material={tone === 'good' ? 'green' : tone === 'warn' ? 'gold' : 'slate'} radius={8} depth={2} stroke={1.5}
    style={s.status} contentStyle={s.statusBody}><CommandLabel localize ink="primary">{label}</CommandLabel></Surface3D>;
}
function EmptyState({ icon, title, detail }: { icon: React.ReactNode; title: string; detail: string }) {
  return <View style={s.empty}>{icon}<View style={s.flex}><CommandTitle size={14}>{title}</CommandTitle><CommandCaption size={11}>{detail}</CommandCaption></View></View>;
}
function EngagementSwitch({ label, detail, value, busy, onChange }: { label: string; detail: string; value: boolean; busy: boolean; onChange: (v: boolean) => void }) {
  const palette = useCommandPalette();
  return <View style={s.switchRow}><View style={s.flex}><CommandValue size={13}>{label}</CommandValue><CommandCaption size={10}>{detail}</CommandCaption></View>
    <Switch accessibilityLabel={label} value={value} disabled={busy} onValueChange={onChange} trackColor={{ false: palette.track, true: '#247B59' }} thumbColor="#FFFFFF" /></View>;
}
function Protection({ account, offset }: { account: WorldAccount; offset: number }) {
  const palette = useCommandPalette();
  const now = useScreenNow(10_000) + offset;
  const shield = Math.max(0, (Date.parse(account.shield_until) - now) / 1000);
  const lock = Math.max(0, (Date.parse(account.raid_lock_until) - now) / 1000);
  return <View style={s.stack}>
    {shield > 0 && <View style={s.row}><Shield size={13} color={palette.good} /><CommandCaption size={11} ink="good">Protection shield / {militaryTime(shield)}</CommandCaption></View>}
    {account.raids && <CommandCaption size={10} ink="warn">{lock > 0 ? 'Raid commitment / ' + militaryTime(lock) + ' remaining' : 'Commitment ended / Active raids must return before leaving'}</CommandCaption>}
  </View>;
}
/**
 * Train / treat one unit (DoA troop sheet): the unit's portrait and owned
 * count, a stats grid, a quantity slider with batch presets, a requirements
 * table (what it needs vs what you have, each ticked or crossed) and the
 * Train button with the time it takes.
 */
const RecruitCard = memo(function RecruitCard({ unit, account, busy, heal, queueFull, capacityLeft, onAction, onUpgrade }: {
  unit: WorldUnit; account: WorldAccount; busy: boolean; heal: boolean; queueFull: boolean; capacityLeft: number; onAction: MilitaryAction; onUpgrade?: () => void;
}) {
  const palette = useCommandPalette();
  const [quantity, setQuantity] = useState(account.army_expansion_version&&!heal?25:5);
  const affordable = affordableTroopCount(account, unit, heal);
  const waiting = worldUnitCount(account.wounded,unit);
  const batchCap = heal ? 100 : trainingBatchLimit(account);
  const max = Math.max(0, Math.min(batchCap, heal ? waiting : capacityLeft, affordable));
  const count = Math.min(quantity, max);
  const quote = trainingQuote(account, unit, count, heal);
  const locked = !heal && account.barracks_level < WORLD_UNIT_UNLOCK[unit];
  const reason = locked ? !account.army_expansion_version ? 'Barracks level ' + WORLD_UNIT_UNLOCK[unit] + ' required'
    : t('Unlocks at Barracks L{{v1}}', { v1: WORLD_UNIT_UNLOCK[unit] }) : queueFull ? 'All facility slots occupied'
    : max === 0 ? heal && waiting <= 0 ? 'No troops awaiting care' : !heal && capacityLeft <= 0 ? 'Roster capacity reached' : 'Not enough military credits' : count === 0 ? 'Select a troop quantity'
      : account.credits < quote.credits ? militaryNumber(quote.credits - account.credits) + ' more credits needed' : null;
  const stats = WORLD_COMBAT_STATS[unit];
  const owned = worldUnitCount(account.troops, unit);
  const name = WORLD_UNIT_RULES[unit].name;
  const statCells: [string, string | number][] = heal ? [['Awaiting care', waiting], ['Health', stats.health]] : [
    ...(unit !== 'spy' ? [['Attack', stats.attack], ['Defense', stats.defense]] as [string, number][] : []),
    ['Health', stats.health], ['Power', WORLD_UNIT_RULES[unit].power],
    ...((account.army_expansion_version ?? 0) >= 5 ? [['Speed', `${WORLD_UNIT_SPEED[unit]}%`]] as [string, string][] : []),
    ['Load', MILITARY_UNIT_DETAILS[unit].carry],
  ];
  const requirements: { label: string; need: string; have: string; ok: boolean }[] = [
    ...(!heal ? [{ label: 'Barracks level', need: String(WORLD_UNIT_UNLOCK[unit]), have: String(account.barracks_level), ok: !locked }] : []),
    { label: 'War credits', need: militaryNumber(quote.credits), have: militaryNumber(account.credits), ok: account.credits >= quote.credits },
    heal ? { label: 'Patients', need: militaryNumber(count), have: militaryNumber(waiting), ok: waiting >= count }
      : { label: 'Roster space', need: militaryNumber(count), have: militaryNumber(Math.max(0, capacityLeft)), ok: capacityLeft >= count },
    { label: heal ? 'Treatment slot' : 'Training slot', need: '1', have: queueFull ? '0' : '1', ok: !queueFull },
  ];
  const presets = account.army_expansion_version&&!heal?[25,100,500]:[5,25,100];
  const off = busy || locked;
  return <CommandPanel headerTone={heal ? 'green' : locked ? 'slate' : UNIT_MATERIAL[unit]}>
    <View style={s.row} testID={`barracks-unit-${unit}`}>
      <WorldUnitPortrait unit={unit} size={64} />
      <View style={s.flex}>
        <CommandValue localize size={17}>{name}</CommandValue>
        <CommandCaption size={11} ink="good">{heal ? t('{{v1}} awaiting care', { v1: militaryNumber(waiting) }) : t('Owned: {{v1}}', { v1: militaryNumber(owned) })}</CommandCaption>
        <CommandCaption localize size={10} ink="muted">{MILITARY_UNIT_DETAILS[unit].role}</CommandCaption>
        {!heal && <CommandCaption localize size={10} ink="muted">{MILITARY_UNIT_DETAILS[unit].counter}</CommandCaption>}
      </View>
      {locked && <LockKeyhole size={18} color={palette.muted} />}
    </View>
    <View style={[s.statGrid, { borderColor: palette.border }]}>
      {statCells.map(([label, value]) => <View key={label} style={[s.statCell, { borderColor: palette.border }]}>
        <CommandCaption localize size={10}>{label}</CommandCaption>
        <CommandValue size={13}>{typeof value === 'number' ? militaryNumber(value) : value}</CommandValue>
      </View>)}
    </View>
    <View style={s.quantityHead}><CommandLabel>{heal ? 'PATIENTS' : 'RECRUITMENT SIZE'}</CommandLabel>
      <CommandCaption size={10}>Up to {max} this batch</CommandCaption></View>
    <TroopSlider value={count} max={max} onChange={setQuantity} disabled={off} label={t(name) + ' ' + t('quantity')} />
    <View style={s.presets}>{presets.map(n => <Btn3D key={n} accessibilityLabel={`${t('Select')} ${n} ${t(name)}`}
      label={String(n)} size="xs" material={off || max < n ? 'dim' : count === n ? 'green' : 'blue'} disabled={off || max < n} onPress={() => setQuantity(n)} />)}
      <Btn3D label="Max" accessibilityLabel="Max" size="xs" material={off || !max ? 'dim' : count === max ? 'green' : 'blue'} disabled={off || !max} onPress={()=>setQuantity(max)}/></View>
    <View style={[s.reqTable, { borderColor: palette.border }]}>
      <View style={[s.reqRow, s.reqHead, { borderColor: palette.border, backgroundColor: palette.inset }]}>
        <CommandLabel style={s.reqType}>Type</CommandLabel><CommandLabel style={s.reqCell}>Required</CommandLabel><CommandLabel style={s.reqCell}>You own</CommandLabel>
      </View>
      {requirements.map(r => <View key={r.label} style={[s.reqRow, { borderColor: palette.border }]}>
        <CommandCaption localize size={11} style={s.reqType}>{r.label}</CommandCaption>
        <CommandValue size={12} style={s.reqCell}>{r.need}</CommandValue>
        <View style={[s.reqCell, s.reqHave]}>
          <CommandValue size={12} ink={r.ok ? 'good' : 'bad'}>{r.have}</CommandValue>
          {r.ok ? <Check size={13} color={palette.good} /> : <X size={13} color={palette.bad} />}
        </View>
      </View>)}
    </View>
    {!heal && !!account.campaign_version && count > 0 && <CommandCaption size={11}><LocalizedMessage
      message="+{{v1}} supplies/hour after training" values={{ v1: (count * 0.12).toLocaleString(undefined, { maximumFractionDigits: 2 }) }} /></CommandCaption>}
    {!!reason && <CommandCaption size={10} ink={locked || max === 0 ? 'muted' : 'warn'}>{reason}</CommandCaption>}
    <View style={s.trainFooter}>
      <View style={s.trainTime}>
        <Clock3 size={14} color={palette.muted} /><CommandValue size={14}>{militaryTime(quote.seconds)}</CommandValue>
        {!heal && count > 0 && <CommandCaption size={11} ink="good">{`+${militaryNumber(quote.power)} ${t('power')}`}</CommandCaption>}
      </View>
      <View style={s.trainButton}>
        {locked && onUpgrade ? <CommandButton label="Expand barracks" disabled={busy} onPress={onUpgrade} /> : <CommandButton label={locked ? 'Unit locked' : heal ? 'Begin treatment' : account.army_expansion_version?t('Train {{count}} troops',{count}):'Recruit troops'} disabled={busy || !!reason}
          icon={locked ? <LockKeyhole size={15} color="#FFFFFF" /> : heal ? <HeartPulse size={15} color="#FFFFFF" /> : <Plus size={15} color="#FFFFFF" />}
          onPress={() => { void onAction(heal ? 'heal' : 'train', { unit, count }, heal ? 'Treatment started' : 'Training started'); }} />}
      </View>
    </View>
  </CommandPanel>;
});
const FacilityCard = memo(function FacilityCard({ upgrade, account, busy, occupied, onAction }: {
  upgrade: WorldUpgrade; account: WorldAccount; busy: boolean; occupied: boolean; onAction: MilitaryAction;
}) {
  const palette = useCommandPalette();
  const rule = WORLD_UPGRADES[upgrade]; const quote = upgradeQuote(account, upgrade); const done = quote.level >= 5;
  const impact = upgradeImpact(account, upgrade);
  const reason = quote.locked ? 'Barracks level 2 required' : occupied ? 'Development slot occupied'
    : account.credits < quote.credits ? militaryNumber(quote.credits - account.credits) + ' more credits needed' : null;
  const accent = rule.research ? palette.warn : palette.blue;
  return <CommandPanel title={rule.name} headerTone={rule.research ? 'gold' : 'blue'}>
    <View style={s.row}><Slot3D size={48} material={rule.research ? 'purple' : upgrade === 'hospital' ? 'green' : 'blue'}
      icon={<Icon3D name={rule.research ? 'research' : upgrade === 'hospital' ? 'medal' : upgrade === 'barracks' ? 'helmet' : 'shield'}
        size={26} material={glyphOn(rule.research ? 'purple' : upgrade === 'hospital' ? 'green' : 'blue')} />} />
      <View style={s.flex}><CommandValue size={15}>Level {quote.level} / 5</CommandValue></View>
      {done && <Check size={18} color={palette.good} />}</View>
    <CommandCaption size={11}>{rule.benefit}</CommandCaption>
    <CommandCaption localize size={11}>{impact.label}</CommandCaption>
    <View style={s.row}><CommandValue size={17}>{impact.current}</CommandValue>
      {!done && <><ArrowRight size={16} color={palette.soft} /><CommandValue size={17} ink="good">{impact.next}</CommandValue></>}
    </View>
    <View style={s.levels}>{[1, 2, 3, 4, 5].map(level => <View key={level} style={[s.level, { backgroundColor: level <= quote.level ? accent : palette.track }]} />)}</View>
    {!done && <><View style={s.row}><Wallet size={13} color={palette.muted} /><CommandValue size={13}>{militaryNumber(quote.credits)}</CommandValue>
      <View style={s.flex} /><Clock3 size={13} color={palette.muted} /><CommandCaption size={11}>{militaryTime(quote.seconds)}</CommandCaption></View>
      {!!reason && <CommandCaption size={10} ink="warn">{reason}</CommandCaption>}</>}
    <CommandButton label={done ? 'Fully developed' : 'Upgrade to level ' + quote.next} tone={rule.research ? 'gold' : 'primary'}
      icon={done ? <Check size={15} color="#FFFFFF" /> : <ArrowRight size={15} color="#FFFFFF" />} disabled={busy || done || !!reason}
      onPress={() => { void onAction('upgrade', { upgrade_key: upgrade }, rule.name + ' project started'); }} />
  </CommandPanel>;
});
export const WorldOperation = memo(function WorldOperation({ job, offset, incoming = false, busy = false, onAction, inventory, expeditionSpeedups = false, cancelTraining = false, expeditionRecall = false }: {
  job: WorldJob; offset: number; incoming?: boolean; busy?: boolean; onAction?: MilitaryAction; inventory?: ArmyInventoryState;
  expeditionSpeedups?: boolean; cancelTraining?: boolean; expeditionRecall?: boolean;
}) {
  const [confirmRecall, setConfirmRecall] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [speedOpen, setSpeedOpen] = useState(false);
  const palette = useCommandPalette();
  const now = useScreenNow(1_000) + offset;
  const due = Date.parse(job.due_at); const started = Date.parse(job.started_at);
  const left = Number.isFinite(due) ? Math.max(0, (due - now) / 1000) : 0;
  const duration = Number.isFinite(due - started) ? Math.max(1, due - started) : 1;
  const stationed = job.status === 'outbound' && !!job.stationed_at;
  const operation = job.kind === 'spy' ? 'Reconnaissance' : job.kind === 'duel' ? 'Exercise' : job.kind === 'objective' ? 'Joint operation'
    : job.kind === 'transport' ? job.reinforcement ? 'Reinforcements' : 'Supply convoy' : 'Raid';
  const title = stationed ? 'Allied troops stationed' : incoming ? 'Incoming ' + operation.toLowerCase() : job.kind === 'upgrade' ? (WORLD_UPGRADES[job.upgrade_key!]?.name ?? 'Development') + ' / L' + job.upgrade_level
    : job.kind === 'train' ? 'Training in progress' : job.kind === 'heal' ? 'Treatment in progress' : job.kind==='mine'?job.mining_phase??'Mining silver':job.status === 'returning' ? 'Returning home' : operation;
  return <CommandPanel style={s.operation}>
    <View style={s.row}>{job.kind === 'upgrade' ? <Crosshair size={17} color={palette.warn} /> : job.kind === 'spy' ? <Eye size={17} color={palette.blue} />
      : job.kind === 'heal' ? <HeartPulse size={17} color={palette.good} /> : job.kind === 'train' ? <Flag size={17} color={palette.blue} />
        : job.kind === 'transport' ? <Package size={17} color={palette.good} /> : <Swords size={17} color={palette.bad} />}
      <View style={s.flex}><CommandValue localize size={12}>{title}</CommandValue><CommandCaption size={10}>{job.support_unit ?
        `${job.count} ${t(SUPPORT_RULES[job.support_unit].name)}` : job.unit ? job.count + ' ' + WORLD_UNIT_RULES[job.unit].name : job.target_name}</CommandCaption></View>
      <View style={s.timer}><Clock3 size={11} color={palette.muted} /><CommandValue size={11}>{left ? militaryTime(left) : 'Resolving...'}</CommandValue></View></View>
    <CommandProgress value={stationed ? left / 1800 : 1 - left * 1000 / duration}
      tone={job.kind === 'raid' || (incoming && job.kind !== 'transport') ? 'bad' : job.kind === 'train' ? 'blue' : 'good'} height={4} />
    {!incoming && onAction && inventory && left>0 && ((job.status==='outbound' && ['train','heal','upgrade'].includes(job.kind)) || (expeditionSpeedups && job.kind==='mine')) && <>
      <CommandButton label="Use speed-up" tone="secondary" disabled={busy || !(['speed_1m','speed_5m','speed_15m','speed_60m'] as ArmyItem[]).some(id=>(inventory.items[id]??0)>0)} onPress={()=>setSpeedOpen(true)} />
      {speedOpen && <Modal3D visible title="Use speed-up" onClose={()=>{if(!busy)setSpeedOpen(false);}} scrollable>
        <CommandCaption localize>Choose a speed-up for this job. One item will be used.</CommandCaption>
        {job.kind==='mine'&&<CommandCaption localize size={11}>Only the current phase is shortened. Unused time does not carry over.</CommandCaption>}
        {(['speed_1m','speed_5m','speed_15m','speed_60m'] as ArmyItem[]).filter(id=>(inventory.items[id]??0)>0).map(id=><Btn3D key={id} label={ARMY_ITEMS[id].name} sublabel={`${inventory.items[id]} × · ${t('Remaining')}: ${militaryTime(Math.max(0,left-ARMY_ITEMS[id].seconds))}`} material="teal" fullWidth disabled={busy||left<=0} onPress={()=>{void onAction('use_item',{item_id:id,job_id:job.id},'Item used').then(ok=>{if(ok)setSpeedOpen(false);});}} />)}
      </Modal3D>}
    </>}
    {job.general_id&&WORLD_GENERALS[job.general_id]&&<CommandCaption size={10}>{`${WORLD_GENERALS[job.general_id].name} · ${t('Rank')} ${job.general_rank??1}`}</CommandCaption>}
    {!incoming && onAction && cancelTraining && job.kind==='train' && job.status==='outbound' && left>0 && <>
      {confirmCancel && <CommandCaption localize size={10} ink="warn">Cancel this batch? Up to 50% of its credit cost is refunded, subject to treasury space. No troops will graduate.</CommandCaption>}
      <CommandButton label={confirmCancel?'Confirm cancellation':'Cancel training'} tone="secondary" disabled={busy} onPress={()=>{
        if (!confirmCancel) setConfirmCancel(true);
        else void onAction('cancel_training',{job_id:job.id},'Training cancelled').then(ok=>{if(ok)setConfirmCancel(false);});
      }} />
      {confirmCancel && <CommandButton label="Keep training" tone="secondary" disabled={busy} onPress={()=>setConfirmCancel(false)} />}
    </>}
    {!incoming && deploymentKinds.has(job.kind) && <CommandCaption size={10}>{worldArmyCount(job.army)} troops{job.kind !== 'spy'&&job.kind!=='mine' ? ' / ' + (job.stance ?? 'balanced') + ' / attack x' + (job.attack_multiplier ?? 1).toFixed(2) : ''}</CommandCaption>}
    {!!job.loot_credits && <CommandCaption size={10} ink="good">{militaryNumber(job.loot_credits)} credits in transit</CommandCaption>}
    {job.kind === 'mine' && !!supportCount(job.support_escort) && <CommandCaption size={10}>
      <LocalizedMessage message="{{v1}} cargo units deployed" values={{v1: supportCount(job.support_escort)}} /></CommandCaption>}
    {!incoming && expeditionRecall && onAction && <ExpeditionRecall job={job} busy={busy} now={now} offset={offset} onAction={onAction} />}
    {job.kind === 'transport' && <>
      {!!job.cargo_supplies && <CommandCaption size={10} ink="good">{militaryNumber(job.cargo_supplies)} {t('supplies in transit')}</CommandCaption>}
      {!incoming && <CommandCaption size={10}>{worldArmyCount(job.army) + supportCount(job.support_escort)} {t(job.reinforcement ? 'Supporting troops' : 'Escort')}</CommandCaption>}
    </>}
    {!incoming && onAction && ['raid', 'duel', 'spy', 'transport'].includes(job.kind) && job.status === 'outbound' && left > 0 && <>
      {confirmRecall && <CommandCaption localize size={10} ink="warn">{job.kind === 'transport'
        ? 'Recall this formation? Your troops and remaining cargo return. Travel supplies have been spent.'
        : 'Withdraw before contact? Troops travel home; credits and supplies are not refunded.'}</CommandCaption>}
      <CommandButton label={confirmRecall ? 'Confirm withdrawal' : 'Recall formation'} tone="secondary" disabled={busy}
        onPress={() => { if (!confirmRecall) setConfirmRecall(true); else void onAction(job.kind === 'transport' ? 'support_orders' : 'recall', { job_id: job.id }, 'Formation returning').then(ok => { if (ok) setConfirmRecall(false); }); }} />
      {confirmRecall && <CommandButton label={stationed ? 'Stay stationed' : 'Keep marching'} tone="secondary" disabled={busy} onPress={() => setConfirmRecall(false)} />}
    </>}
  </CommandPanel>;
});
function LogisticsRecruitCard({ unit, account, jobs, busy, queueFull, onAction }: {
  unit: SupportUnit; account: WorldAccount; jobs: WorldJob[]; busy: boolean; queueFull: boolean; onAction: MilitaryAction;
}) {
  const palette = useCommandPalette();
  const [quantity, setQuantity] = useState(1);
  const rule = SUPPORT_RULES[unit];
  const capacity = SUPPORT_CAPACITY - supportRosterUsed(account, jobs);
  const limit = Math.max(0, Math.min(SUPPORT_BATCH_LIMIT, capacity, Math.floor(account.credits / rule.credits)));
  const count = Math.min(quantity, limit);
  const quote = logisticsTrainingQuote(account, unit, count);
  const ready = account.logistics_roster?.[unit] ?? 0;
  const training = jobs.reduce((sum, job) => sum + (job.support_unit === unit ? job.count ?? 0 : 0), 0);
  const deployed = jobs.reduce((sum, job) => sum + (job.support_escort?.[unit] ?? 0), 0);
  const locked = account.barracks_level < rule.barracks || account.logistics_level < rule.logistics;
  return <CommandPanel>
    <ShowcaseCard title={rule.name} compact subtitle={unit === 'cargo_carrier' ? 'Heavy convoy transport' : 'Fast supply escort'}
      art={unit === 'cargo_carrier' ? <Truck size={54} color="#E6CD89" /> : <Package size={48} color="#E6CD89" />}
      testID={`logistics-card-${unit}`} />
    <Metrics><Metric label="READY" value={ready} /><Metric label="TRAINING" value={training} /><Metric label="DEPLOYED" value={deployed} /></Metrics>
    <CommandCaption size={11}>{t('Carry')} {rule.carry} · {t('March speed')} {rule.speed}%</CommandCaption>
    {locked ? <CommandCaption size={11} ink="warn">{t('Barracks')} {rule.barracks} · {t('Military Logistics')} {rule.logistics}</CommandCaption> : <>
      <View style={s.row}><View style={s.flex}><CommandCaption size={11}>{militaryNumber(quote.credits)} {t('War credits')} · {count ? militaryTime(quote.seconds) : '—'}</CommandCaption></View>
        <WorldQuantity label={rule.name + ' quantity'} max={limit} value={count} onChange={setQuantity} /></View>
      {queueFull && <CommandCaption localize size={11} ink="warn">All training slots are occupied.</CommandCaption>}
      {capacity <= 0 && <CommandCaption localize size={11} ink="warn">Logistics roster is full.</CommandCaption>}
      {capacity > 0 && !limit && <CommandCaption localize size={11} ink="warn">You need more war credits to train this unit.</CommandCaption>}
      <CommandButton label="Train logistics units" disabled={busy || queueFull || count < 1}
        onPress={() => { void onAction('train_support', { unit, count }, 'Logistics training started'); }} />
    </>}
  </CommandPanel>;
}
function ReserveOrders({ account, busy, onAction }: { account: WorldAccount; busy: boolean; onAction: MilitaryAction }) {
  // The world command currently accepts at most 2,000 reserved troops per type.
  const reserveLimit = 2000;
  const [reserve, setReserve] = useState<WorldArmy>(account.defense_reserve ?? emptyWorldArmy());
  useEffect(() => { setReserve(account.defense_reserve ?? emptyWorldArmy()); }, [account.defense_reserve]);
  const units = worldUnitsFor(account);
  const changed = units.some(u => worldUnitCount(reserve,u) !== (account.defense_reserve?.[u] ?? 0));
  return <CommandPanel title="Home reserve orders" headerTone="teal">
    <CommandCaption size={11}>Minimum ready troops kept at home. Reserves remain available for defense; casualties can leave the garrison below its order.</CommandCaption>
    <CommandCaption localize size={10}>Reserve orders are limited to 2,000 troops per type.</CommandCaption>
    {units.map(unit => <View style={s.row} key={unit}><View style={s.flex}><CommandValue size={12}>{WORLD_UNIT_RULES[unit].name}</CommandValue>
      <CommandCaption size={10}>{worldUnitCount(account.troops,unit)} ready / {account.defense_reserve?.[unit] ?? 0} reserved</CommandCaption></View>
      <WorldQuantity value={worldUnitCount(reserve,unit)} max={reserveLimit} label={`${unit} home reserve`} onChange={n => setReserve(r => ({ ...r, [unit]: n }))} /></View>)}
    <View style={s.actions}>{[0, 25, 50].map(percent => <Btn3D key={percent} size="sm" material="steel" label={percent ? `${percent}% of ready` : 'Release reserves'} disabled={busy}
      onPress={() => setReserve(Object.fromEntries(units.map(u => [u, Math.min(reserveLimit, Math.ceil(worldUnitCount(account.troops,u) * percent / 100))])) as WorldArmy)} />)}</View>
    <CommandButton label="Save reserve orders" disabled={busy || !changed} onPress={() => { void onAction('reserve', { army: reserve }, 'Home reserves updated'); }} />
  </CommandPanel>;
}
const JournalRow = memo(function JournalRow({ entry }: { entry: WorldJournalEntry }) {
  const palette = useCommandPalette(); const gain = entry.credits_delta > 0;
  const name = entry.kind.startsWith('upgrade_') ? WORLD_UPGRADES[entry.kind.slice(8) as WorldUpgrade]?.name ?? 'Military development' : journalNames[entry.kind] ?? entry.kind;
  return <View style={[s.journal, { borderColor: palette.border }]}>
    <View style={[s.journalIcon, { backgroundColor: palette.inset }]}>{gain ? <ArrowDownLeft size={16} color={palette.good} /> : <ArrowUpRight size={16} color={palette.soft} />}</View>
    <View style={s.flex}><CommandValue size={12}>{name}</CommandValue><CommandCaption size={9}>{new Date(entry.created_at).toLocaleString()}</CommandCaption></View>
    <View style={s.alignEnd}>{entry.credits_delta !== 0 && <CommandValue size={13} ink={gain ? 'good' : 'primary'}>{gain ? '+' : ''}{militaryNumber(entry.credits_delta)}</CommandValue>}
      {entry.supplies_delta !== 0 && <CommandCaption size={9}>{entry.supplies_delta > 0 ? '+' : ''}{entry.supplies_delta} supplies</CommandCaption>}</View>
  </View>;
});
const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 }, navigation: { paddingTop: 6, paddingHorizontal: 14 }, content: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 36 }, body: { width: '100%', maxWidth: 760, alignSelf: 'center', gap: 12 },
  sectors: { gap: 12, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 }, stack: { gap: 5 }, section: { paddingTop: 18, marginTop: 4, borderTopWidth: 1, gap: 12 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 6 }, textAction: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 36, maxWidth: '46%' },
  readiness: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 10 }, readinessCopy: { flex: 1, minWidth: 0, alignSelf: 'stretch', justifyContent: 'center', gap: 5 },
  readinessCompact: { flexDirection: 'column', gap: 12 }, baseArtCompact: { width: '100%', maxWidth: 190, minWidth: 0 },
  readinessBar: { maxWidth: 250, gap: 5, paddingTop: 4 }, baseArt: { width: '48%', maxWidth: 260, minWidth: 120 },
  metrics: { gap: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, action: { flexGrow: 1, flexBasis: 130 }, actionThird: { flexGrow: 1, flexBasis: 90 },
  unitGrid: { flexDirection: 'row', paddingVertical: 12 }, unitSummary: { flex: 1, minWidth: 0, alignItems: 'center', gap: 5 },
  cardGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }, halfCard: { width: '48%', flexGrow: 1, minWidth: 280 }, fullCard: { width: '100%' },
  status: { maxWidth: '42%' }, statusBody: { paddingHorizontal: 8, paddingVertical: 6 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54 },
  recruitUnit: { width: '48%', minHeight: 84, padding: 7, gap: 7, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 11 },
  unitStatus: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  garrisonBody: { padding: 0 },
  garrisonRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8, minHeight: 64 },
  quantityRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 12, borderTopWidth: 1 },
  presets: { flexDirection: 'row', justifyContent: 'flex-end', gap: 6 },
  quote: { flexDirection: 'row', gap: 8, padding: 10 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', borderWidth: 1, borderRadius: 10, overflow: 'hidden' },
  statCell: { width: '50%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth, borderEndWidth: StyleSheet.hairlineWidth },
  quantityHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  reqTable: { borderWidth: 1, borderRadius: 10, overflow: 'hidden' },
  reqRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  reqHead: { paddingVertical: 5 },
  reqType: { flex: 1.3, minWidth: 0 }, reqCell: { flex: 1, minWidth: 0, textAlign: 'right' },
  reqHave: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  trainFooter: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  trainTime: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 },
  trainButton: { flex: 1, minWidth: 150 },
  levels: { flexDirection: 'row', gap: 5 }, level: { flex: 1, height: 5, borderRadius: 2 }, operation: { marginBottom: 2 },
  timer: { flexDirection: 'row', gap: 4, alignItems: 'center', minWidth: 72, maxWidth: '35%', justifyContent: 'flex-end' },
  empty: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 22, paddingHorizontal: 4 },
  funding: { flexDirection: 'row', padding: 14, gap: 16 }, journal: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  journalIcon: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 5 }, alignEnd: { alignItems: 'flex-end', gap: 3, maxWidth: '35%' },
});

/** One online army: troops still sitting in the retired home army are moved over here (World › Recruit). */
function HomeTroopsBanner({ enabled, onMove }: { enabled: boolean; onMove: () => void }) {
  const left = useGameStore(s => TRANSFERABLE.reduce((n, e) => n + Math.max(0, Math.floor(s.troops?.[e.home] ?? 0)), 0));
  if (!enabled || left <= 0) return null;
  return <CommandPanel title="Troops waiting to join" headerTone="gold" titleIcon={<Icon3D name="army" material="paper" size={18} flat />}>
    <CommandCaption size={12}>{t('{{v1}} troops from your old home army can join this army. Move them from Recruit (up to {{v2}} a day).', { v1: militaryNumber(left), v2: TRANSFER_DAILY })}</CommandCaption>
    <CommandButton label="Move troops" onPress={onMove} />
  </CommandPanel>;
}
