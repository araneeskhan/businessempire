const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', 'utf8');

const regex = /<View style=\{\{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 \}\}>\s*<Label>Fuel Reserve<\/Label>\s*<ValueSm size=\{12\} ink=\{fuelReserve > 0 \? "good" : "bad"\}>\{Math\.floor\(fuelReserve\)\.toLocaleString\(\)\} \/ \{fuelCapacity\.toLocaleString\(\)\} Gal<\/ValueSm>\s*<\/View>/;

const replace = `<View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
            <Label>Fuel Reserve</Label>
            <ValueSm size={12} ink={fuelReserve > 0 ? "good" : "bad"}>{Math.floor(fuelReserve).toLocaleString()} / {fuelCapacity.toLocaleString()} Gal</ValueSm>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
            <Label>Consumption</Label>
            <ValueSm size={12} ink={fuelReserve > 0 ? "warn" : "bad"}>
              {(activeRoutes?.length || 0) * 10} Gal/sec
            </ValueSm>
          </View>`;

if (regex.test(text)) {
    text = text.replace(regex, replace);
    fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', text, 'utf8');
    console.log("Successfully updated Fuel Market UI");
} else {
    console.log("Could not find Fuel Reserve via regex");
}
