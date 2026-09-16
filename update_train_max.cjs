const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx', 'utf8');

const regex = /<View style=\{\[s\.stepper, s\.mt6\]\}>/;
const replacement = `<View style={{flexDirection: 'row', gap: 6, marginTop: 10, alignItems: 'center'}}>
                  <Btn3D label="Max" size="sm" material="gold" onPress={() => setCounts(c => ({...c, [def.id]: maxN }))} />
                  <View style={[s.stepper, {flex: 1}]}>`;

if (text.includes("function TrainTroopsTab() {")) {
  const parts = text.split("function TrainTroopsTab() {");
  parts[1] = parts[1].replace(regex, replacement).replace(/<\/View>\s*\{\/\*\s*Cost\/time readout/, `</View>\n</View>\n              {/* Cost/time readout`);
  text = parts.join("function TrainTroopsTab() {");
}

fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx', text, 'utf8');
console.log("Updated TrainTroopsTab with Max button");
