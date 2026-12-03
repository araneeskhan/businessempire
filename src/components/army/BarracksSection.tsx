import { useState } from 'react';
import { View, ScrollView } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useScreenNow } from '../../context/ClockContext';
import { useGameStore } from '../../store/gameStore';
import { useToast } from '../ui';
import { Tabs3D, Panel, Well, Btn3D, IconBtn3D, Bar3D, Slot3D, Icon3D, HeroPortrait, TroopPortrait, ValueSm, Caption, Label, type MaterialName } from '../ui3d';
import { Icons } from '../../theme/icons';
import { fmt } from '../../theme/tokens';
import { TROOP_CATALOG, TROOP_BY_ID, COMBAT_CLASSES, trainingCost, trainingDurationSec, maxTrainable, TRAIN_GATE_LABEL, type TroopClassId } from '../../data/troops';
import { barracksAt, nextBarracks, unlockLevelFor, MAX_BARRACKS_LEVEL, MAX_QUEUE_SLOTS } from '../../data/facilities';
import { DESERTION_RATE_PER_MIN } from '../../data/armyTick';
import { hqStorageMult, stockpileCap } from '../../data/armyResources';
import { trainCostMultFor, tierOf, TIER_STAT_MULT } from '../../data/troopTiers';
import { researchTargetTotal } from '../../data/militaryResearch';
import { toNumberSafe } from '../../lib/num';
import { recommendTraining, TRAINING_DOCTRINES, type TrainingDoctrine } from '../../data/armyPlanning';
import { t } from '../../i18n';
import { LocalizedMessage as GameLocalizedMessage } from '../../i18n/LocalizedText';
import { LocalizedMessage as GameLocalizedMessage2 } from '../../i18n/LocalizedText';
import { Cell, Chip, CounterHintRow, DeltaChip, EmptyIn, FacilityCard, QueueCapacity, QueueRow, ResourceStockRow, STAT_MAX, SectionTitle, Stepper, TroopIcon3D, actionMaterial, fmtDuration, fmtN, tierForQueueSlot } from './armyShared';
import { StatStrip } from '../ui/StatStrip';
import { HeroStatPip } from './HeroesSection';
import { CityWallCard } from './CityWallCard';
import { TroopTiersCard } from './TroopTiersCard';
import { s } from './armyStyles';


/** A per-minute rate: one decimal only while it is small enough for the decimal to matter ("−3.1", not "1299.0"). */
const fmtRate = (v: number) => Math.abs(v) < 10 ? v.toFixed(1).replace(/\.0$/, '') : fmtN(v);

export function BarracksSection() {
  const [tab, setTab] = useState<'train' | 'upgrade' | 'discharge'>('train');
  const trainingQueue = useGameStore(st => st.trainingQueue);
  const now = useScreenNow(5_000);
  const readyBadge = trainingQueue.filter(b => b.completesAt <= now).length;

  return (
    <View style={s.flex1}>
      <View style={s.tabsWrap}>
        <Tabs3D
          tabs={[
            { key: 'train', label: 'Train Troops', badge: readyBadge },
            { key: 'upgrade', label: 'Upgrade Barracks' },
          ]}
          active={tab}
          onChange={k => setTab(k as 'train' | 'upgrade' | 'discharge')}
          material="blue"
        />
      </View>
      {tab === 'train' ? <TrainTroopsTab /> : tab === 'discharge' ? <DischargeTroopsTab /> : <BarracksUpgradeTab />}
    </View>
  );
}

export function TrainTroopsTab() {
  const toast = useToast();
  const troops           = useGameStore(st => st.troops);
  const trainingQueue    = useGameStore(st => st.trainingQueue);
  const money            = useGameStore(st => st.money);
  const supplies         = useGameStore(st => st.supplies);
  const materials        = useGameStore(st => Math.floor(st.materials ?? 0));
  const fuel             = useGameStore(st => Math.floor(st.fuel ?? 0));
  const troopTiers       = useGameStore(st => st.troopTiers);
  const trainTroops      = useGameStore(st => st.trainTroops);
  const cancelTraining   = useGameStore(st => st.cancelTraining);
  const maxBatchSize     = useGameStore(st => st.maxBatchSize);
  const troopsInBarracks = useGameStore(st => st.troopsInBarracks);
  const suppliesCap      = useGameStore(st => st.suppliesCap);
  const hqLevel          = useGameStore(st => st.hqLevel ?? 1);
  const suppliesPerSec   = useGameStore(st => st.suppliesPerSec);
  const armyUpkeepPerSec = useGameStore(st => st.armyUpkeepPerSec);
  const queueSlots       = useGameStore(st => st.queueSlots);
  const trainSpeedMult   = useGameStore(st => st.trainSpeedMult);
  const isTroopUnlocked  = useGameStore(st => st.isTroopUnlocked);

  const [counts, setCounts] = useState<Record<string, number>>({});
  const [doctrine, setDoctrine] = useState<TrainingDoctrine>('balanced');

  // No cap on the roster — `batchCap` limits a SINGLE training run only, and
  // is independent of what's already queued or already home. Run the same
  // slot again once it frees up to keep growing past it.
  const batchCap = maxBatchSize();
  const slots    = queueSlots();
  const slotsFull = trainingQueue.length >= slots;
  const speed    = trainSpeedMult();
  const upkeep   = armyUpkeepPerSec();
  const prod     = suppliesPerSec();
  const net      = prod - upkeep;
  const recommendation = recommendTraining(troops,
    TROOP_CATALOG.filter(def => isTroopUnlocked(def.id)).map(def => def.id), doctrine, batchCap);
  const recommendedClass = recommendation && TROOP_BY_ID[recommendation.classId];
  const recommendedMax = recommendation
    ? maxTrainable(recommendation.classId, batchCap, toNumberSafe(money), supplies, materials, fuel,
      trainCostMultFor(troopTiers, recommendation.classId))
    : null;
  const recommendedCount = recommendation && recommendedMax
    ? Math.min(recommendedMax.max, Math.max(1, Math.ceil(recommendation.deficit))) : 0;

  return (
    <FlashList
      data={TROOP_CATALOG}
      keyExtractor={(def: typeof TROOP_CATALOG[0]) => def.id}
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
      ListHeaderComponent={
        <>
      {/*
        Logistics as three READOUTS plus one bar, not four label/value rows in
        three different formats. The numbers here answer three separate
        questions — how big is the army, how big a batch can I start, how much
        kit do I have — and putting them in `Cell`s matches how the same three
        facts already read in the Army hero strip one screen up.
      */}
      <Panel padding={12} title="Logistics"
        titleIcon={<Icon3D name="truck" size={18} material="paper" flat />}>
        <Caption localize size={11}>Choose a troop, set the quantity and check the cash, food, materials and fuel cost before starting training.</Caption>
        <Caption localize size={11}>Your properties and fleet produce food, materials and fuel over time. Troops eat food, so expand production if the net rate is negative.</Caption>
        {prod <= 0 && <Caption localize size={11} ink="warn">Buy a property or vehicle to start producing food, then return here to train troops.</Caption>}
        <StatStrip>
          <Cell value={fmtN(troopsInBarracks())} label="Troops held" />
          <Cell value={fmtN(batchCap)} label="Max per batch" ink="warn" />
          <Cell value={`${trainingQueue.length}/${slots}`} label="Queues busy"
            ink={slotsFull ? 'bad' : 'good'} />
        </StatStrip>
        <View style={s.mt8}>
          <Bar3D
            value={suppliesCap() > 0 ? supplies / suppliesCap() : 0}
            material="gold"
            label={`${fmtN(Math.floor(supplies))} / ${fmtN(suppliesCap())} ${t('Food')}`}
            height={22}
          />
        </View>
        {hqLevel > 1 && <Caption size={11} ink="good"><GameLocalizedMessage2 message={"HQ storehouse: ×{{v1}} room for food, materials and fuel"} values={{v1: hqStorageMult(hqLevel).toFixed(2)}} /></Caption>}
        <ResourceStockRow />
        {/* Net rate in per-MINUTE units. Upkeep is authored per minute and a
            supply swing reads as a rounding error at /s (−0.05/s vs −3.1/min). */}
        <View style={[s.rowBetween, s.mt8]}>
          <Caption localize size={11} containerStyle={s.shrink} numberOfLines={2}><GameLocalizedMessage2 message={"Empire makes {{v1}}/min · army eats {{v2}}/min"} values={{v1: (fmtRate(prod * 60)), v2: (fmtRate(upkeep * 60))}} /></Caption>
          <Chip
            label={`${net >= 0 ? '+' : ''}${fmtRate(net * 60)}/min`}
            material={net > 0 ? 'green' : net < 0 ? 'red' : 'slate'}
          />
        </View>
      </Panel>

      <Panel padding={10} title="Tactical Combat Advantage"
        titleIcon={<Icon3D name="shield" size={18} material="red" flat />}>
        <Caption size={11}>Deploying counter units grants up to +35% attack bonus in raids and defenses:</Caption>
        <View style={s.compRow}>
          <Caption size={10} ink="primary">🛡️ Enforcers beat Raiders (+35%)</Caption>
          <Caption size={10} ink="primary">⚡ Raiders beat Sharpshooters (+35%)</Caption>
          <Caption size={10} ink="primary">🎯 Sharpshooters beat Enforcers (+35%)</Caption>
        </View>
      </Panel>

      {net < 0 && (
        <Panel padding={12} title="Food shortage" headerTone="red">
          <View style={s.row}>
            <Slot3D size={38} material="red" icon={<Icons.warning size={18} color="#FFFFFF" />} />
            <View style={s.shrink}>
              {supplies <= 0
                ? <ValueSm localize size={12} ink="bad">Stockpile empty — troops are deserting now</ValueSm>
                : <EmptyIn seconds={supplies / -net} />}
              <Caption localize size={11}><GameLocalizedMessage2 message={"Deserters leave cheapest-first, {{v1}}% of the roster per minute, until upkeep fits production again."} values={{v1: (Math.round(DESERTION_RATE_PER_MIN * 100))}} /></Caption>
            </View>
          </View>
        </Panel>
      )}

      <Well contentStyle={s.trainingPlan}>
        <View style={s.rowBetween}>
          <View style={s.shrink}>
            <Label localize size={9}>RECRUITMENT FOCUS</Label>
            <ValueSm localize size={14}>Shape the next batch</ValueSm>
          </View>
          <Icon3D name="target" size={21} material="blue" />
        </View>
        <Tabs3D tabs={TRAINING_DOCTRINES.map(d => ({ key: d.key, label: d.label }))}
          active={doctrine} onChange={key => setDoctrine(key as TrainingDoctrine)}
          material="blue" scrollable />
        <Caption size={11}>{TRAINING_DOCTRINES.find(d => d.key === doctrine)?.purpose}</Caption>
        {recommendedClass && (
          <View style={s.rowBetween}>
            <View style={s.shrink}>
              <ValueSm localize size={13} numberOfLines={1}>{recommendedClass.name}</ValueSm>
              <Caption size={10} numberOfLines={2}>
                {slotsFull ? 'Training queues are full'
                  : recommendedCount > 0 ? `${recommendedCount.toLocaleString()} suggested for your current roster`
                  : recommendedMax ? TRAIN_GATE_LABEL[recommendedMax.gate] : 'Not available'}
              </Caption>
            </View>
            <Btn3D label="Set batch" size="sm" material={recommendedCount > 0 && !slotsFull ? 'blue' : 'dim'}
              disabled={recommendedCount <= 0 || slotsFull} muted={recommendedCount <= 0 || slotsFull}
              onPress={() => setCounts(c => ({ ...c, [recommendedClass.id]: recommendedCount }))} />
          </View>
        )}
      </Well>

      <SectionTitle title="Training queues" action={`${trainingQueue.length} of ${slots} in use`} />
      <Panel flush>
        {trainingQueue.length === 0 && (
          <Panel.Row first style={s.queueHead}>
            <TroopPortrait troop="_unknown" size={40} material="slate" silhouette />
            <View style={s.shrink}>
              <ValueSm localize size={13} ink="soft">Nothing in training</ValueSm>
              <Caption localize size={11}>Pick a class below and start a batch.</Caption>
            </View>
          </Panel.Row>
        )}

        {trainingQueue.map((batch, i) => (
          <QueueRow
            key={`bay-${i}`}
            batch={batch}
            index={i}
            first={i === 0}
            speed={speed}
            onCancel={idx => {
              cancelTraining(idx);
              toast.show({ variant: 'warning', title: 'Batch cancelled', subtitle: 'Half the cash refunded' });
            }}
          />
        ))}

        <QueueCapacity
          free={Math.max(0, slots - trainingQueue.length)}
          lockedTiers={Array.from({ length: MAX_QUEUE_SLOTS }, (_, i) => i)
            .filter(i => i >= slots)
            .map(i => tierForQueueSlot(i + 1))
            .filter(l => l > 0)}
        />
      </Panel>

      <SectionTitle title="Recruit" action={`up to ${batchCap.toLocaleString()} per batch`} />
      </>}
      renderItem={({ item: def }: { item: typeof TROOP_CATALOG[0] }) => {
        const unlocked = isTroopUnlocked(def.id);
        const reqLevel = unlockLevelFor(def.id);
        const n = counts[def.id] ?? 0;
        const costMult = trainCostMultFor(troopTiers, def.id);
        const cost = trainingCost(def.id, n, costMult);
        const affordable = !money.lt(cost.money) && supplies >= cost.supplies && materials >= cost.materials && fuel >= cost.fuel;
        const canTrain = unlocked && !slotsFull && n > 0 && n <= batchCap && affordable;

        const per = trainingCost(def.id, 1, costMult);
        // Cap AND the reason for it come from the domain layer — the component
        // never recomputes an affordability rule (§2).
        const { max: maxN, gate } = maxTrainable(def.id, batchCap, toNumberSafe(money), supplies, materials, fuel, costMult);

        /**
         * Why the button is dim. A dead-end disabled control is the single most
         * confusing thing this screen could ship: four independent gates can
         * block a batch and only one of them is ever the real answer.
         */
        const blocker =
          slotsFull       ? 'Every training queue is busy'
          : n === 0       ? (maxN > 0 ? `You can afford up to ${maxN.toLocaleString()}` : TRAIN_GATE_LABEL[gate])
          : n > batchCap  ? `Max ${batchCap.toLocaleString()} per batch`
          : supplies < cost.supplies ? t('Short {{v1}} food', { v1: Math.ceil(cost.supplies - supplies).toLocaleString() })
          : materials < cost.materials ? t('Short {{v1}} materials', { v1: (cost.materials - materials).toLocaleString() })
          : fuel < cost.fuel ? t('Short {{v1}} fuel', { v1: (cost.fuel - fuel).toLocaleString() })
          : money.lt(cost.money)     ? `Short ${fmt(cost.money - toNumberSafe(money))}`
          : null;

        // Locked classes are a one-line upgrade pointer, not a full card.
        if (!unlocked) return <LockedTroopRow key={def.id} id={def.id} reqLevel={reqLevel} />;

        const held = troops[def.id] ?? 0;
        const tier = tierOf(troopTiers, def.id);
        const tierMult = TIER_STAT_MULT[tier];
        return (
          <Panel key={def.id} padding={12} headerTone={def.material}
            title={def.name}
            titleIcon={<TroopIcon3D id={def.id} size={18} material="paper" />}
            titleRight={<View style={s.row}>
              {def.id !== 'spy' && <Chip label={`T${tier}`} material={tier > 1 ? 'gold' : 'slate'} />}
              <Chip label={`${held.toLocaleString()} HELD`} material={held > 0 ? 'green' : 'slate'} />
            </View>}>

            {/*
              The card LEADS with the character now.

              It used to open on a two-line flavour caption, with the only art
              an 18px glyph in the header band — so five cards the player picks
              between by feel opened identically, as a wall of text. The recruit
              list is a character select: the portrait is the thing being
              chosen, so it gets the size that says so, with the pitch and the
              counter matchup reading beside it instead of above the stats.
            */}
            <View style={s.recruitHero}>
              <TroopPortrait troop={def.id} size={74} material={def.material} flourish="spokes" />
              <View style={s.recruitPitch}>
                <Caption localize size={11} numberOfLines={3}>{def.flavour}</Caption>
                <CounterHintRow id={def.id} />
              </View>
            </View>

            <View style={s.statStrip}>
              <StatPip label="ATK"  value={Math.round(def.attack * tierMult)}        max={STAT_MAX.attack}        material={def.material} />
              <StatPip label="HP"   value={Math.round(def.health * tierMult)}        max={STAT_MAX.health}        material={def.material} />
              <StatPip label="DEF"  value={Math.round(def.defense * tierMult)}       max={STAT_MAX.defense}       material={def.material} />
              <StatPip label="SPD"  value={def.speed}         max={STAT_MAX.speed}         material={def.material} />
              <StatPip label="RNG"  value={def.range}         max={STAT_MAX.range}         material={def.material} />
              <StatPip label="HAUL" value={def.carryCapacity} max={STAT_MAX.carryCapacity} material={def.material} money />
            </View>

            <View style={s.mt10}>
              <Stepper value={n} max={maxN} step={10}
                onChange={v => setCounts(c => ({ ...c, [def.id]: v }))} />
            </View>

            {/*
              The bill, as a table rather than a run-on sentence.
              It used to be one caption that changed SHAPE with the count —
              "$2.5K + 20 kit each" at zero, "$50.0K + 400 kit · 4m" above it —
              so the numbers moved every time the stepper did and none of them
              was labelled. Now the rows are fixed, and each value tints red
              exactly when that resource is the one you are short of.
            */}
            <Well contentStyle={s.wellPad} style={s.mt8}>
              <View style={s.rowBetween}>
                <Caption localize size={11}>Cash</Caption>
                <ValueSm size={12} ink={n > 0 && money.lt(cost.money) ? 'bad' : 'money'}>
                  {n > 0 ? fmt(cost.money) : `${fmt(per.money)} ea`}
                </ValueSm>
              </View>
              <View style={[s.rowBetween, s.mt4]}>
                <Caption localize size={11}>Food</Caption>
                <ValueSm localize size={12} ink={n > 0 && supplies < cost.supplies ? 'bad' : 'primary'}>
                  {n > 0 ? cost.supplies.toLocaleString() : <GameLocalizedMessage message={"{{v1}} ea"} values={{v1: (per.supplies)}} />}
                </ValueSm>
              </View>
              {per.materials > 0 && <View style={[s.rowBetween, s.mt4]}>
                <Caption localize size={11}>Materials</Caption>
                <ValueSm localize size={12} ink={n > 0 && materials < cost.materials ? 'bad' : 'primary'}>
                  {n > 0 ? cost.materials.toLocaleString() : <GameLocalizedMessage message={"{{v1}} ea"} values={{v1: (per.materials)}} />}
                </ValueSm>
              </View>}
              {per.fuel > 0 && <View style={[s.rowBetween, s.mt4]}>
                <Caption localize size={11}>Fuel</Caption>
                <ValueSm localize size={12} ink={n > 0 && fuel < cost.fuel ? 'bad' : 'primary'}>
                  {n > 0 ? cost.fuel.toLocaleString() : <GameLocalizedMessage message={"{{v1}} ea"} values={{v1: (per.fuel)}} />}
                </ValueSm>
              </View>}
              <View style={[s.rowBetween, s.mt4]}>
                <Caption localize size={11}>Time</Caption>
                <ValueSm size={12} ink={n > 0 ? 'warn' : 'soft'}>
                  {fmtDuration(trainingDurationSec(def.id, Math.max(1, n), speed) * 1000)}
                  {n > 0 ? '' : ' ea'}
                </ValueSm>
              </View>
            </Well>

            <Btn3D
              label={canTrain ? `Train ${n.toLocaleString()}` : 'Train'}
              material={actionMaterial(canTrain, 'green')}
              muted={!canTrain}
              disabled={!canTrain}
              glow={canTrain}
              fullWidth
              style={s.mt8}
              accessibilityLabel={`Train ${n} ${def.name}`}
              onPress={() => {
                if (trainTroops(def.id, n)) {
                  toast.show({ variant: 'success', title: 'Recruitment started', subtitle: `${n.toLocaleString()}× ${def.name}` });
                  setCounts(c => ({ ...c, [def.id]: 0 }));
                }
              }}
            />
            {/*
              Never a dead-end dim button — always say which gate blocked it.
              But "you can afford up to 109" is not a BLOCK, it is an invitation:
              nothing is wrong, the player simply has not picked a number yet.
              It used to render in warn amber like the genuine shortfalls, so a
              perfectly healthy card looked like it had a problem.
            */}
            {!!blocker && (
              <Caption localize size={11} ink={n === 0 && maxN > 0 ? 'soft' : 'warn'}
                align="center" style={s.mt4}>{blocker}</Caption>
            )}
          </Panel>
        );
      }}
      ListFooterComponent={<View style={s.bottomPad} />}
    />
  );
}


export function DischargeTroopsTab() {
  const troops = useGameStore(st => st.troops);
  const dismissTroops = useGameStore(st => st.dismissTroops);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const toast = useToast();

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <Panel padding={12} title="Discharge Troops" headerTone="red">
        <Caption localize size={11}>
          Discharging troops instantly removes them from your roster. Use this to manage your upkeep if food is running low.
        </Caption>
      </Panel>
      {COMBAT_CLASSES.map(id => {
        const def = TROOP_BY_ID[id];
        const held = troops[id] ?? 0;
        if (held <= 0) return null;
        
        const n = counts[id] ?? 0;
        return (
          <Panel key={id} padding={12} headerTone="red" title={def.name}>
             <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12}}>
               <Chip label={`${held.toLocaleString()} HELD`} material="slate" />
               <Btn3D label="Max" size="sm" material="gold" onPress={() => setCounts(c => ({...c, [id]: held}))} />
             </View>
             <View style={s.stepper}>
                <IconBtn3D icon={<Icons.minus size={14} color="#FFFFFF" />} size={30} material="slate" onPress={() => setCounts(c => ({ ...c, [id]: Math.max(0, (c[id]??0) - 100) }))} />
                <Bar3D value={held > 0 ? n / held : 0} material="red" height={16} style={s.flex1} label={`${n.toLocaleString()} / ${held.toLocaleString()}`} />
                <IconBtn3D icon={<Icons.plus size={14} color="#FFFFFF" />} size={30} material="blue" onPress={() => setCounts(c => ({ ...c, [id]: Math.min(held, (c[id]??0) + 100) }))} />
             </View>
             <Btn3D label={n > 0 ? `Discharge ${n.toLocaleString()}` : "Discharge"} material={n > 0 ? "red" : "dim"} disabled={n <= 0} fullWidth style={s.mt8} onPress={() => {
                const ok = dismissTroops(id as any, n);
                if (ok) {
                   toast.show({ variant: 'success', title: 'Troops Discharged' });
                   setCounts(c => ({...c, [id]: 0}));
                }
             }} />
          </Panel>
        );
      })}
    </ScrollView>
  );
}


export function BarracksUpgradeTab() {
  const toast = useToast();
  const money           = useGameStore(st => st.money);
  const barracksLevel   = useGameStore(st => st.barracksLevel);
  const activeUpgrade   = useGameStore(st => st.activeBarracksUpgrade);
  const upgradeBarracks = useGameStore(st => st.upgradeBarracks);
  const cancelUpgrade   = useGameStore(st => st.cancelBarracksUpgrade);
  const hqLevel         = useGameStore(st => st.hqLevel ?? 1);
  const researchLevels  = useGameStore(st => st.militaryResearchLevels);
  // The stockpile a barracks level gives at THIS HQ level and research — the
  // figure the bar above shows, not the bare barracks table entry.
  const capOf = (barracksCap: number) => stockpileCap(barracksCap, hqLevel, researchTargetTotal(researchLevels, 'supplies'));

  const cur  = barracksAt(barracksLevel);
  const next = nextBarracks(barracksLevel);
  const atMax = !next;
  const canAfford = !!next && !money.lt(next.upgradeCost);

  const rowsFor = (d: typeof cur) => [
    { label: 'Max batch size',  value: d.maxBatchSize.toLocaleString() },
    { label: 'Training queues', value: String(d.queueSlots) },
    { label: 'Training time',   value: `${Math.round(d.trainTimeMult * 100)}%` },
    { label: 'Resource stockpile', value: fmtN(capOf(d.supplyCap)) },
  ];

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <FacilityCard
        icon={cur.icon}
        tierName={cur.name}
        level={barracksLevel}
        maxLevel={MAX_BARRACKS_LEVEL}
        blurb={cur.blurb}
        rows={rowsFor(cur)}
        nextRows={next ? rowsFor(next) : null}
        upgradeCost={next?.upgradeCost ?? null}
        upgradeSec={next?.upgradeSec ?? null}
        canAfford={canAfford}
        atMax={atMax}
        material="blue"
        activeUpgrade={activeUpgrade}
        onUpgrade={() => {
          if (upgradeBarracks()) {
            toast.show({ variant: 'success', title: 'Barracks upgrade started', subtitle: next?.name });
          }
        }}
        onCancelUpgrade={() => {
          cancelUpgrade();
          toast.show({ variant: 'warning', title: 'Upgrade aborted', subtitle: 'No refund' });
        }}
      />

      {/* What the next tier actually buys, as signed deltas. A current-vs-next
          table alone makes the player do the subtraction. */}
      {next && (
        <Panel padding={12} title={`Next: ${next.name}`} headerTone="blue">
          <View style={s.deltaWrap}>
            <DeltaChip from={cur.maxBatchSize} to={next.maxBatchSize}
              fmtVal={n => `${n.toLocaleString()} max batch`} />
            <DeltaChip from={cur.queueSlots} to={next.queueSlots}
              fmtVal={n => `${n} queue${Math.abs(n) === 1 ? '' : 's'}`} />
            <DeltaChip from={cur.trainTimeMult} to={next.trainTimeMult} lowerIsBetter
              fmtVal={n => `${Math.round(n * 100)}% train time`} />
            <DeltaChip from={capOf(cur.supplyCap)} to={capOf(next.supplyCap)}
              fmtVal={n => `${fmtN(n)} stockpile`} />
          </View>
          {next.unlocks.length > 0 && (
            <Well contentStyle={s.wellPad} style={s.mt8}>
              <Label localize size={9}>Also unlocks</Label>
              <View style={s.compRow}>
                {next.unlocks.map(id => {
                  const TroopIcon = Icons[TROOP_BY_ID[id].icon];
                  return (
                    <View key={id} style={s.compItem}>
                      <TroopIcon size={13} color="#FFFFFF" />
                      <Caption localize size={11} ink="good">{TROOP_BY_ID[id].name}</Caption>
                    </View>
                  );
                })}
              </View>
            </Well>
          )}
        </Panel>
      )}

      <CityWallCard />
      <TroopTiersCard />

      <SectionTitle title="Unlock schedule" action="Which tier opens which class" />
      {TROOP_CATALOG.map(def => {
        const lvl = unlockLevelFor(def.id);
        const have = barracksLevel >= lvl;
        return (
          <Panel key={def.id} padding={12} style={have ? undefined : s.dim}>
            <View style={s.row}>
              {/* A portrait draws its own surface — never nest it in a Slot3D,
                  same rule HeroPortrait and AvatarEmblem carry. A class you
                  cannot recruit yet gets `silhouette` rather than a padlock:
                  the tier chip on the right already says it is locked, and a
                  flattened bust reads "not met yet" where a lock reads
                  "disabled". */}
              <TroopPortrait troop={def.id} size={42} silhouette={!have}
                material={have ? def.material : 'slate'} />
              <View style={s.shrink}>
                <ValueSm localize size={13}>{def.name}</ValueSm>
                <Caption localize size={11}>
                  {have ? 'Recruitable now' : <GameLocalizedMessage message={"Unlocks at Barracks L{{v1}}"} values={{v1: (lvl)}} />}
                </Caption>
              </View>
              {have
                ? <Icons.success size={18} color="#5EE07A" />
                : <Chip label={`LV ${lvl}`} material="slate" />}
            </View>
          </Panel>
        );
      })}
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

/**
 * One stat, as a number AND a bar of its share of the catalogue maximum.
 *
 * The bar is the whole point. "HP 90" tells you nothing on its own; a bar at
 * 69% next to the Warden's full one tells you the thing you actually wanted to
 * know without holding five cards in your head. `max` comes from `STAT_MAX`,
 * derived from the catalogue, so it retunes itself.
 *
 * Height 5 and no label on the bar: this is a comparison cue, not a readout —
 * the number above it already IS the readout.
 */
export function StatPip({ label, value, max, material, money = false }: {
  label: string; value: number; max: number; material: MaterialName; money?: boolean;
}) {
  return (
    <Well style={s.flex1} contentStyle={s.pip}>
      {/* `primary` — see HeroStatPip: `soft` at 8px is 3.08:1 on a light well. */}
      <Label localize size={8} align="center" ink="primary">{label}</Label>
      <ValueSm size={11} align="center" numberOfLines={1} adjustsFontSizeToFit>
        {money ? fmt(value) : String(value)}
      </ValueSm>
      <Bar3D value={max > 0 ? value / max : 0} material={material} height={5} style={s.pipBar} />
    </Well>
  );
}

/**
 * A troop this barracks tier cannot recruit yet, as ONE row.
 *
 * It used to render the full card — name, flavour, six stats, counter pills —
 * followed by "Requires Barracks L5". Two locked classes therefore cost ~400px
 * of a scroll whose entire job is the three you CAN recruit, and dimming them
 * (`s.dim`) made that 400px hard to read as well as useless. The upgrade path
 * is one line of information, so it gets one line.
 */
export function LockedTroopRow({ id, reqLevel }: { id: TroopClassId; reqLevel: number }) {
  const def = TROOP_BY_ID[id];
  return (
    <Panel padding={10}>
      <View style={s.row}>
        <TroopPortrait troop={id} size={38} material="slate" silhouette />
        <View style={s.shrink}>
          <ValueSm localize size={13} ink="muted" numberOfLines={1}>{def.name}</ValueSm>
          {/* No flavour line. At 360dp this row has ~172px of text column and
              the shortest flavour in the catalogue needs 192 — every one of
              them ellipsised mid-sentence. The row's job is "this exists, here
              is the tier that opens it"; the pitch arrives when it unlocks. */}
          <Caption localize size={10} numberOfLines={1}>Locked until you upgrade</Caption>
        </View>
        <Chip label={`BARRACKS L${reqLevel}`} material="dim" />
      </View>
    </Panel>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// SECTION 2 — HOSPITAL
// ═════════════════════════════════════════════════════════════════════════════
