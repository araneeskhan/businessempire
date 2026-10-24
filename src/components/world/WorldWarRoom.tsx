import React, { memo, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View, useWindowDimensions } from 'react-native';
import { ArrowDownLeft, ArrowUpRight, ArrowRight, Building2, Check, ChevronRight, Clock3, Crosshair, Eye, Flag,
  HeartPulse, LockKeyhole, Map, Minus, Plus, Shield, Swords, Wallet } from 'lucide-react-native';
import { Btn3D, Icon3D, Input3D, Slot3D, Surface3D, Well, glyphOn, type MaterialName } from '../ui3d';
import { useScreenNow } from '../../context/ClockContext';
import { useSkinThemeName } from '../../theme/skinTheme';
import { fontFamily } from '../../theme/tokens';
import { WORLD_UNITS, WORLD_UNIT_RULES, worldArmyCount, emptyWorldArmy, type WorldArmy, type WorldAccount, type WorldAction, type WorldJob,
  type WorldJournalEntry, type WorldUnit, type WorldUpgrade } from '../../data/world';
import { defenseMultiplier, deploymentSlots, healingSlots, hospitalCapacity, rosterSummary, trainingQuote, trainingSlots,
  upgradeQuote, upgradeImpact, WORLD_UNIT_UNLOCK, WORLD_UPGRADES } from '../../data/worldMilitary';
import { CommandButton, CommandCaption, CommandLabel, CommandPanel, CommandProgress, CommandTabs, CommandTitle,
  CommandValue, useCommandPalette } from './CommandUI';
import { CommandBase } from './CommandBase';
import { ArmySectionCard } from '../army/ArmySectionCard';
import { WORLD_TERRAIN, worldTerrain } from '../../data/worldTactics';
import { WorldUnitPortrait } from './WorldUnitPortrait';
import { ArmyRoster, ArmyUnitDetails } from '../army/ArmyRoster';
import { armyPriority } from '../../data/armyRoster';
import { LocalizedMessage } from '../../i18n/LocalizedText';
export { WorldUnitPortrait } from './WorldUnitPortrait';

export type WarRoomSection = 'command' | 'training' | 'development' | 'medical' | 'treasury';
export type MilitaryAction = (action: WorldAction, payload: Record<string, unknown>, title: string) => Promise<boolean>;
const sections = [{ key: 'command', label: 'Overview' }, { key: 'training', label: 'Recruit' },
  { key: 'development', label: 'Facilities' }, { key: 'medical', label: 'Recovery' }, { key: 'treasury', label: 'Treasury' }];
const postures = [{ key: 'balanced', label: 'Balanced' }, { key: 'fortified', label: 'Fortified' }, { key: 'counterattack', label: 'Counter' }];
const counters: Record<WorldUnit, string> = { infantry: 'Counters artillery', armor: 'Counters infantry', artillery: 'Counters armor', spy: 'Recon & counterintelligence' };
const journalNames: Record<string, string> = { train: 'Troop recruitment', heal: 'Hospital treatment', raid_dispatch: 'Raid mobilization',
  spy_dispatch: 'Reconnaissance deployment', duel_dispatch: 'Exercise supplies', raid_loot: 'Loot delivered', raid_loss: 'Estate raided',
  raid_penalty: 'Failed raid reparations', repelled_raider: 'Raid defense reward', objective_reward: 'Joint operation reward',
  objective_dispatch: 'Objective mobilization', alliance_charter: 'Alliance charter',
  alliance_supply_sent: 'Alliance supplies sent', alliance_supply_received: 'Alliance supplies received' };
export const militaryNumber = (n: number) => Math.round(Number.isFinite(n) ? n : 0).toLocaleString();
export function militaryTime(seconds: number) {
  const whole = Math.max(0, Math.ceil(Number.isFinite(seconds) ? seconds : 0));
  return whole >= 3600 ? Math.floor(whole / 3600) + 'h ' + Math.floor(whole % 3600 / 60) + 'm'
    : whole >= 60 ? Math.floor(whole / 60) + 'm ' + whole % 60 + 's' : whole + 's';
}
const deploymentKinds = new Set<WorldJob['kind']>(['raid', 'duel', 'spy', 'objective']);
const UNIT_MATERIAL: Record<WorldUnit, MaterialName> = { infantry: 'blue', armor: 'orange', artillery: 'red', spy: 'gold' };

export const WorldWarRoom = memo(function WorldWarRoom({ account, jobs, incoming, journal, busy, offset, initialSection = 'command', routeSeq = 0,
  onAction, onEngagement, onMap, onReports, onOperations, onSectionChange, unreadReports = 0 }: {
  account: WorldAccount; jobs: WorldJob[]; incoming: WorldJob[]; journal: WorldJournalEntry[]; busy: boolean; offset: number;
  initialSection?: WarRoomSection; routeSeq?: number; onAction: MilitaryAction; onEngagement: (raids: boolean) => void; onMap: () => void; onReports: () => void;
  onOperations?: () => void; onSectionChange?: (section: WarRoomSection) => void; unreadReports?: number;
}) {
  const [section, setSection] = useState<WarRoomSection>(initialSection);
  const [selectedUnit, setSelectedUnit] = useState<WorldUnit | null>(null);
  const [preferredUnit, setPreferredUnit] = useState<WorldUnit | null>(null);
  useEffect(() => { setSection(initialSection); setSelectedUnit(null); }, [initialSection, routeSeq, account.player_code]);
  const openSection = (next: WarRoomSection) => { setSelectedUnit(null); setSection(next); onSectionChange?.(next); };
  const palette = useCommandPalette();
  const dark = useSkinThemeName() === 'dark';
  const { width } = useWindowDimensions();
  const wide = width >= 700;
  const compact = width < 360;
  const roster = useMemo(() => rosterSummary(account, jobs), [account, jobs]);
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
  const unitOrder = preferredUnit ? [preferredUnit, ...WORLD_UNITS.filter(unit => unit !== preferredUnit)] : [...WORLD_UNITS];
  return <View style={s.flex}>
    {section !== 'command' && !selectedUnit && <View style={s.navigation}><CommandTabs tabs={nav} active={section} material="blue" onChange={key => openSection(key as WarRoomSection)} /></View>}
    <ScrollView key={selectedUnit ?? section} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={s.body}>
        {selectedUnit ? <ArmyUnitDetails unit={selectedUnit} account={account} jobs={jobs} busy={busy}
          onBack={() => setSelectedUnit(null)} onTrain={() => { setPreferredUnit(selectedUnit); openSection('training'); }}
          onHeal={() => { setPreferredUnit(selectedUnit); openSection('medical'); }} onDevelop={() => openSection('development')} /> : <>
        {section === 'command' && <>
          {incoming.length > 0 && <><SectionHeading title="Incoming operations" detail={incoming.length + ' approaching your estate'} icon={<Swords size={17} color={palette.bad} />} />
            {incoming.map(job => <WorldOperation key={job.id} job={job} offset={offset} incoming />)}</>}
          <CommandPanel title="Garrison Overview" headerTone="blue" titleIcon={<Icon3D name="army" material="paper" size={20} flat />}>
          <View style={s.row}><View style={s.flex}><CommandLabel>WORLD {account.world_id} / {rank.toUpperCase()}</CommandLabel>
            <CommandCaption size={11}>{account.player_code} / Estate {account.x}:{account.y}</CommandCaption></View>
            <Status label={account.raids ? 'CONTESTED' : 'PROTECTED'} tone={account.raids ? 'warn' : 'good'} /></View>
          <Well contentStyle={[s.readiness, compact && s.readinessCompact]}>
            <View style={s.readinessCopy}><CommandLabel>READY POWER</CommandLabel><CommandValue size={28}>{militaryNumber(account.available_power)}</CommandValue>
              <View style={s.row}><Shield size={14} color={palette.good} /><CommandCaption localize size={11}><LocalizedMessage message="{{count}} living troops" values={{ count: militaryNumber(roster.living) }} /></CommandCaption></View>
              <View style={s.readinessBar}><CommandProgress value={readiness / 100} /><CommandCaption size={10}>{readiness}% of field roster ready</CommandCaption></View>
            </View><View style={[s.baseArt, compact && s.baseArtCompact]}><CommandBase dark={dark} /></View>
          </Well>
          <View style={s.metrics}>
            <Metric label="READY TROOPS" value={roster.ready} tone="good" /><Metric label="DEPLOYED" value={roster.deployed} />
            <Metric label="IN TRAINING" value={roster.training} /><Metric label="RECOVERY" value={roster.wounded + roster.healing} tone={roster.wounded ? 'warn' : 'primary'} />
          </View>
          {priority !== 'map' && <CommandButton label={priority === 'incoming' ? 'Review fortifications' : priority === 'medical' ? 'Treat wounded'
            : priority === 'training' ? 'View training queue' : priority === 'recruit' ? 'Recruit troops' : 'Tactical map'}
            disabled={busy} onPress={() => priority === 'incoming' ? openSection('development') : priority === 'medical' ? openSection('medical')
              : priority === 'training' || priority === 'recruit' ? openSection('training') : onMap()} />}
          <View style={s.actions}><CommandButton label="Tactical map" icon={<Map size={16} color="#FFFFFF" />} style={s.action} onPress={onMap} />
            <CommandButton label="Battle reports" tone="secondary" icon={<Swords size={16} color={palette.soft} />} style={s.action} onPress={onReports} /></View>
          </CommandPanel>
          <ArmyRoster account={account} jobs={jobs} onSelect={setSelectedUnit} />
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
                { val: projects.length ? 'BUILDING' : 'IDLE', lbl: 'Project', ink: projects.length ? 'good' : 'muted' }]}
              nextUp={projects.length ? <NextCompletion jobs={projects} offset={offset} verb="Project" /> : undefined} onPress={() => openSection('development')} />
            <ArmySectionCard title="Military Treasury" tag="Funding" description="Plan recruitment costs and track battle settlements." glyph="money" material="gold"
              stats={[{ val: militaryNumber(account.credits), lbl: 'War credits', ink: 'money' },
                { val: militaryNumber(account.escrow_credits), lbl: 'In transit', ink: 'primary' }]}
              onPress={() => openSection('treasury')} />
            <ArmySectionCard title="Battle Reports" tag="Dispatches" description="Review raids, defense outcomes and fresh reconnaissance." glyph="ledger" material="red" badge={unreadReports}
              stats={[{ val: String(account.wins), lbl: 'Wins', ink: 'good' }, { val: String(account.losses), lbl: 'Losses', ink: 'primary' },
                { val: String(deployments.length), lbl: 'Deployed', ink: deployments.length ? 'warn' : 'muted' }]} onPress={onReports} />
            {onOperations && <ArmySectionCard title="Joint Operations" tag="Alliances" description="Coordinate your army on shared military objectives." glyph="target" material="teal"
              stats={[]} onPress={onOperations} />}
          </View>
          <SectionHeading title="Garrison" detail={militaryNumber(roster.total) + ' / ' + militaryNumber(roster.capacity) + ' roster capacity'} action="Recruit" onPress={() => openSection('training')} />
          <SectionHeading title="Active deployments" detail={deployments.length + ' / ' + deploymentSlots(account) + ' formations / 250 troops per formation'} />
          {deployments.length ? deployments.map(job => <WorldOperation key={job.id} job={job} offset={offset} busy={busy} onAction={onAction} />)
            : <EmptyState icon={<Crosshair size={24} color={palette.muted} />} title="All formations at home" detail="No active deployments." />}
          <CommandPanel title="Home Defense" headerTone="blue" titleIcon={<Shield size={18} color="#FFFFFF" />}>
            <CommandCaption size={11}>Defense x{defenseMultiplier(account).toFixed(2)} / {WORLD_TERRAIN[worldTerrain(account.x, account.y)].name} cover x{WORLD_TERRAIN[worldTerrain(account.x, account.y)].defense.toFixed(2)}</CommandCaption>
            <CommandTabs tabs={postures} active={account.defense_posture} disabled={busy} onChange={key => {
              if (!busy && key !== account.defense_posture) void onAction('doctrine', { defense_posture: key }, 'Defensive doctrine updated');
            }} />
            <CommandCaption size={11}>{account.defense_posture === 'fortified' ? '+8% defense / -15% own casualties / -15% enemy casualty pressure'
              : account.defense_posture === 'counterattack' ? '-4% defense / +10% own casualties / +20% enemy casualty pressure' : 'Standard defense and casualty pressure'}</CommandCaption>
            <CommandCaption size={10} ink="muted">Deployed troops cannot defend your estate.</CommandCaption>
          </CommandPanel>
          <ReserveOrders account={account} busy={busy} onAction={onAction} />
          <CommandPanel title="Rules of Engagement" headerTone="slate">
            <EngagementSwitch label="Friendly exercises" detail="Supplies only / No casualties or loot" value={account.duels} busy={busy}
              onChange={duels => { void onAction('settings', { raids: account.raids, duels }, 'Exercise settings updated'); }} />
            <EngagementSwitch label="Contested raids" detail={account.raids ? 'Troops and military credits at risk' : 'Off / Your estate cannot be raided'} value={account.raids} busy={busy} onChange={onEngagement} />
            <Protection account={account} offset={offset} />
          </CommandPanel>
          <View style={s.metrics}><Metric label="RAID WINS" value={account.wins} /><Metric label="RAID LOSSES" value={account.losses} />
            <Metric label="ENEMY KILLED" value={account.troops_killed} /><Metric label="OWN LOSSES" value={account.troops_lost} /></View>
        </>}
        {section === 'training' && <>
          <SectionTitle title="Recruitment academy" detail={'Barracks level ' + account.barracks_level + ' / ' + trainings.length + ' of ' + trainingSlots(account) + ' slots occupied'} icon={<Flag size={22} color={palette.blue} />} />
          <View style={s.metrics}><Metric label="ROSTER CAPACITY" value={militaryNumber(roster.total) + ' / ' + militaryNumber(roster.capacity)} />
            <Metric label="GRADUATED TROOPS" value={account.trained_total} /></View>
          <CommandProgress value={roster.total / roster.capacity} tone="blue" />
          <CommandCaption size={10} ink="muted">Training completes before troops and power join your garrison.</CommandCaption>
          {!!trainings.length && <><SectionHeading title="Recruitment queue" />{trainings.map(job => <WorldOperation key={job.id} job={job} offset={offset} />)}</>}
          <SectionHeading title="Unit selection" action="Expand barracks" onPress={() => openSection('development')} />
          <View style={s.cardGrid}>{unitOrder.map(unit => <View key={unit} style={wide ? s.halfCard : s.fullCard}>
            <RecruitCard unit={unit} account={account} busy={busy} heal={false} queueFull={trainings.length >= trainingSlots(account)}
              capacityLeft={roster.capacity - roster.total} onAction={onAction} /></View>)}</View>
        </>}
        {section === 'development' && <>
          <SectionTitle title="Base development" detail={projects.length + ' / 1 project active / Benefits apply on completion'} icon={<Building2 size={22} color={palette.warn} />} />
          {projects.map(job => <WorldOperation key={job.id} job={job} offset={offset} />)}
          {[false, true].map(research => <React.Fragment key={String(research)}>
            <SectionHeading title={research ? 'Research division' : 'Base infrastructure'} detail={research ? 'Attack, protection & logistics' : 'Recruitment, recovery & fortification'} />
            <View style={s.cardGrid}>{(Object.keys(WORLD_UPGRADES) as WorldUpgrade[]).filter(key => WORLD_UPGRADES[key].research === research)
              .map(key => <View key={key} style={wide ? s.halfCard : s.fullCard}><FacilityCard upgrade={key} account={account} busy={busy}
                occupied={projects.length > 0} onAction={onAction} /></View>)}</View>
          </React.Fragment>)}
        </>}
        {section === 'medical' && <>
          <SectionTitle title="Field hospital" detail={'Hospital level ' + account.hospital_level + ' / ' + treatments.length + ' of ' + healingSlots(account) + ' treatment slots occupied'} icon={<HeartPulse size={22} color={palette.good} />} />
          <View style={s.metrics}><Metric label="AWAITING CARE" value={roster.wounded} tone={roster.wounded ? 'warn' : 'good'} /><Metric label="IN TREATMENT" value={roster.healing} />
            <Metric label="BEDS OCCUPIED" value={roster.beds + ' / ' + hospitalCapacity(account)} /><Metric label="PERMANENT LOSSES" value={account.troops_lost} /></View>
          <CommandProgress value={roster.beds / hospitalCapacity(account)} tone={roster.beds >= hospitalCapacity(account) ? 'bad' : 'good'} />
          <CommandCaption size={10}>Up to 70% of casualties admitted, specialists first. Overflow is permanently lost; treatment still occupies beds.</CommandCaption>
          {!!treatments.length && <><SectionHeading title="Treatment queue" />{treatments.map(job => <WorldOperation key={job.id} job={job} offset={offset} />)}</>}
          <SectionHeading title="Recovery ward" action="Expand hospital" onPress={() => openSection('development')} />
          <View style={s.cardGrid}>{unitOrder.filter(unit => account.wounded[unit] > 0).map(unit => <View key={unit} style={wide ? s.halfCard : s.fullCard}>
            <RecruitCard unit={unit} account={account} busy={busy} heal queueFull={treatments.length >= healingSlots(account)} capacityLeft={100} onAction={onAction} /></View>)}</View>
          {!roster.wounded && <EmptyState icon={<HeartPulse size={30} color={palette.good} />} title={roster.healing ? 'Recovery underway' : 'Garrison in good health'}
            detail={roster.healing ? roster.healing + ' troops receiving treatment.' : 'No troops awaiting care.'} />}
        </>}
        {section === 'treasury' && <>
          <SectionTitle title="Military treasury" detail="Verified war chest / Separate from business cash" icon={<Wallet size={22} color={palette.warn} />} />
          <View style={s.metrics}><Metric label="AVAILABLE CREDITS" value={account.credits} tone="good" /><Metric label="LOOT IN TRANSIT" value={account.escrow_credits} />
            <Metric label="SUPPLIES" value={account.supplies} /><Metric label="TOTAL SPENDING" value={account.credits_spent} />
            <Metric label="BATTLE RECEIPTS" value={account.looted_total} /><Metric label="BATTLE LOSSES" value={account.looted_lost} tone="warn" /></View>
          <Well contentStyle={s.funding}>
            <View style={s.flex}><CommandLabel>CREDIT FUNDING</CommandLabel><CommandValue size={15}>+10 / min</CommandValue><CommandCaption size={10}>20,000 cap including transit</CommandCaption></View>
            <View style={s.flex}><CommandLabel>SUPPLY REGENERATION</CommandLabel><CommandValue size={15}>+2 / min</CommandValue><CommandCaption size={10}>500 supply cap</CommandCaption></View>
          </Well>
          <SectionHeading title="Recent transactions" />
          {journal.map(entry => <JournalRow key={entry.id} entry={entry} />)}
          {!journal.length && <EmptyState icon={<Wallet size={26} color={palette.muted} />} title="No transfers yet" detail="No military spending or battle transfers recorded." />}
          <View style={[s.section, { borderColor: palette.border }]}><SectionHeading title="Raid settlement" />
            <CommandCaption size={11}>Victory: up to 500 credits or 8% of the defender's treasury, limited by survivors and carrying stance. Loot clears on return.</CommandCaption>
            <CommandCaption size={11}>Defeat: up to 250 credits or 4% of the attacker's available treasury paid to the defender, plus mobilization costs.</CommandCaption>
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
function Metric({ label, value, tone = 'primary' }: { label: string; value: number | string; tone?: 'primary' | 'good' | 'warn' }) {
  return <Well style={s.metric} contentStyle={s.metricBody}><CommandLabel size={9}>{label}</CommandLabel><CommandValue size={20} ink={tone} numberOfLines={1} adjustsFontSizeToFit>{typeof value === 'number' ? militaryNumber(value) : value}</CommandValue></Well>;
}
function Status({ label, tone = 'good' }: { label: string; tone?: 'good' | 'warn' | 'muted' }) {
  return <Surface3D material={tone === 'good' ? 'green' : tone === 'warn' ? 'gold' : 'slate'} radius={8} depth={2} stroke={1.5}
    style={s.status} contentStyle={s.statusBody}><CommandLabel ink="primary">{label}</CommandLabel></Surface3D>;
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
export function WorldQuantity({ value, max, onChange, label = 'Troop quantity' }: { value: number; max: number; onChange: (n: number) => void; label?: string }) {
  const limit = Number.isFinite(max) ? Math.max(0, Math.min(9999, Math.floor(max))) : 0;
  const digits = Math.max(1, String(limit).length);
  const count = Number.isFinite(value) ? Math.max(0, Math.min(limit, Math.floor(value))) : 0;
  return <Well contentStyle={s.quantity}>
    <Pressable style={s.step} disabled={count <= 0} accessibilityState={{ disabled: count <= 0 }} onPress={() => onChange(Math.max(0, count - 1))}
      accessibilityLabel={'Decrease ' + label} accessibilityRole="button"><QuantityGlyph minus /></Pressable>
    <Input3D value={String(count)} onChangeText={text => onChange(Math.min(limit, Number(text.replace(/[^0-9]/g, '').slice(0, digits)) || 0))}
      selectTextOnFocus keyboardType="number-pad" accessibilityLabel={label} style={s.quantityInput} maxLength={digits} />
    <Pressable style={s.step} disabled={count >= limit} accessibilityState={{ disabled: count >= limit }} onPress={() => onChange(Math.min(limit, count + 1))}
      accessibilityLabel={'Increase ' + label} accessibilityRole="button"><QuantityGlyph /></Pressable>
  </Well>;
}
function QuantityGlyph({ minus = false }: { minus?: boolean }) {
  const palette = useCommandPalette(), Icon = minus ? Minus : Plus;
  return <Icon size={15} color={palette.primary} />;
}
const RecruitCard = memo(function RecruitCard({ unit, account, busy, heal, queueFull, capacityLeft, onAction }: {
  unit: WorldUnit; account: WorldAccount; busy: boolean; heal: boolean; queueFull: boolean; capacityLeft: number; onAction: MilitaryAction;
}) {
  const palette = useCommandPalette();
  const [quantity, setQuantity] = useState(5);
  const max = Math.max(0, Math.min(100, heal ? account.wounded[unit] : capacityLeft));
  const count = Math.min(quantity, max);
  const quote = trainingQuote(account, unit, count, heal);
  const locked = !heal && account.barracks_level < WORLD_UNIT_UNLOCK[unit];
  const reason = locked ? 'Barracks level ' + WORLD_UNIT_UNLOCK[unit] + ' required' : queueFull ? 'All facility slots occupied'
    : max === 0 ? heal ? 'No troops awaiting care' : 'Roster capacity reached' : count === 0 ? 'Select a troop quantity'
      : account.credits < quote.credits ? militaryNumber(quote.credits - account.credits) + ' more credits needed' : null;
  return <CommandPanel title={WORLD_UNIT_RULES[unit].name} headerTone={heal ? 'green' : locked ? 'slate' : UNIT_MATERIAL[unit]}>
    <View style={s.row}><WorldUnitPortrait unit={unit} size={60} /><View style={s.flex}>
      <CommandCaption size={11}>{heal ? account.wounded[unit] + ' awaiting care' : militaryNumber(account.troops[unit]) + ' ready / ' + WORLD_UNIT_RULES[unit].power + ' base power'}</CommandCaption>
      <CommandCaption size={10} ink="muted">{counters[unit]}</CommandCaption></View>{locked && <LockKeyhole size={16} color={palette.muted} />}</View>
    <View style={[s.quantityRow, { borderColor: palette.border }]}><View style={s.flex}><CommandLabel>{heal ? 'PATIENTS' : 'RECRUITMENT SIZE'}</CommandLabel>
      <CommandCaption size={10}>Up to {max} this batch</CommandCaption></View><WorldQuantity value={count} max={max} onChange={setQuantity} label={WORLD_UNIT_RULES[unit].name + ' quantity'} /></View>
    <View style={s.presets}>{[5, 25, 100].map(n => <Btn3D key={n} accessibilityLabel={'Select ' + n + ' ' + WORLD_UNIT_RULES[unit].name}
      label={String(n)} size="xs" material={count === n ? 'green' : 'slate'} disabled={max < n} onPress={() => setQuantity(n)} />)}</View>
    <Well contentStyle={s.quote}><View style={s.flex}><CommandLabel>CREDITS</CommandLabel><CommandValue size={17}>{militaryNumber(quote.credits)}</CommandValue></View>
      <View style={s.flex}><CommandLabel>DURATION</CommandLabel><CommandValue size={17}>{militaryTime(quote.seconds)}</CommandValue></View>
      <View style={s.flex}><CommandLabel>POWER GAIN</CommandLabel><CommandValue size={17} ink="good">+{militaryNumber(quote.power)}</CommandValue></View></Well>
    {!!reason && <CommandCaption size={10} ink={locked || max === 0 ? 'muted' : 'warn'}>{reason}</CommandCaption>}
    <CommandButton label={locked ? 'Unit locked' : heal ? 'Begin treatment' : 'Recruit troops'} disabled={busy || !!reason}
      icon={locked ? <LockKeyhole size={15} color="#FFFFFF" /> : heal ? <HeartPulse size={15} color="#FFFFFF" /> : <Plus size={15} color="#FFFFFF" />}
      onPress={() => { void onAction(heal ? 'heal' : 'train', { unit, count }, heal ? 'Treatment started' : 'Training started'); }} />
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
export const WorldOperation = memo(function WorldOperation({ job, offset, incoming = false, busy = false, onAction }: {
  job: WorldJob; offset: number; incoming?: boolean; busy?: boolean; onAction?: MilitaryAction;
}) {
  const [confirmRecall, setConfirmRecall] = useState(false);
  const palette = useCommandPalette();
  const now = useScreenNow(1_000) + offset;
  const due = Date.parse(job.due_at); const started = Date.parse(job.started_at);
  const left = Number.isFinite(due) ? Math.max(0, (due - now) / 1000) : 0;
  const duration = Number.isFinite(due - started) ? Math.max(1, due - started) : 1;
  const operation = job.kind === 'spy' ? 'Reconnaissance' : job.kind === 'duel' ? 'Exercise' : job.kind === 'objective' ? 'Joint operation' : 'Raid';
  const title = incoming ? 'Incoming ' + operation.toLowerCase() : job.kind === 'upgrade' ? (WORLD_UPGRADES[job.upgrade_key!]?.name ?? 'Development') + ' / L' + job.upgrade_level
    : job.kind === 'train' ? 'Training in progress' : job.kind === 'heal' ? 'Treatment in progress' : job.status === 'returning' ? 'Returning home' : operation;
  return <CommandPanel style={s.operation}>
    <View style={s.row}>{job.kind === 'upgrade' ? <Crosshair size={17} color={palette.warn} /> : job.kind === 'spy' ? <Eye size={17} color={palette.blue} />
      : job.kind === 'heal' ? <HeartPulse size={17} color={palette.good} /> : job.kind === 'train' ? <Flag size={17} color={palette.blue} /> : <Swords size={17} color={palette.bad} />}
      <View style={s.flex}><CommandValue size={12}>{title}</CommandValue><CommandCaption size={10}>{job.unit ? job.count + ' ' + WORLD_UNIT_RULES[job.unit].name : job.target_name}</CommandCaption></View>
      <View style={s.timer}><Clock3 size={11} color={palette.muted} /><CommandValue size={11}>{left ? militaryTime(left) : 'Resolving...'}</CommandValue></View></View>
    <CommandProgress value={1 - left * 1000 / duration} tone={incoming || job.kind === 'raid' ? 'bad' : job.kind === 'train' ? 'blue' : 'good'} height={4} />
    {!incoming && deploymentKinds.has(job.kind) && <CommandCaption size={10}>{worldArmyCount(job.army)} troops{job.kind !== 'spy' ? ' / ' + (job.stance ?? 'balanced') + ' / attack x' + (job.attack_multiplier ?? 1).toFixed(2) : ''}</CommandCaption>}
    {!!job.loot_credits && <CommandCaption size={10} ink="good">{militaryNumber(job.loot_credits)} credits in transit</CommandCaption>}
    {!incoming && onAction && ['raid', 'duel', 'spy'].includes(job.kind) && job.status === 'outbound' && left > 0 && <>
      {confirmRecall && <CommandCaption size={10} ink="warn">Withdraw before contact? Troops travel home; credits and supplies are not refunded.</CommandCaption>}
      <CommandButton label={confirmRecall ? 'Confirm withdrawal' : 'Recall formation'} tone="secondary" disabled={busy}
        onPress={() => { if (!confirmRecall) setConfirmRecall(true); else void onAction('recall', { job_id: job.id }, 'Formation returning').then(ok => { if (ok) setConfirmRecall(false); }); }} />
      {confirmRecall && <CommandButton label="Keep marching" tone="secondary" disabled={busy} onPress={() => setConfirmRecall(false)} />}
    </>}
  </CommandPanel>;
});
function ReserveOrders({ account, busy, onAction }: { account: WorldAccount; busy: boolean; onAction: MilitaryAction }) {
  const [reserve, setReserve] = useState<WorldArmy>(account.defense_reserve ?? emptyWorldArmy());
  useEffect(() => { setReserve(account.defense_reserve ?? emptyWorldArmy()); }, [account.defense_reserve]);
  const changed = WORLD_UNITS.some(u => reserve[u] !== (account.defense_reserve?.[u] ?? 0));
  return <CommandPanel title="Home reserve orders" headerTone="teal">
    <CommandCaption size={11}>Minimum ready troops kept at home. Reserves remain available for defense; casualties can leave the garrison below its order.</CommandCaption>
    {WORLD_UNITS.map(unit => <View style={s.row} key={unit}><View style={s.flex}><CommandValue size={12}>{WORLD_UNIT_RULES[unit].name}</CommandValue>
      <CommandCaption size={10}>{account.troops[unit]} ready / {account.defense_reserve?.[unit] ?? 0} reserved</CommandCaption></View>
      <WorldQuantity value={reserve[unit]} max={2000} label={`${unit} home reserve`} onChange={n => setReserve(r => ({ ...r, [unit]: n }))} /></View>)}
    <View style={s.actions}>{[0, 25, 50].map(percent => <Btn3D key={percent} size="sm" material="steel" label={percent ? `${percent}% of ready` : 'Release reserves'} disabled={busy}
      onPress={() => setReserve(Object.fromEntries(WORLD_UNITS.map(u => [u, Math.ceil(account.troops[u] * percent / 100)])) as WorldArmy)} />)}</View>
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
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, metric: { flexGrow: 1, flexBasis: '45%', minWidth: 100 }, metricBody: { padding: 10, gap: 5 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, action: { flexGrow: 1, flexBasis: 130 },
  unitGrid: { flexDirection: 'row', paddingVertical: 12 }, unitSummary: { flex: 1, minWidth: 0, alignItems: 'center', gap: 5 },
  cardGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }, halfCard: { width: '48%', flexGrow: 1, minWidth: 280 }, fullCard: { width: '100%' },
  status: { maxWidth: '42%' }, statusBody: { paddingHorizontal: 8, paddingVertical: 6 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54 },
  quantity: { flexDirection: 'row', width: 132, height: 44 },
  quantityInput: { width: 44, height: 44, textAlign: 'center', fontFamily: fontFamily.bold, fontSize: 14, padding: 0, letterSpacing: 0 },
  step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, quantityRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 12, borderTopWidth: 1 },
  presets: { flexDirection: 'row', justifyContent: 'flex-end', gap: 6 },
  quote: { flexDirection: 'row', gap: 8, padding: 10 },
  levels: { flexDirection: 'row', gap: 5 }, level: { flex: 1, height: 5, borderRadius: 2 }, operation: { marginBottom: 2 },
  timer: { flexDirection: 'row', gap: 4, alignItems: 'center', minWidth: 72, maxWidth: '35%', justifyContent: 'flex-end' },
  empty: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 22, paddingHorizontal: 4 },
  funding: { flexDirection: 'row', padding: 14, gap: 16 }, journal: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  journalIcon: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 5 }, alignEnd: { alignItems: 'flex-end', gap: 3, maxWidth: '35%' },
});
