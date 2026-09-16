const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', 'utf8');

// 1. Imports
if (!text.includes('import { haptics }')) {
    text = text.replace("import { useToast", "import { haptics } from '../theme/haptics';\nimport { useToast");
}

// 2. Add toast to OverviewTab
text = text.replace("const OverviewTab = memo(function OverviewTab() {", "const OverviewTab = memo(function OverviewTab() {\n  const toast = useToast();");

// 3. Update Fuel Market UI (safely)
text = text.replace(
  /<T3D variant="heading" size=\{15\} style=\{s.sectionHead\}>Global Fuel Market<\/T3D>[\s\S]*?<View style=\{s.rowBetween\}>\s*<Btn3D label="Buy 10k Gal"/,
  `<T3D variant="heading" size={15} style={s.sectionHead}>Global Fuel Market</T3D>
      <Panel padding={12} style={{ marginBottom: 16 }}>
        <View style={s.rowBetween}>
          <Label>Current Price</Label>
          <ValueSm size={15} ink="money">\${currentFuelPrice.toFixed(2)} / Gal</ValueSm>
        </View>
        <Caption size={11} style={{ marginBottom: 12 }}>Prices fluctuate randomly. Time your purchases to save money!</Caption>
        
        <Well style={{ marginBottom: 16, paddingVertical: 12, paddingHorizontal: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Icons.fuel size={16} color="#FFFFFF" />
              <Label size={11}>Fuel Reserve</Label>
            </View>
            <ValueSm size={13} ink={fuelReserve > 0 ? "good" : "bad"}>{Math.floor(fuelReserve).toLocaleString()} / {fuelCapacity.toLocaleString()} Gal</ValueSm>
          </View>
          <Bar3D value={fuelCapacity > 0 ? fuelReserve / fuelCapacity : 0} material={fuelReserve < fuelCapacity * 0.2 ? 'red' : 'green'} height={10} style={{ marginVertical: 10 }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Label size={10}>Consumption</Label>
            <ValueSm size={12} ink={fuelReserve > 0 ? "warn" : "bad"}>
              -{Object.values(ownedFleets || {}).reduce((s, f) => s + (f.count || 0), 0)} Gal/sec
            </ValueSm>
          </View>
        </Well>
        <View style={s.rowBetween}>
          <Btn3D label="Buy 10k Gal"`
);

// 4. Update Toasts on buyFuel
text = text.replace(
  /onPress=\{\(\) => buyFuel\((10000|50000)\)\}/g,
  (m, qty) => `onPress={() => {
              const cost = ${qty} * currentFuelPrice;
              const ok = buyFuel(${qty});
              if (ok) {
                toast.show({ variant: 'success', title: \`Bought \${fmt(${qty})} Gal Oil\`, subtitle: \`-\$\${fmt(cost)}\` });
                haptics.success();
              } else {
                toast.show({ variant: 'error', title: 'Cannot buy oil' });
              }
            }}`
);
text = text.replace(
  /onPress=\{upgradeFuelCapacity\}/g,
  `onPress={() => {
              const ok = upgradeFuelCapacity();
              if (ok) {
                toast.show({ variant: 'success', title: 'Upgraded Fuel Capacity', subtitle: 'Max capacity doubled!' });
                haptics.success();
              }
            }}`
);

// 5. Update Lifetime Revenue UI
text = text.replace(
  /<Panel padding=\{12\} headerTone="gold">\s*<View style=\{s.rowBetween\}>\s*<View style=\{s.shrink\}>\s*<Label>Total Transport Earned<\/Label>\s*<T3D variant="hero" size=\{24\} ink="money" numberOfLines=\{1\} adjustsFontSizeToFit>\{fmt\(totalTransportEarned \?\? 0\)\}<\/T3D>\s*<\/View>\s*<Icons\.trophy size=\{22\} color=\{inkOnDark\.money\} \/>\s*<\/View>[\s\S]*?<\/Panel>/,
  `<Panel padding={16} headerTone="gold" style={{ marginBottom: 12 }}>
        <View style={s.rowBetween}>
          <View style={s.shrink}>
            <Label size={11}>LIFETIME LOGISTICS REVENUE</Label>
            <T3D variant="hero" size={28} ink="money" numberOfLines={1} adjustsFontSizeToFit>{fmt(totalTransportEarned ?? 0)}</T3D>
          </View>
          <Slot3D size={48} material="gold" icon={<Icons.trophy size={24} color="#FFFFFF" />} />
        </View>
        {(weeklyCost > 0 || totalFleetMaintPerHour > 0) && (
          <Well style={{ marginTop: 12, paddingVertical: 10, paddingHorizontal: 12, flexDirection: 'row', gap: 12 }}>
            {weeklyCost > 0 && (
              <View style={{ flex: 1 }}>
                <Label size={9}>Driver Payroll</Label>
                <ValueSm size={12} ink="bad">-{fmt(weeklyCost)}/wk</ValueSm>
              </View>
            )}
            {totalFleetMaintPerHour > 0 && (
              <View style={{ flex: 1 }}>
                <Label size={9}>Maintenance</Label>
                <ValueSm size={12} ink="bad">-{fmt(totalFleetMaintPerHour)}/hr</ValueSm>
              </View>
            )}
          </Well>
        )}
      </Panel>`
);

// 6. Cell updates
text = text.replace(
  "function Cell({ value, label, ink = 'primary' }: { value: string; label: string; ink?: InkRole }) {",
  "function Cell({ value, label, ink = 'primary', icon }: { value: string; label: string; ink?: InkRole; icon?: React.ReactNode }) {"
);
text = text.replace(
  "<Value size={15} ink={ink} numberOfLines={1} adjustsFontSizeToFit>{value}</Value>",
  "{icon && <View style={{marginBottom: 4}}>{icon}</View>}\n      <Value size={15} ink={ink} numberOfLines={1} adjustsFontSizeToFit>{value}</Value>"
);

const tileRowRegex = /<View style=\{s\.tileRow\}>\s*<Cell value=\{fmt\(ips\)\} label="Income\/sec" ink="good" \/>\s*<Cell value=\{String\(totalUnits\)\} label="Fleet Units" \/>\s*<Cell value=\{String\(routes\.length\)\} label="Routes" \/>\s*<\/View>/;
const newTileRow = `<View style={s.tileRow}>
        <Cell icon={<Icons.income size={18} color="#00FF00" />} value={fmt(ips)} label="Income/sec" ink="good" />
        <Cell icon={<Icons.truck size={18} color="#FFFFFF" />} value={String(totalUnits)} label="Fleet Units" />
        <Cell icon={<Icons.globe size={18} color="#FFFFFF" />} value={String(routes.length)} label="Routes" />
      </View>`;
text = text.replace(tileRowRegex, newTileRow);

const breakdownRegex = /<View style=\{s\.tileGrid\}>\s*\{\(\['road', 'rail', 'sea', 'air'\] as FleetCategory\[\]\)\.map\(cat => \(\s*<Cell key=\{cat\} value=\{fmt\(catIPS\[cat\]\)\} label=\{`\$\{cat\}\/s`\} ink="good" \/>\s*\)\)\}\s*<\/View>/;
const newBreakdown = `<View style={s.tileGrid}>
          {(['road', 'rail', 'sea', 'air'] as FleetCategory[]).map(cat => {
            const iconMap = { road: Icons.car, rail: Icons.train, sea: Icons.anchor, air: Icons.plane };
            const CatIcon = iconMap[cat];
            return (
              <Cell key={cat} icon={<CatIcon size={16} color="#AAAAAA" />} value={fmt(catIPS[cat])} label={\`\${cat.toUpperCase()}/s\`} ink="good" />
            );
          })}
        </View>`;
text = text.replace(breakdownRegex, newBreakdown);

// 7. FleetCard updates
const fleetRegex = /<Label size=\{9\}>Next Unit<\/Label>\s*<ValueSm size=\{13\} ink=\{canAfford \? 'money' : 'muted'\}>\{fmt\(buyCost\)\}<\/ValueSm>\s*<\/View>/;
const fleetReplace = `<Label size={9}>Next Unit</Label>
              <ValueSm size={13} ink={canAfford ? 'money' : 'muted'}>{fmt(buyCost)}</ValueSm>
            </View>
            <View style={s.statDivider} />
            <View style={s.statCol}>
              <Label size={9}>Fuel / sec</Label>
              <ValueSm size={13} ink="warn">-{isOwned ? owned : 1} Gal</ValueSm>
            </View>`;
text = text.replace(fleetRegex, fleetReplace);


fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', text, 'utf8');
console.log("Restored all updates successfully");
