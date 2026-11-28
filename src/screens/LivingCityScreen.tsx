import React, { memo, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Building2, Check, ChevronRight, Factory, FlaskConical, HeartHandshake, Newspaper, Paintbrush, Shield, Sparkles, Truck, Users } from 'lucide-react-native';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '../store/gameStore';
import { useAuthStore } from '../store/authStore';
import { useScreenNow } from '../context/ClockContext';
import { useArmyNavigation } from '../hooks/useArmyNavigation';
import { useAllianceProjects } from '../hooks/useAllianceProjects';
import { LivingCityScene, CityContactArt } from '../components/city/LivingCityScene';
import { CommerceDesk, type CommerceConfirmation } from '../components/city/CommerceDesk';
import { AllianceLandmarkArt, ALLIANCE_LANDMARK_NAMES } from '../components/world/AllianceLandmarkArt';
import Svg from 'react-native-svg';
import { CITY_CAMPAIGN, CITY_CONTACTS, CITY_PLANS, CITY_STYLES, cityCapitalCost, cityDistrictName, cityPlanQuote,
  cityRecoveryEligible, cityStoryQuote, citySupplyLines, freshCityDistrict, type CityPlanId, type CityStyle, type CityJob } from '../data/cityLife';
import { LIVING_DISTRICTS, districtIncomeMultiplier, districtOwnedCount, newDistrictState, type DistrictId } from '../data/livingDistricts';
import { FINISHED_GOODS, RAW_MATERIALS, INDUSTRY_FACILITIES } from '../data/industry';
import { operatingFleetCount } from '../data/transportOperations';
import { FLEET_CATALOG } from '../data/transportation';
import { RivalStrategyDesk } from '../components/RivalStrategyDesk';
import { OperationsModal } from '../components/EmpireOperations';
import { LivingDistrictsPanel } from '../components/LivingDistrictsPanel';
import { ConfirmDialog, useToast } from '../components/ui';
import { Bar3D, Btn3D, Caption, IconBtn3D, Input3D, Label, Modal3D, Panel, Tabs3D, ValueSm, Well, useInk } from '../components/ui3d';
import { fmt } from '../theme/tokens';
import type { ActionResult } from '../data/empireOperations';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../i18n/LocalizedText";
import { AdvancedOptions } from '../components/AdvancedOptions';
import { ProgressiveTabs } from '../components/ProgressiveTabs';
import { FeatureGuide } from '../components/FeatureGuide';
import { useGuidedView } from '../hooks/useGuidedView';
import {LivingCityDistrict} from '../components/districts/CivicDistricts';
import {useFacilityBack} from '../components/districts/FacilityDistrict';
import {DistrictScreen} from '../components/town/DistrictScreen';



type CityTab = 'districts' | 'people' | 'supply' | 'legacy';
type CityDestination = 'properties' | 'transport' | 'industry';
type Confirmation = { title: string; description: string; action: () => ActionResult };
const planIcon = (id: CityPlanId, color: string) => id === 'community' ? <Users size={18} color={color} /> : id === 'logistics' ? <Truck size={18} color={color} />
  : id === 'innovation' ? <FlaskConical size={18} color={color} /> : id === 'culture' ? <Sparkles size={18} color={color} /> : <Shield size={18} color={color} />;
function CityJobProgress({ job, label }: { job: CityJob; label: string }) {
  const now = useScreenNow(5000), left = Math.max(0, Math.ceil((job.dueAt - now) / 1000));
  return <View style={s.stack}><View style={s.row}><Label localize size={10}>{label}</Label><Caption localize>{left ? <GameLocalizedMessage2 message={"{{v1}}m {{v2}}s"} values={{v1: (Math.floor(left / 60)), v2: (left % 60)}} /> : 'Completing...'}</Caption></View>
    <Bar3D value={(now - job.startedAt) / (job.dueAt - job.startedAt)} material="teal" height={8} /></View>;
}
export function LivingCityContent({onOpen,initialTab,onDirectBack}:{onOpen:(destination:CityDestination)=>void;initialTab?:CityTab;onDirectBack?:()=>void}){
  const [entry,setEntry]=useState<{district:DistrictId;tab:CityTab}|null>(()=>initialTab?{district:'civic_quarter',tab:initialTab}:null);
  const [direct,setDirect]=useState(!!initialTab&&!!onDirectBack);
  const back=()=>{if(direct&&onDirectBack)onDirectBack();else setEntry(null);};
  useFacilityBack(!!entry,back);
  if(!entry)return <LivingCityDistrict onList={()=>{setDirect(false);setEntry({district:'civic_quarter',tab:'districts'});}} onEnter={id=>{
    setDirect(false);
    const district=LIVING_DISTRICTS.find(row=>row.id===id);
    if(district){setEntry({district:district.id,tab:'districts'});}
    else if(id==='people'||id==='supply'||id==='legacy')setEntry({district:'civic_quarter',tab:id});
  }}/>;
  return <DistrictScreen district="Empire" title="Living City" compact onBack={back}><LivingCityDesk onOpen={onOpen} initialDistrict={entry.district} initialTab={entry.tab}/></DistrictScreen>;
}
export function LivingCityDesk({ onOpen,initialDistrict='civic_quarter',initialTab='districts' }: { onOpen: (destination: CityDestination) => void;initialDistrict?:DistrictId;initialTab?:CityTab }) {
  const { guided } = useGuidedView();
  const compact = useWindowDimensions().width < 420;
  const [tab, setTab] = useState<CityTab>(initialTab), [selected, setSelected] = useState<DistrictId>(initialDistrict);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null), [operations, setOperations] = useState(false);
  const [commerceConfirmation, setCommerceConfirmation] = useState<CommerceConfirmation | null>(null);
  const commerceOwner = useAuthStore(s => s.user?.id);
  useEffect(() => { setCommerceConfirmation(null); }, [commerceOwner]);
  const [customizing, setCustomizing] = useState<{ district: DistrictId; name: string; style: CityStyle } | null>(null);
  const toast = useToast(), ink = useInk();
  const state = useGameStore(useShallow(s => ({ life: s.cityLife, owned: s.ownedProperties,
    rivalDistrict: s.rivalStrategy.plan?.district ?? null,
    freight: s.fuelReserve > 0 && FLEET_CATALOG.some(f => operatingFleetCount(s, f.id) > 0) })));
  const result = (action: () => ActionResult, title: string) => {
    const outcome = action(); toast.show(outcome.ok ? { variant: 'success', title } : { variant: 'warning', title: 'Not committed', subtitle: outcome.reason });
    return outcome.ok;
  };
  const identity = state.life.districts[selected] ?? freshCityDistrict(), name = cityDistrictName(state.life, selected);
  return <View style={s.fill}>
    <View style={s.tabBar}><ProgressiveTabs primary={['districts', 'people']} tabs={[{ key: 'districts', label: 'City', icon: compact ? undefined : <Building2 size={14} color={ink.primary} /> },
      { key: 'people', label: 'People', icon: compact ? undefined : <Users size={14} color={ink.primary} /> }, { key: 'supply', label: 'Supply', icon: compact ? undefined : <Truck size={14} color={ink.primary} /> },
      { key: 'legacy', label: 'Legacy', icon: compact ? undefined : <Sparkles size={14} color={ink.primary} /> }]} active={tab} onChange={key => setTab(key as CityTab)} material="teal" /></View>
    <ScrollView key={tab} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <View style={s.body}>
      {tab === 'districts' && <>
        {guided && <>
          <FeatureGuide message="Your properties shape each district. Meet a contact for a small story decision; district plans can wait." />
          <CityNextMove district={selected} onPeople={() => setTab('people')} onProperties={() => onOpen('properties')} />
        </>}
        <LivingCityScene owned={state.owned} life={state.life} selected={selected} onSelect={setSelected} freightActive={state.freight} rivalDistrict={state.rivalDistrict} />
        <View style={s.districtRail}>{LIVING_DISTRICTS.map(d => <Btn3D key={d.id} size="sm" material={selected === d.id ? 'teal' : 'steel'}
          label={cityDistrictName(state.life, d.id)} sublabel={`${districtOwnedCount(state.owned, d.id)} properties`} style={s.districtChoice}
          accessibilityLabel={`Open ${d.name} district`} onPress={() => setSelected(d.id)} />)}</View>
        <View style={s.row}><View style={s.flex}><Label localize size={9}>{LIVING_DISTRICTS.find(d => d.id === selected)!.subtitle}</Label><ValueSm size={21}>{name}</ValueSm>
          <Caption localize>{identity.plan ? <GameLocalizedMessage translateValues={["v1"]} message={"{{v1}} / Level {{v2}}"} values={{v1: (CITY_PLANS[identity.plan].name), v2: (identity.level)}} /> : 'Open masterplan'}</Caption></View>
          <IconBtn3D icon={<Paintbrush size={17} color="#FFFFFF" />} accessibilityLabel="Customize district" size={36}
            disabled={!districtOwnedCount(state.owned, selected)} onPress={() => setCustomizing({ district: selected, name: identity.name, style: identity.style })} /></View>
        {!guided && <CityNextMove district={selected} onPeople={() => setTab('people')} onProperties={() => onOpen('properties')} />}
        <DistrictDesk key={selected} district={selected} onConfirm={setConfirmation} onOpen={onOpen} />
        <AdvancedOptions key={guided ? 'guided' : 'full'} title="District reports" initiallyOpen={!guided} forceOpen={!!state.rivalDistrict}>
          <RivalStrategyDesk onOperations={() => setOperations(true)} />
        </AdvancedOptions>
      </>}
      {tab === 'people' && <PeopleDesk district={selected} onConfirm={setConfirmation} />}
      {tab === 'supply' && <SupplyDesk onOpen={onOpen} onFreight={() => setOperations(true)} onCommerceConfirm={setCommerceConfirmation} />}
      {tab === 'legacy' && <LegacyDesk />}
      </View>
    </ScrollView>
    <ConfirmDialog visible={!!confirmation} title={confirmation?.title ?? ''} description={confirmation?.description ?? ''} confirmLabel="Commit"
      variant="warning" onCancel={() => setConfirmation(null)} onConfirm={() => { const pending = confirmation; setConfirmation(null); if (pending) result(pending.action, 'City commitment recorded'); }} />
    <ConfirmDialog visible={!!commerceConfirmation} title={commerceConfirmation?.title ?? ''} description={commerceConfirmation?.description ?? ''} confirmLabel="Confirm"
      variant="warning" onCancel={() => setCommerceConfirmation(null)} onConfirm={() => { const pending = commerceConfirmation; setCommerceConfirmation(null); pending?.confirm(); }} />
    <Modal3D visible={!!customizing} title="District identity" onClose={() => setCustomizing(null)}>
      {customizing && <View style={s.stack}><Label localize size={10}>DISTRICT NAME</Label><Well contentStyle={s.inputWell}>
        <Input3D value={customizing.name} placeholder={LIVING_DISTRICTS.find(d => d.id === customizing.district)!.name} maxLength={32}
          accessibilityLabel="District name" onChangeText={name => setCustomizing({ ...customizing, name })} style={s.input} /></Well>
        <Label localize size={10}>ARCHITECTURE</Label><View style={s.row}>{CITY_STYLES.map(style => <View key={style.id} style={s.swatchWrap}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${style.name} architecture`} accessibilityState={{ selected: customizing.style === style.id }}
            style={[s.swatch, { backgroundColor: style.color }]} onPress={() => setCustomizing({ ...customizing, style: style.id })}>
            {customizing.style === style.id && <Check size={19} color="#FFFFFF" />}</Pressable><Caption localize size={10}>{style.name}</Caption></View>)}</View>
        <Btn3D label="Save identity" material="teal" onPress={() => { if (result(() => useGameStore.getState().customizeCityDistrict(customizing.district, customizing.name, customizing.style), 'District identity saved')) setCustomizing(null); }} />
      </View>}
    </Modal3D>
    {operations && <OperationsModal initialSection="deliveries" onClose={() => setOperations(false)} />}
  </View>;
}
const CityNextMove = memo(function CityNextMove({ district, onPeople, onProperties }: { district: DistrictId; onPeople: () => void; onProperties: () => void }) {
  const now = useScreenNow(30_000), ink = useInk();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 420 || fontScale > 1.2;
  const state = useGameStore(useShallow(s => ({ life: s.cityLife, owned: s.ownedProperties })));
  const campaign = state.life.campaign, stage = CITY_CAMPAIGN[campaign.chapter];
  const activeDistrict = campaign.district ?? district, hasProperty = districtOwnedCount(state.owned, activeDistrict) > 0;
  const contact = stage && CITY_CONTACTS[stage.contact], waiting = campaign.nextAt > now;
  if (!stage) return <View style={s.nextMove}><Sparkles size={24} color={ink.good} /><View style={s.flex}><Label localize size={9}>CHRONICLE COMPLETE</Label><ValueSm localize size={15}>Your landmark is part of the city</ValueSm></View></View>;
  return <Panel padding={12} bodyStyle={[s.nextMoveAction, stacked && s.nextMoveStack]}>
    <View style={s.nextMoveText}><CityContactArt id={stage.contact} color={contact.color} />
    <View style={s.flex}><Label localize size={9}>{!hasProperty ? 'FIRST LOCAL CONNECTION' : waiting ? 'CONTACT RETURNING' : 'NEXT CITY DECISION'}</Label>
      <ValueSm size={15}>{!hasProperty ? cityDistrictName(state.life, activeDistrict) : stage.title}</ValueSm>
      <Caption localize size={11}>{!hasProperty ? 'No property in this district yet' : waiting ? <GameLocalizedMessage2 message={"{{v1}} / {{v2}}m"} values={{v1: (contact.name), v2: (Math.ceil((campaign.nextAt - now) / 60_000))}} /> : <GameLocalizedMessage2 message={"{{v1}} / Chapter {{v2}} of {{v3}}"} values={{v1: (contact.name), v2: (campaign.chapter + 1), v3: (CITY_CAMPAIGN.length)}} />}</Caption></View>
    </View>
    <Btn3D size="sm" material="teal" label={hasProperty ? 'Open next city decision' : 'Find a district property'}
      fullWidth={stacked} onPress={hasProperty ? onPeople : onProperties} />
  </Panel>;
});
const DistrictDesk = memo(function DistrictDesk({ district, onConfirm, onOpen }: { district: DistrictId; onConfirm: (value: Confirmation) => void; onOpen: (destination: CityDestination) => void }) {
  const { guided } = useGuidedView();
  const ink = useInk(), now = useScreenNow(5000);
  const state = useGameStore(useShallow(s => ({ life: s.cityLife, owned: s.ownedProperties, stock: s.warehouseStock, cash: s.money,
    local: s.livingDistricts[district], pressure: s.rivalStrategy.pressure[district] ?? 0, research: s.completedResearch.length })));
  const identity = state.life.districts[district] ?? freshCityDistrict(), local = state.local ?? newDistrictState(), owned = districtOwnedCount(state.owned, district) > 0;
  const [reviewedPlan, setReviewedPlan] = useState<CityPlanId>(identity.plan ?? 'community');
  const recoveryCost = cityCapitalCost(state.owned, district, 12), recoveryEligible = cityRecoveryEligible(state.owned, district, local, state.pressure);
  if (!owned) return <View style={s.empty}><Building2 size={26} color={ink.muted} /><ValueSm localize>District awaiting its first property</ValueSm>
    <Btn3D label="Browse properties" material="blue" onPress={() => onOpen('properties')} /></View>;
  return <>
    <Panel padding={12}><View style={s.row}><View style={s.flex}><Label localize size={9}>PROPERTY INCOME</Label>
      <ValueSm size={19} ink={districtIncomeMultiplier(local) >= 1 ? 'good' : 'warn'}>{Math.round(districtIncomeMultiplier(local) * 100)}%</ValueSm>
      <Caption localize size={11}>Local conditions affect income from properties in this district.</Caption></View>
      <Building2 size={25} color={ink.good} /></View></Panel>
    <LivingDistrictsPanel key={district} district={district} initiallyExpanded />
    {!!identity.planning && <CityJobProgress job={identity.planning} label={`${CITY_PLANS[identity.planning.plan].name} construction`} />}
    <AdvancedOptions key={guided ? 'guided' : 'full'} title="District development" summary="Long-term plans that need money and materials" initiallyOpen={!guided}>
    <View style={s.row}><ValueSm localize size={16}>District masterplan</ValueSm><Caption localize size={11}>{identity.plan ? <GameLocalizedMessage translateValues={["v1"]} message={"{{v1}} / {{v2}} of 3"} values={{v1: (CITY_PLANS[identity.plan].name), v2: (identity.level)}} /> : 'No plan commissioned'}</Caption></View>
    <View style={s.planChoices}>{(Object.keys(CITY_PLANS) as CityPlanId[]).map(plan => <Pressable key={plan} accessibilityRole="tab" accessibilityLabel={`Review ${CITY_PLANS[plan].name} plan`}
      accessibilityState={{ selected: reviewedPlan === plan }} onPress={() => setReviewedPlan(plan)} style={[s.planChoice, { borderColor: reviewedPlan === plan ? ink.good : `${ink.muted}66` }]}>
      {planIcon(plan, reviewedPlan === plan ? ink.good : ink.muted)}<ValueSm localize size={12} style={s.flex}>{CITY_PLANS[plan].name}</ValueSm>
      {identity.plan === plan && <Check size={14} color={ink.good} />}
    </Pressable>)}</View>
    {[reviewedPlan].map(plan => {
      const rule = CITY_PLANS[plan], quote = cityPlanQuote(state.life, state.owned, district, plan), completed = identity.plan === plan && identity.level >= 3;
      const missing = Math.max(0, quote.qty - (state.stock[quote.good] ?? 0));
      const reason = completed ? 'Fully developed' : identity.planning || identity.recovery ? 'District work underway' : quote.level > 1 && !state.research ? 'One research completion required'
        : missing ? `Need ${missing} ${FINISHED_GOODS[quote.good].name}` : state.cash.lt(quote.cost) ? 'More capital required' : null;
      return <View key={plan} style={s.planReview}>
        <View style={s.row}>{planIcon(plan, ink.good)}<View style={s.flex}><ValueSm localize size={15}>{rule.name}</ValueSm><Caption localize size={11}>{rule.tagline}</Caption></View>
          {identity.plan === plan && <Label localize size={9} ink="good"><GameLocalizedMessage message={"Level {{v1}}"} values={{v1: (identity.level)}} /></Label>}</View>
        <Caption size={11}>{Object.entries(rule.target).map(([metric, points]) => `${metric} ${points! >= 0 ? '+' : ''}${points} / level`).join(' / ')}</Caption>
        <View style={s.row}><Caption localize size={10}><GameLocalizedMessage2 message={"{{v1}} {{v2}} / {{v3}}m"} values={{v1: (quote.qty), v2: (FINISHED_GOODS[quote.good].name), v3: (quote.durationMs / 60_000)}} translateValues={["v2"]} /></Caption><ValueSm size={13}>{fmt(quote.cost)}</ValueSm></View>
        <Btn3D label={completed ? 'Developed' : identity.plan === plan ? `Develop level ${quote.level}` : 'Commission plan'} material={completed ? 'steel' : rule.material} size="sm"
          accessibilityLabel={`Commission ${rule.name} masterplan`} disabled={!!reason} onPress={() => onConfirm({ title: `Commission ${rule.name}?`,
            description: `${fmt(quote.cost)} and ${quote.qty} ${FINISHED_GOODS[quote.good].name} are committed now. Completion in ${quote.durationMs / 60_000} minutes.${identity.plan && identity.plan !== plan ? ' This replaces the current masterplan at level 1; benefits do not stack.' : ''} No refund after commissioning.`,
            action: () => useGameStore.getState().commissionCityPlan(district, plan) })} />
        {!!reason && <Caption size={10} ink={completed ? 'good' : 'warn'}>{reason}</Caption>}
        {!!missing && !completed && <Btn3D label="Source materials" material="steel" size="sm" onPress={() => onOpen('industry')} />}
      </View>;
    })}
    </AdvancedOptions>
    <View style={s.section}><View style={s.row}><HeartHandshake size={20} color={ink.good} /><ValueSm localize size={16} style={s.flex}>The comeback crew</ValueSm></View>
      {identity.recovery ? <CityJobProgress job={identity.recovery} label="Recovery work" /> : <>
        <Caption localize size={12}>{recoveryEligible ? 'A district setback has opened a recovery contract.' : 'District stable / No recovery contract needed'}</Caption>
        {recoveryEligible && <><Caption localize size={11}>Condition +20 / morale +8 / reputation +4 / rival pressure -6</Caption><Caption localize size={11}><GameLocalizedMessage2 message={"{{v1}} / 4 Structural Steel / 3m"} values={{v1: (fmt(recoveryCost))}} /></Caption>
          <Btn3D label="Assign recovery crew" material="green" size="sm" disabled={!!identity.planning || identity.nextRecoveryAt > now || state.cash.lt(recoveryCost) || (state.stock.steel ?? 0) < 4}
            onPress={() => onConfirm({ title: 'Start a district comeback?', description: `Commit ${fmt(recoveryCost)} and 4 Structural Steel. Repairs affect currently acquired properties after 3 minutes. No legal debts are erased.`, action: () => useGameStore.getState().startCityRecovery(district) })} />
          {identity.nextRecoveryAt > now && <Caption localize size={10}><GameLocalizedMessage2 message={"Next crew in {{v1}}m"} values={{v1: (Math.ceil((identity.nextRecoveryAt - now) / 60_000))}} /></Caption>}</>}
      </>}
    </View>
  </>;
});
const PeopleDesk = memo(function PeopleDesk({ district, onConfirm }: { district: DistrictId; onConfirm: (value: Confirmation) => void }) {
  const now = useScreenNow(5000), state = useGameStore(useShallow(s => ({ life: s.cityLife, owned: s.ownedProperties, stock: s.warehouseStock, cash: s.money })));
  const campaign = state.life.campaign, stage = CITY_CAMPAIGN[campaign.chapter], activeDistrict = campaign.district ?? district;
  const contact = stage && CITY_CONTACTS[stage.contact], relationship = stage && state.life.contacts[stage.contact];
  return <>
    <View style={s.row}><Newspaper size={20} color="#55AA96" /><View style={s.flex}><Label localize size={9}>THE DISTRICT CHRONICLE</Label><ValueSm size={18}>{cityDistrictName(state.life, activeDistrict)}</ValueSm></View>
      <ValueSm size={12}>{Math.min(CITY_CAMPAIGN.length, campaign.chapter + 1)}/{CITY_CAMPAIGN.length}</ValueSm></View>
    <Bar3D value={campaign.chapter / CITY_CAMPAIGN.length} material="teal" height={7} />
    {stage && contact && relationship ? <>
      <View style={s.contactLead}><CityContactArt id={stage.contact} color={contact.color} /><View style={s.flex}><Label size={9}>{contact.role}</Label><ValueSm size={18}>{contact.name}</ValueSm><Caption localize><GameLocalizedMessage2 message={"Trust {{v1}} / 100"} values={{v1: (Math.round(relationship.trust))}} /></Caption></View></View>
      <ValueSm localize size={19}>{stage.title}</ValueSm><Caption localize size={13}>{relationship.trust >= 65 ? stage.familiar : stage.opening}</Caption>
      {!!relationship.memories.length && <Caption localize size={11} ink="good"><GameLocalizedMessage2 message={"Remembered: {{v1}}"} values={{v1: (relationship.memories[0])}} /></Caption>}
      {campaign.nextAt > now && <Caption localize ink="warn"><GameLocalizedMessage2 message={"Next conversation in {{v1}}m"} values={{v1: (Math.ceil((campaign.nextAt - now) / 60_000))}} /></Caption>}
      {stage.choices.map(choice => {
        const quote = cityStoryQuote(state.owned, activeDistrict, choice, relationship.trust), cost = quote.cost, goods = choice.goods;
        const reason = !districtOwnedCount(state.owned, activeDistrict) ? 'Acquire a campaign-district property' : campaign.nextAt > now ? 'Contact en route'
          : state.cash.lt(cost) ? 'More capital required' : goods && (state.stock[goods.id] ?? 0) < goods.qty ? `Need ${goods.qty} ${FINISHED_GOODS[goods.id].name}` : null;
        return <Panel padding={12} key={choice.id} style={s.plan}><ValueSm localize size={15}>{choice.label}</ValueSm><Caption localize size={11}>{choice.detail}</Caption>
          {!!quote.discount && cost > 0 && <Caption localize size={10} ink="good"><GameLocalizedMessage2 message={"Trusted-contact terms / {{v1}}% less capital"} values={{v1: (Math.round(quote.discount * 100))}} /></Caption>}
          {!!quote.surcharge && cost > 0 && <Caption localize size={10} ink="warn">Low-trust terms / 10% more capital</Caption>}
          <View style={s.row}><Caption size={11}>{cost ? fmt(cost) : 'No cash cost'}{goods ? ` / ${goods.qty} ${FINISHED_GOODS[goods.id].name}` : ''}</Caption>
            <Btn3D label="Choose" accessibilityLabel={`Choose ${choice.label}`} material="teal" size="sm" disabled={!!reason}
              onPress={() => onConfirm({ title: choice.label + '?', description: `${choice.detail}. ${cost ? fmt(cost) + ' is committed now.' : 'No cash is spent.'}${goods ? ` ${goods.qty} ${FINISHED_GOODS[goods.id].name} will be consumed.` : ''} This decision stays in the city chronicle.`,
                action: () => useGameStore.getState().chooseCityStory(activeDistrict, campaign.chapter, choice.id) })} /></View>
          {!!reason && <Caption size={10} ink="warn">{reason}</Caption>}
        </Panel>;
      })}
    </> : <View style={s.section}><Sparkles size={27} color="#E2BA56" /><ValueSm localize size={20}>The first city chronicle is complete</ValueSm><Caption localize>Your choices remain in contact memories and the local landmark.</Caption></View>}
    <ValueSm localize size={16}>The people behind the city</ValueSm>
    {Object.entries(CITY_CONTACTS).map(([id, person]) => { const memory = state.life.contacts[id as keyof typeof CITY_CONTACTS];
      return <View key={id} style={s.contactRow}><CityContactArt id={id} color={person.color} /><View style={s.flex}><ValueSm size={14}>{person.name}</ValueSm>
        <Caption localize size={10}><GameLocalizedMessage2 message={"{{v1}} / Trust {{v2}}"} values={{v1: (person.role), v2: (Math.round(memory.trust))}} /></Caption>{memory.memories.map((line, i) => <Caption key={i} size={10}>{line}</Caption>)}</View></View>;
    })}
  </>;
});
const SupplyDesk = memo(function SupplyDesk({ onOpen, onFreight, onCommerceConfirm }: { onOpen: (destination: CityDestination) => void; onFreight: () => void; onCommerceConfirm: (value: CommerceConfirmation) => void }) {
  const [section, setSection] = useState('local');
  const state = useGameStore(useShallow(s => ({ facilities: s.facilities, stock: s.warehouseStock, fuel: s.fuelReserve > 0,
    vehicles: FLEET_CATALOG.reduce((sum, f) => sum + operatingFleetCount(s, f.id), 0), capacity: s.getWarehouseCapacity() })));
  const lines = useMemo(() => citySupplyLines(state.facilities, state.stock, state.vehicles, state.fuel ? 1 : 0, state.capacity), [state.facilities, state.stock, state.vehicles, state.fuel, state.capacity]);
  return <><Tabs3D tabs={[{ key: 'local', label: 'Industry' }, { key: 'exchange', label: 'Trade' }, { key: 'companies', label: 'Companies' }]} active={section} onChange={setSection} material="teal" />
    {section !== 'local' ? <CommerceDesk mode={section as 'exchange' | 'companies'} onConfirm={onCommerceConfirm} /> : <>
    <View style={s.row}><Factory size={21} color="#4EA38B" /><ValueSm localize size={19} style={s.flex}>The working city</ValueSm></View>
    <View style={s.metrics}><View style={s.metric}><Label localize size={9}>PRODUCTION LINES</Label><ValueSm size={20}>{lines.filter(l => l.producing).length}/{lines.length}</ValueSm></View>
      <View style={s.metric}><Label localize size={9}>AVAILABLE FLEET</Label><ValueSm size={20}>{state.vehicles}</ValueSm><Caption localize size={10} ink={state.fuel ? 'good' : 'bad'}>{state.fuel ? 'Fuel available' : 'Fuel depleted'}</Caption></View></View>
    <View style={s.row}><Btn3D label="Factories" material="blue" size="sm" style={s.flex} icon={<Factory size={14} color="#FFFFFF" />} onPress={() => onOpen('industry')} />
      <Btn3D label="Fleet" material="teal" size="sm" style={s.flex} icon={<Truck size={14} color="#FFFFFF" />} onPress={() => onOpen('transport')} />
      <IconBtn3D icon={<ChevronRight size={16} color="#FFFFFF" />} accessibilityLabel="Open freight contracts" size={34} onPress={onFreight} /></View>
    {!lines.length && <View style={s.empty}><Factory size={26} color="#6A9086" /><ValueSm localize>No production sites commissioned</ValueSm><Btn3D label="Heavy Industry" material="blue" onPress={() => onOpen('industry')} /></View>}
    {lines.map(line => { const def = INDUSTRY_FACILITIES.find(f => f.id === line.id)!;
      return <Panel key={line.id} padding={12} style={s.plan}><View style={s.row}><ValueSm size={15} style={s.flex}>{line.name}</ValueSm><Label size={9} ink={line.producing ? 'good' : 'warn'}>{line.status}</Label></View>
        <View style={s.flow}><View style={s.flowNode}><Label localize size={9}>INPUT</Label><ValueSm localize size={12}>{RAW_MATERIALS[def.inputMaterial].name}</ValueSm><Caption localize size={11}><GameLocalizedMessage message={"{{v1}} units"} values={{v1: (line.inputs.toLocaleString())}} /></Caption></View>
          <ChevronRight size={16} color="#7A969C" /><View style={s.flowNode}><Label localize size={9}>STORED OUTPUT</Label><ValueSm size={12}>{line.goodsName}</ValueSm><Caption localize size={11}><GameLocalizedMessage message={"{{v1}} units"} values={{v1: (line.held.toLocaleString())}} /></Caption></View></View>
        <View style={s.row}><Truck size={16} color={line.connected ? '#329C78' : '#8B9AA3'} /><Caption localize size={11} ink={line.connected ? 'good' : 'warn'}>{line.connected ? 'Fleet connection available' : !state.vehicles ? 'No operating fleet' : !state.fuel ? 'Fleet needs fuel' : 'No finished goods available'}</Caption>
          <View style={s.flex} /><Label size={9}>{line.route}</Label></View>
      </Panel>;
    })}
  </>}</>;
});
function AllianceLegacy() {
  const { data, error, loading } = useAllianceProjects(), navigate = useArmyNavigation(), ink = useInk();
  const p = data?.project;
  return <View style={s.section}><View style={s.row}><HeartHandshake size={21} color={ink.good} /><ValueSm localize size={17} style={s.flex}>Shared legacy</ValueSm></View>
    {p ? <View style={s.row}><Svg width={86} height={86} viewBox="-55 -65 110 110"><AllianceLandmarkArt level={p.level} /></Svg>
      <View style={s.flex}><Label localize size={9}><GameLocalizedMessage2 message={"ALLIANCE LANDMARK / LEVEL {{v1}}"} values={{v1: (p.level)}} /></Label><ValueSm size={15}>{ALLIANCE_LANDMARK_NAMES[p.level]}</ValueSm>
        <Caption localize size={11}><GameLocalizedMessage2 message={"{{v1}}/{{v2}} credits / {{v3}}/{{v4}} supplies"} values={{v1: (p.credits), v2: (p.credit_goal), v3: (p.supplies), v4: (p.supply_goal)}} /></Caption><Caption localize size={10}>{p.completes_at ? 'Construction underway' : p.level >= 3 ? 'Landmark complete' : 'Community funding open'}</Caption></View></View>
      : <Caption localize size={12}>{loading ? 'Connecting to the shared world...' : error ? 'Shared legacy unavailable on this server.' : 'No alliance landmark connected'}</Caption>}
    <View style={s.row}><Btn3D label="Joint operations" material="teal" size="sm" style={s.flex} onPress={() => navigate('operations')} />
      <Btn3D label="Shared world" material="blue" size="sm" style={s.flex} onPress={() => navigate('map')} /></View>
  </View>;
}
const LegacyDesk = memo(function LegacyDesk() {
  const life = useGameStore(s => s.cityLife), ink = useInk();
  return <><View style={s.row}><Sparkles size={21} color={ink.warn} /><ValueSm localize size={20} style={s.flex}>What the city remembers</ValueSm></View>
    {life.legacy.map(marker => <Panel key={marker.id} padding={14}><Label size={9}>{cityDistrictName(life, marker.district)}</Label><ValueSm localize size={18}>{marker.title}</ValueSm>
      <Caption localize size={11}><GameLocalizedMessage2 message={"Dedicated {{v1}}"} values={{v1: (new Date(marker.at).toLocaleDateString())}} /></Caption></Panel>)}
    {!life.legacy.length && <Caption localize size={12}>The district chronicle has not reached its first landmark.</Caption>}
    <AllianceLegacy />
    <ValueSm localize size={17}>The city journal</ValueSm>
    {!life.headlines.length && <Caption localize>No city decisions recorded yet.</Caption>}
    {life.headlines.map(report => <View key={report.id} style={s.journal}><Label size={9}>{cityDistrictName(life, report.district)} / {new Date(report.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Label>
      <ValueSm localize size={14}>{report.title}</ValueSm><Caption localize size={11}>{report.detail}</Caption></View>)}
  </>;
});
export const LivingCityPreview = memo(function LivingCityPreview({ onOpen }: { onOpen: () => void }) {
  const state = useGameStore(useShallow(s => ({ owned: s.ownedProperties, life: s.cityLife,
    rivalDistrict: s.rivalStrategy.plan?.district ?? null,
    freight: s.fuelReserve > 0 && FLEET_CATALOG.some(f => operatingFleetCount(s, f.id) > 0) })));
  return <View style={s.preview}><LivingCityScene owned={state.owned} life={state.life} selected="civic_quarter" freightActive={state.freight} rivalDistrict={state.rivalDistrict} compact />
    <Btn3D label="Living city" sublabel={`${state.life.campaign.chapter}/${CITY_CAMPAIGN.length} chronicle decisions / ${Object.values(state.life.districts).filter(d => d?.plan).length} masterplans`}
      material="teal" size="sm" fullWidth icon={<Building2 size={17} color="#FFFFFF" />} onPress={onOpen} /></View>;
});
export const CityChronicleBrief = memo(function CityChronicleBrief({ onOpen }: { onOpen: () => void }) {
  const life = useGameStore(s => s.cityLife), stage = CITY_CAMPAIGN[life.campaign.chapter];
  const contact = stage && CITY_CONTACTS[stage.contact];
  return <View style={s.chronicleBrief}><View style={s.contactLead}>
    {contact ? <CityContactArt id={stage.contact} color={contact.color} /> : <Sparkles size={32} color="#DDB751" />}
    <View style={s.flex}><Label localize size={9}>CITY CHRONICLE</Label><ValueSm localize size={15}>{stage?.title ?? 'Your city has a story'}</ValueSm>
      <Caption localize size={11}>{contact ? <GameLocalizedMessage message={"{{v1}} / Chapter {{v2}}"} values={{v1: (contact.name), v2: (life.campaign.chapter + 1)}} /> : 'District landmark dedicated'}</Caption></View>
    <IconBtn3D icon={<ChevronRight size={17} color="#FFFFFF" />} material="teal" accessibilityLabel="Open living city" size={36} onPress={onOpen} />
  </View></View>;
});
const s = StyleSheet.create({ fill: { flex: 1, minWidth: 0 }, flex: { flex: 1, minWidth: 0 }, tabBar: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 6 },
  content: { paddingHorizontal: 12, paddingTop: 6, paddingBottom: 36 }, body: { width: '100%', maxWidth: 960, alignSelf: 'center', gap: 13 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }, stack: { gap: 10 },
  nextMove: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#879D9A55' },
  nextMoveAction: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nextMoveStack: { flexDirection: 'column', alignItems: 'stretch' },
  nextMoveText: { flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  planChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  planChoice: { flexBasis: 132, flexGrow: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderWidth: 1, borderRadius: 6 },
  planReview: { gap: 12, paddingVertical: 12 },
  districtRail: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' }, districtChoice: { flexBasis: '47%', flexGrow: 1, minWidth: 0 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }, metric: { flexBasis: '46%', flexGrow: 1, minWidth: 0, gap: 6 },
  plan: { marginBottom: 0 }, planGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }, planGridItem: { flexBasis: 280, flexGrow: 1, minWidth: 0 },
  section: { gap: 10, paddingVertical: 14, borderTopWidth: 1, borderTopColor: '#879D9A55' },
  empty: { paddingVertical: 24, alignItems: 'center', gap: 14 }, contactLead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  contactRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#879D9A44' },
  flow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10 }, flowNode: { flex: 1, minWidth: 0, gap: 4 },
  journal: { gap: 5, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#879D9A44' }, preview: { gap: 8 }, chronicleBrief: { paddingVertical: 10, marginBottom: 12 },
  inputWell: { padding: 12 }, input: { fontSize: 16, minHeight: 42 }, swatchWrap: { alignItems: 'center', gap: 5, minWidth: 70 },
  swatch: { width: 38, height: 38, borderRadius: 6, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#668279' } });
