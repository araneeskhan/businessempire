const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', 'utf8');

const regex = /<Label size=\{9\}>Next Unit<\/Label>\s*<ValueSm size=\{13\} ink=\{canAfford \? 'money' : 'muted'\}>\{fmt\(buyCost\)\}<\/ValueSm>\s*<\/View>/;
const replace = `<Label size={9}>Next Unit</Label>
              <ValueSm size={13} ink={canAfford ? 'money' : 'muted'}>{fmt(buyCost)}</ValueSm>
            </View>
            <View style={s.statDivider} />
            <View style={s.statCol}>
              <Label size={9}>Fuel / sec</Label>
              <ValueSm size={13} ink="warn">-{isOwned ? owned : 1} Gal</ValueSm>
            </View>`;

if (regex.test(text)) {
    text = text.replace(regex, replace);
    fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', text, 'utf8');
    console.log("Added Fuel / sec column to FleetCard");
} else {
    console.log("Could not find regex target");
}
