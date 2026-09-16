const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', 'utf8');

// Add bindings
text = text.replace(
  "const totalTransportEarned  = useGameStore(s => s.totalTransportEarned);",
  `const totalTransportEarned  = useGameStore(s => s.totalTransportEarned);
  const fuelReserve           = useGameStore(s => (s as any).fuelReserve || 0);
  const fuelCapacity          = useGameStore(s => (s as any).fuelCapacity || 100_000);
  const currentFuelPrice      = useGameStore(s => (s as any).currentFuelPrice || 1.50);
  const buyFuel               = useGameStore(s => (s as any).buyFuel);
  const upgradeFuelCapacity   = useGameStore(s => (s as any).upgradeFuelCapacity);
  const money                 = useGameStore(s => s.money);`
);

// Add Fuel Market UI
const fuelMarketUI = `
      <T3D variant="heading" size={15} style={s.sectionHead}>Global Fuel Market</T3D>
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
          <Btn3D label="Buy 10k Gal" material="blue" size="sm" style={{flex:1, marginRight: 4}} disabled={fuelReserve >= fuelCapacity} onPress={() => {
              const cost = 10000 * currentFuelPrice;
              const ok = buyFuel(10000);
              if (ok) {
                toast.show({ variant: 'success', title: 'Bought 10,000 Gal Oil', subtitle: \`-\$\${fmt(cost)}\` });
                haptics.success();
              } else {
                toast.show({ variant: 'error', title: 'Cannot buy oil' });
              }
            }} />
          <Btn3D label="Buy 50k Gal" material="purple" size="sm" style={{flex:1, marginRight: 4}} disabled={fuelReserve >= fuelCapacity} onPress={() => {
              const cost = 50000 * currentFuelPrice;
              const ok = buyFuel(50000);
              if (ok) {
                toast.show({ variant: 'success', title: 'Bought 50,000 Gal Oil', subtitle: \`-\$\${fmt(cost)}\` });
                haptics.success();
              } else {
                toast.show({ variant: 'error', title: 'Cannot buy oil' });
              }
            }} />
          <Btn3D label="Max Cap" material="gold" size="sm" style={{flex:1}} onPress={() => {
              const ok = upgradeFuelCapacity();
              if (ok) {
                toast.show({ variant: 'success', title: 'Upgraded Fuel Capacity', subtitle: 'Max capacity doubled!' });
                haptics.success();
              }
            }} />
        </View>
      </Panel>
`;
text = text.replace(
  /<T3D variant="heading" size=\{15\} style=\{s.sectionHead\}>Fleet Breakdown<\/T3D>/,
  fuelMarketUI + "\n        <T3D variant=\"heading\" size={15} style={s.sectionHead}>Fleet Breakdown</T3D>"
);

fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', text, 'utf8');
console.log("Restored Fuel Market UI completely");
