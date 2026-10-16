import React, { memo, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { ChartNoAxesCombined, ChevronDown, ChevronUp } from 'lucide-react-native';
import { useGameStore } from '../store/gameStore';
import { useScreenNow } from '../context/ClockContext';
import { PROPERTY_CATALOG, propertyConditionMultiplier } from '../data/properties';
import { districtForProperty, districtIncomeMultiplier } from '../data/livingDistricts';
import { leaseIncomeMultiplier } from '../data/empireOperations';
import { propertySpecialization, leaseOperatingCostRate } from '../data/propertySpecializations';
import { Btn3D, Caption, Label, ValueSm, useInk } from './ui3d';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";


export const IncomeDrivers = memo(function IncomeDrivers() {
  const [open, setOpen] = useState(false), ink = useInk();
  return <View style={s.body}><Btn3D label="Property income drivers" size="sm" material="steel"
    icon={open ? <ChevronUp size={16} color="#FFFFFF" /> : <ChevronDown size={16} color="#FFFFFF" />} onPress={() => setOpen(v => !v)} />
    {open && <><View style={s.row}><ChartNoAxesCombined size={17} color={ink.good} /><ValueSm localize size={14}>What affects your rent</ValueSm></View><DriverRows /></>}
  </View>;
});
function DriverRows() {
  const properties = useGameStore(s => s.ownedProperties), districts = useGameStore(s => s.livingDistricts), leases = useGameStore(s => s.tenantLeases);
  const now = useScreenNow(5000), owned = PROPERTY_CATALOG.filter(p => properties[p.id]?.count);
  return <>
    {!owned.length && <Caption localize>No acquired properties yet.</Caption>}
    {owned.map(def => {
      const property = properties[def.id], districtId = districtForProperty(def.id), district = districtId ? districts[districtId] : undefined;
      const condition = propertyConditionMultiplier(property.condition), local = districtIncomeMultiplier(district), lease = leaseIncomeMultiplier(leases[def.id], property, now);
      return <View key={def.id} style={s.entry}><ValueSm localize size={12}>{def.name}</ValueSm>
        <View style={s.row}><Factor name="CONDITION" value={condition} /><Factor name="DISTRICT" value={local} /><Factor name="LEASE" value={lease} /></View>
        {leases[def.id]?.expiresAt > now && <Caption localize size={10}><GameLocalizedMessage translateValues={["v1"]} message={"{{v1}} / {{v2}}% operating service charge included in lease factor"} values={{v1: (propertySpecialization(leases[def.id].specialization)?.name ?? 'Flexible leasing'), v2: (Math.round(leaseOperatingCostRate(leases[def.id]) * 100))}} /></Caption>}
        <Caption size={10}>{(property.condition ?? 100) < 75 ? 'Wear is reducing rent. ' : ''}{leases[def.id]?.expiresAt > now
          ? property.carePolicy !== leases[def.id].service && property.carePolicy !== 'full_service' ? 'Care is below the signed service commitment.' : 'Signed tenant terms are active.'
          : 'No active tenant lease.'}{district && district.occupancy < 60 ? ' Local vacancies are weighing on district income.' : ''}</Caption>
      </View>;
    })}
    <Caption localize size={10}>These factors multiply property rent. Maintenance, care costs, market events, upgrades, global bonuses and tax are accounted for separately.</Caption>
  </>;
}
function Factor({ name, value }: { name: string; value: number }) {
  return <View style={s.factor}><Label localize size={8}>{name}</Label><ValueSm localize size={14} ink={value < 0.999 ? 'warn' : value > 1.001 ? 'good' : 'primary'}><GameLocalizedMessage message={"x{{v1}}"} values={{v1: (value.toFixed(2))}} /></ValueSm></View>;
}
const s = StyleSheet.create({ body: { gap: 10, paddingVertical: 8 }, row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  entry: { gap: 6, paddingVertical: 8 }, factor: { flex: 1, minWidth: 70, gap: 4 } });
