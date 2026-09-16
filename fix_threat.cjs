const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx', 'utf8');

const regex = /<\/View>\s*\{hasIntel && total > 0 && \(\s*<View style=\{\{marginTop: 12\}\}>\s*<View style=\{s\.rowBetween\}>\s*<Label size=\{11\}>Simulated Win Probability<\/Label>\s*<ValueSm size=\{12\} ink=\{prediction! >= 60 \? 'good' : prediction! >= 35 \? 'warn' : 'bad'\}>\{prediction\}%<\/ValueSm>\s*<\/View>\s*<Bar3D value=\{prediction! \/ 100\} material=\{prediction! >= 60 \? 'green' : prediction! >= 35 \? 'orange' : 'red'\} height=\{12\} style=\{\{marginTop: 4\}\} \/>\s*<\/View>\s*\)\}\s*<\/View>/;

const replacement = `</View>
          {hasIntel && total > 0 && (
             <View style={{marginTop: 12}}>
               <View style={s.rowBetween}>
                 <Label size={11}>Simulated Win Probability</Label>
                 <ValueSm size={12} ink={prediction! >= 60 ? 'good' : prediction! >= 35 ? 'warn' : 'bad'}>{prediction}%</ValueSm>
               </View>
               <Bar3D value={prediction! / 100} material={prediction! >= 60 ? 'green' : prediction! >= 35 ? 'orange' : 'red'} height={12} style={{marginTop: 4}} />
             </View>
          )}`;
text = text.replace(regex, replacement);
fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx', text, 'utf8');
console.log("Fixed Threat Meter");
