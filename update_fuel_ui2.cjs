const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', 'utf8');

const regex = /<View style=\{\{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 \}\}>[\s\S]*?<Bar3D [^\>]*\/>/;
const replace = `<Well style={{ marginBottom: 16, paddingVertical: 12, paddingHorizontal: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Icons.fuel size={16} color={inkOnDark.primary} />
              <Label size={11}>Fuel Reserve</Label>
            </View>
            <ValueSm size={13} ink={fuelReserve > 0 ? "good" : "bad"}>{Math.floor(fuelReserve).toLocaleString()} / {fuelCapacity.toLocaleString()} Gal</ValueSm>
          </View>
          <Bar3D value={fuelCapacity > 0 ? fuelReserve / fuelCapacity : 0} material={fuelReserve < fuelCapacity * 0.2 ? 'red' : 'green'} height={10} style={{ marginVertical: 10 }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Label size={10}>Consumption</Label>
            <ValueSm size={12} ink={fuelReserve > 0 ? "warn" : "bad"}>
              -{Object.values(ownedFleets || {}).reduce((s, f: any) => s + (f.count || 0), 0)} Gal/sec
            </ValueSm>
          </View>
        </Well>`;

text = text.replace(regex, replace);
fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', text, 'utf8');
console.log("Updated Fuel Market UI");
