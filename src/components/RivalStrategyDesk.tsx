import React, { memo, useState } from 'react';
import { View } from 'react-native';
import { Flag, Handshake, ShieldCheck } from 'lucide-react-native';
import { useGameStore } from '../store/gameStore';
import { useScreenNow } from '../context/ClockContext';
import { RIVAL_CATALOG } from '../data/rivals';
import { LIVING_DISTRICTS } from '../data/livingDistricts';
import { rivalResponseQuote, RIVAL_MOVES, RIVAL_RESPONSES, RIVAL_OUTCOMES, type RivalResponse } from '../data/rivalStrategies';
import { Panel, Btn3D, Caption, ValueSm, Label, Bar3D, useInk } from './ui3d';
import { useToast, ConfirmDialog } from './ui';
import { fmt } from '../theme/tokens';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../i18n/LocalizedText";



export const RivalStrategyDesk = memo(function RivalStrategyDesk({ onOperations }: { onOperations: (section: 'leases' | 'deliveries') => void }) {
  const rivalry = useGameStore(s => s.rivalStrategy), owned = useGameStore(s => s.ownedProperties), leases = useGameStore(s => s.tenantLeases);
  const money = useGameStore(s => s.money), contracts = useGameStore(s => s.engagementCareer.contracts);
  const now = useScreenNow(5000), ink = useInk(), toast = useToast();
  const [choice, setChoice] = useState<{ planId: number; response: RivalResponse; cost: number } | null>(null);
  const [expanded, setExpanded] = useState(false);
  const plan = rivalry.plan, rival = plan ? RIVAL_CATALOG.find(r => r.id === plan.rivalId) : null;
  if (!Object.values(owned).some(p => p.count > 0)) return null;
  return <><Panel title="Competitive intelligence" headerTone={plan ? 'gold' : 'teal'} padding={14}>
    <View style={{ gap: 10 }}>
      {plan && rival ? <>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Flag size={18} color={ink.warn} /><ValueSm localize style={{ flex: 1 }}>{rival.name}</ValueSm></View>
        <Caption localize><GameLocalizedMessage message={"{{v1}} / {{v2}} strategy / Simulated competitor"} values={{v1: (rival.title), v2: (rival.personality)}} translateValues={["v1"]} /></Caption>
        <Label localize>{RIVAL_MOVES[plan.kind].name}</Label><Caption localize>{RIVAL_MOVES[plan.kind].detail}</Caption>
        <Caption localize><GameLocalizedMessage2 message={"{{v1}} / Pressure {{v2}}/30"} values={{v1: (LIVING_DISTRICTS.find(d => d.id === plan.district)?.name), v2: (rivalry.pressure[plan.district] ?? 0)}} translateValues={["v1"]} /></Caption>
        <Bar3D height={6} material="gold" value={Math.max(0, Math.min(1, (plan.deadlineAt - now) / (plan.deadlineAt - plan.openedAt)))} />
        <Caption localize ink="warn"><GameLocalizedMessage message={"{{v1}}m to respond / Unanswered: district {{v2}} decreases by 3-6 points"} values={{v1: (Math.max(0, Math.ceil((plan.deadlineAt - now) / 60000))), v2: (RIVAL_MOVES[plan.kind].metric)}} /></Caption>
        {(plan.kind === 'contracts' ? ['deliver', 'negotiate'] : ['service', 'specialize', 'price', 'negotiate']).map(key => {
          const response = key as RivalResponse, quote = rivalResponseQuote(plan, response, { ownedProperties: owned, tenantLeases: leases, contracts }, now);
          const reason = now >= plan.deadlineAt ? 'Resolution pending' : quote.reason ?? (money.lt(quote.cost) ? 'Not enough business cash' : null);
          return <View key={key} style={{ gap: 4 }}><Btn3D label={RIVAL_RESPONSES[response]} size="sm" material={response === 'negotiate' ? 'gold' : 'teal'}
            icon={response === 'negotiate' ? <Handshake size={15} color="#FFFFFF" /> : <ShieldCheck size={15} color="#FFFFFF" />} disabled={!!reason}
            sublabel={quote.cost ? fmt(quote.cost) : response === 'price' ? 'Active district rents -0.05x' : 'Existing performance / No fee'}
            onPress={() => setChoice({ planId: plan.id, response, cost: quote.cost })} /><Caption localize size={10}>{quote.outcome.label}</Caption>{reason && <Caption localize size={10}>{reason}</Caption>}</View>;
        })}
        <Btn3D label={plan.kind === 'contracts' ? 'Open freight contracts' : 'Manage district leases'} material="steel" size="sm" onPress={() => onOperations(plan.kind === 'contracts' ? 'deliveries' : 'leases')} />
      </> : <Caption localize>No announced rival move. Your district operations continue.</Caption>}
      {Object.entries(rivalry.agreements ?? {}).filter(([, agreement]) => agreement && agreement.until > now).map(([district, agreement]) =>
        <Caption localize key={district} size={11} ink="good"><GameLocalizedMessage2 message={"{{v1}} / {{v2}} / {{v3}}m protected"} values={{v1: (LIVING_DISTRICTS.find(d => d.id === district)?.name), v2: (RIVAL_RESPONSES[agreement!.response]), v3: (Math.ceil((agreement!.until - now) / 60_000))}} translateValues={["v1"]} /></Caption>)}
      {!!rivalry.reports.length && <Btn3D label={expanded ? 'Hide rival reports' : 'Recent rival reports'} size="sm" material="steel" onPress={() => setExpanded(v => !v)} />}
      {expanded && rivalry.reports.slice(0, 4).map(report => <View key={report.id} style={{ gap: 4, paddingVertical: 6 }}><ValueSm localize size={12}>{report.title}</ValueSm><Caption localize size={11}>{report.detail}</Caption><Caption size={10}>{new Date(report.at).toLocaleString()}{report.amount ? ` / ${fmt(report.amount)}` : ''}</Caption></View>)}
    </View>
  </Panel><ConfirmDialog visible={!!choice} title={choice ? RIVAL_RESPONSES[choice.response] : ''}
    description={choice ? `${RIVAL_OUTCOMES[choice.response].label}. Cost ${fmt(choice.cost)}. ${choice.response === 'price' ? 'Rent concessions last until lease expiry and cannot be undone.' : 'No cash reward.'}` : ''}
    confirmLabel="Confirm response" onCancel={() => setChoice(null)} onConfirm={() => {
      if (!choice) return;
      const result = useGameStore.getState().respondRivalStrategy(choice.planId, choice.response); setChoice(null);
      toast.show({ variant: result.ok ? 'success' : 'warning', title: result.ok ? 'Rival move answered' : 'Response unavailable', subtitle: result.ok ? undefined : result.reason, dismissAfter: 1500 });
    }} /></>;
});
