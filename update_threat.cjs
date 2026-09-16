const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx', 'utf8');

const threatRegex = /<Cell\s*value=\{!hasIntel \? '?"' : total === 0 \? '?"' : \`\$\{prediction\}\%\`\}\s*label="Win chance"\s*ink=\{!hasIntel \|\| total === 0 \? 'muted' : prediction! >= 60 \? 'good' : prediction! >= 35 \? 'warn' : 'bad'\}\s*\/>/;
const threatReplacement = `</View>
          {hasIntel && total > 0 && (
             <View style={{marginTop: 12}}>
               <View style={s.rowBetween}>
                 <Label size={11}>Simulated Win Probability</Label>
                 <ValueSm size={12} ink={prediction! >= 60 ? 'good' : prediction! >= 35 ? 'warn' : 'bad'}>{prediction}%</ValueSm>
               </View>
               <Bar3D value={prediction! / 100} material={prediction! >= 60 ? 'green' : prediction! >= 35 ? 'orange' : 'red'} height={12} style={{marginTop: 4}} />
             </View>
          )}`;

if (text.includes("Simulated Win Probability")) {
  console.log("Already added");
} else {
  text = text.replace(threatRegex, threatReplacement);
  fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx', text, 'utf8');
  console.log("Updated Threat Meter");
}
