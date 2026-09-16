const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', 'utf8');

const regex = /<View style=\{s\.statDivider\} \/>\s*<View style=\{s\.statCol\}>\s*<Label size=\{9\}>Fuel \/ sec<\/Label>\s*<ValueSm size=\{13\} ink="warn">-\{isOwned \? owned : 1\} Gal<\/ValueSm>\s*<\/View>\s*<View style=\{s\.statDivider\} \/>\s*<View style=\{s\.statCol\}>\s*<Label size=\{9\}>Fuel \/ sec<\/Label>\s*<ValueSm size=\{13\} ink="warn">-\{isOwned \? owned : 1\} Gal<\/ValueSm>\s*<\/View>/g;

const replacement = `<View style={s.statDivider} />
            <View style={s.statCol}>
              <Label size={9}>Fuel / sec</Label>
              <ValueSm size={13} ink="warn">-{isOwned ? owned : 1} Gal</ValueSm>
            </View>`;

text = text.replace(regex, replacement);

fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', text, 'utf8');
console.log("Removed duplicate fuel/sec label");
