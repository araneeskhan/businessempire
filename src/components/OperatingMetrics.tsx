import React, { memo } from 'react';
import { View } from 'react-native';
import { useGameStore } from '../store/gameStore';
import { PROPERTY_CATALOG, getPropertyBaseNetPerSecond } from '../data/properties';
import { districtForProperty, districtIncomeMultiplier } from '../data/livingDistricts';
import { isLeaseActive, leaseIncomeMultiplier, propertyOccupiedUnits } from '../data/empireOperations';
import { useScreenNow } from '../context/ClockContext';
import { Caption, Label, ValueSm, Bar3D } from './ui3d';
import { fmt } from '../theme/tokens';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";


export const OperatingMetrics = memo(function OperatingMetrics() {
  const owned = useGameStore(s => s.ownedProperties), districts = useGameStore(s => s.livingDistricts), leases = useGameStore(s => s.tenantLeases);
  const legalDebt = useGameStore(s => s.legalDebt), arrears = useGameStore(s => s.taxArrears), loans = useGameStore(s => s.loans);
  const enterprises = useGameStore(s => s.enterprises), now = useScreenNow(30_000);
  let baseline = 0, largest = 0, largestName = '', units = 0, occupied = 0, activeLeases = 0;
  for (const [id, property] of Object.entries(owned)) {
    const def = PROPERTY_CATALOG.find(p => p.id === id); if (!def || property.count < 1) continue;
    const district = districtForProperty(id), local = district ? districts[district] : undefined;
    const lease = leases[id];
    if (isLeaseActive(lease, now)) activeLeases++;
    const share = getPropertyBaseNetPerSecond(def, property, enterprises.includes(id)) * districtIncomeMultiplier(local) * leaseIncomeMultiplier(lease, property, now);
    baseline += share; if (share > largest) { largest = share; largestName = def.name; }
    units += property.count;
    occupied += propertyOccupiedUnits(property, lease, now, local?.occupancy);
  }
  const concentration = baseline > 0 ? largest / baseline : 0;
  return <View style={{ gap: 10, paddingVertical: 12 }}><Label localize>Operating exposure</Label>
    <ValueSm localize><GameLocalizedMessage message={"{{v1}} / hr property operating baseline"} values={{v1: (fmt(baseline * 3600))}} /></ValueSm>
    <Caption localize><GameLocalizedMessage message={"{{v1}}% occupied / {{v2}} active lease portfolios"} values={{v1: (units ? Math.round(occupied / units * 100) : 0), v2: (activeLeases)}} /></Caption>
    <Caption localize ink={concentration > 0.65 ? 'warn' : 'primary'}><GameLocalizedMessage message={"{{v1}} / {{v2}}% of property operating income"} values={{v1: (largestName || 'No property exposure'), v2: (Math.round(concentration * 100))}} translateValues={['v1']} /></Caption>
    <Bar3D value={concentration} material={concentration > 0.65 ? 'gold' : 'teal'} height={5} />
    <Caption localize><GameLocalizedMessage message={"Outstanding liabilities {{v1}}"} values={{v1: (fmt(legalDebt + (arrears ?? 0) + loans.reduce((sum, loan) => sum + loan.totalDue, 0)))}} /></Caption>
    <Caption localize>Operating baseline excludes empire-wide and temporary modifiers.</Caption>
  </View>;
});
