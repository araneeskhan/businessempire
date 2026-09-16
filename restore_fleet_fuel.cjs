const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', 'utf8');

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
