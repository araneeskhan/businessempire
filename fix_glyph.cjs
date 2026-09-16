const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx', 'utf8');

text = text.replace(
  "spy:      'spy',\n};",
  "spy:      'spy',\n  heavy:    'shield',\n  air:      'plane',\n};"
);

fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx', text, 'utf8');
console.log("Fixed TROOP_GLYPH in ArmyScreen");
