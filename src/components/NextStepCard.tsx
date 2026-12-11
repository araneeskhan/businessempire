import React, { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { ArrowRight, CheckCircle2, Circle } from 'lucide-react-native';
import { useGameStore } from '../store/gameStore';
import { journeyProgress, nextJourneyStep } from '../data/playerJourney';
import { getActivePropertyDiscount, propertyUpgradeDiscount } from '../store/slices/propertiesSlice';
import { PROPERTY_CATALOG } from '../data/properties';
import { PropertyDetailModal } from './PropertyDetailModal';
import { PropertyWorkProgress } from './PropertyWorkProgress';
import { Panel, Btn3D, T3D, Caption, Label, useInk } from './ui3d';
import { t, useLanguage } from '../i18n';
import { fmt } from '../theme/tokens';
import { useShallow } from 'zustand/react/shallow';
import { toNumberSafe } from '../lib/num';

export function NextStepCard({ onExplore }: { onExplore: () => void }) {
  const language = useLanguage();
  const [selected, setSelected] = useState<string | null>(null);
  const state = useGameStore(useShallow(s => ({ money: s.money, xp: s.xp, prestigeCount: s.prestigeCount,
    ownedProperties: s.ownedProperties, ownedFleets: s.ownedFleets, facilities: s.facilities,
    activeContracts: s.activeContracts, stockHoldings: s.stockHoldings, enterprises: s.enterprises,
    pendingPropertyPurchases: s.pendingPropertyPurchases, propertyUpgrades: s.propertyUpgrades, propertyRefurbishments: s.propertyRefurbishments })));
  const buyDiscount = useGameStore(getActivePropertyDiscount);
  const upgradeDiscount = useGameStore(propertyUpgradeDiscount);
  const step = nextJourneyStep(state, buyDiscount, upgradeDiscount);
  const progress = journeyProgress(state);
  const def = PROPERTY_CATALOG.find(p => p.id === step.propertyId);
  const title = step.kind === 'waiting' ? step.workKind === 'refurbishment' ? 'Your property is being refurbished'
    : step.workKind === 'upgrade' ? 'Your property upgrade is underway' : 'Your business is getting ready'
    : step.kind === 'expand' ? 'Ready for something new?'
    : step.kind === 'upgrade' ? 'Make your business earn more'
    : progress.bought ? 'Grow to three properties' : 'Buy your first business';
  const body = step.kind === 'waiting' ? step.workKind === 'refurbishment' ? 'Current income continues while your property is repaired.'
    : step.workKind === 'upgrade' ? 'Current income continues. The upgrade applies when work finishes.' : 'Work finishes automatically. New income applies when it is complete.'
    : step.kind === 'expand' ? 'Keep growing your properties, or try one new business area.'
    : step.kind === 'upgrade' ? 'An upgrade raises income from the properties you already own.'
    : 'Your businesses earn automatically. Reinvest that income when you are ready.';
  return <>
    <Panel padding={14} radius={8}>
      <Label localize>Your next step</Label>
      <View style={s.heading}>
        <View style={s.copy}><T3D localize variant="heading" size={17}>{title}</T3D><Caption localize size={12} ink="soft" style={s.description}>{body}</Caption></View>
        {def?.image && <Image source={def.image} style={s.image} resizeMode="contain" accessible={false} />}
      </View>
      {def && <>
        <T3D localize variant="value" size={15}>{def.name}</T3D>
        {step.kind === 'waiting' ? <PropertyWorkProgress propertyId={def.id} /> : <View style={s.numbers}>
          <Caption>{t('Cost: {{amount}}', { amount: fmt(step.cost) })}</Caption>
          <T3D variant="value" size={14} ink="good">{t('Base income: +{{amount}}/s', { amount: fmt(step.incomeGain) })}</T3D>
          {!step.affordable && <Caption ink="warn">{t('Save {{amount}} more', { amount: fmt(Math.max(0, step.cost - toNumberSafe(state.money))) })}</Caption>}
        </View>}
      </>}
      <Btn3D label={step.kind === 'expand' ? 'Explore businesses' : step.kind === 'waiting' ? 'View progress' : 'Review this choice'} material="teal" fullWidth size="sm"
        trailing={<ArrowRight size={16} color="#FFFFFF" style={language.rtl ? { transform: [{ rotate: '180deg' }] } : undefined} />}
        onPress={() => def ? setSelected(def.id) : onExplore()} />
      <JourneyChecklist progress={progress} />
    </Panel>
    {selected && <PropertyDetailModal propertyId={selected} onClose={() => setSelected(null)} />}
  </>;
}

function JourneyChecklist({ progress }: { progress: ReturnType<typeof journeyProgress> }) {
  const ink = useInk();
  return <View style={s.steps}>{[
        ['Own a business', progress.bought], ['Upgrade once', progress.improved], ['Own three properties', progress.expanded],
      ].map(([label, done]) => <View key={String(label)} style={s.step} accessible
        accessibilityLabel={`${t(String(label))}: ${t(done ? 'Complete' : 'In progress')}`}>
        <View accessible={false}>{done ? <CheckCircle2 size={15} color={ink.good} /> : <Circle size={15} color={ink.muted} />}</View>
        <Caption localize size={11} ink={done ? 'good' : 'muted'} align="center" containerStyle={s.stepLabel}>{String(label)}</Caption>
      </View>)}</View>;
}

const s = StyleSheet.create({ heading: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8, marginBottom: 12 },
  copy: { flex: 1, minWidth: 0, gap: 6 }, description: { lineHeight: 18 }, image: { width: 54, height: 62 },
  numbers: { gap: 5, marginTop: 8, marginBottom: 12 },
  steps: { flexDirection: 'row', gap: 8, marginTop: 14 }, step: { flex: 1, minWidth: 0, alignItems: 'center', gap: 5 },
  stepLabel: { alignSelf: 'stretch', minWidth: 0 } });
