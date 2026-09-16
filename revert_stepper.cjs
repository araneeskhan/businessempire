const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx', 'utf8');

const regex = /<View style=\{\{flexDirection: 'row', gap: 6, marginTop: 10, alignItems: 'center'\}\}>\s*<Btn3D label="Max" size="sm" material="gold" onPress=\{.*?\}\s*\/>\s*<View style=\{\[s\.stepper, \{flex: 1\}\]\}>/;

const replacement = `<View style={[s.stepper, s.mt6]}>`;
text = text.replace(regex, replacement);

fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx', text, 'utf8');
console.log("Reverted AttackPlanner Stepper");
