const fs = require('fs');

let combatTest = fs.readFileSync('f:/Projects/BusinessEmpire/src/data/combat.test.ts', 'utf8');
combatTest = combatTest.replace(/Object\.entries\(COUNTER_MATRIX\)/g, '(Object.entries(COUNTER_MATRIX) as any)');
fs.writeFileSync('f:/Projects/BusinessEmpire/src/data/combat.test.ts', combatTest, 'utf8');

let nemesisTest = fs.readFileSync('f:/Projects/BusinessEmpire/src/data/nemesis.test.ts', 'utf8');
nemesisTest = nemesisTest.replace(/composition\[id\]/g, '(composition as any)[id]');
fs.writeFileSync('f:/Projects/BusinessEmpire/src/data/nemesis.test.ts', nemesisTest, 'utf8');

let armyScreen = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx', 'utf8');
armyScreen = armyScreen.replace(/glyph: 'shield-half'/g, "glyph: 'shield'");
armyScreen = armyScreen.replace(/icon: 'shield-half'/g, "icon: 'shield'");
fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx', armyScreen, 'utf8');

let pkg = JSON.parse(fs.readFileSync('f:/Projects/BusinessEmpire/package.json', 'utf8'));
pkg.version = '1.0.4';
fs.writeFileSync('f:/Projects/BusinessEmpire/package.json', JSON.stringify(pkg, null, 2), 'utf8');

console.log('Fixed remaining TS errors and updated package.json');
