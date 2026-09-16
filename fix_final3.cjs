const fs = require('fs');

let warlords = fs.readFileSync('f:/Projects/BusinessEmpire/src/data/warlords.ts', 'utf8');
warlords = warlords.replace(/guard:\s*Math\.floor\(size \* w\[3\]\),/g, "guard: Math.floor(size * w[3]),\n    heavy: 0,\n    air: 0,");
fs.writeFileSync('f:/Projects/BusinessEmpire/src/data/warlords.ts', warlords, 'utf8');

let combatTest = fs.readFileSync('f:/Projects/BusinessEmpire/src/data/combat.test.ts', 'utf8');
combatTest = combatTest.replace(/for \(const \[atk, match\] of Object\.entries\(COUNTER_MATRIX\)\) \{/g, "for (const [atk, match] of (Object.entries(COUNTER_MATRIX) as any)) {");
combatTest = combatTest.replace(/for \(const \[def, val\] of Object\.entries\(match\)\) \{/g, "for (const [def, val] of (Object.entries(match) as any)) {");
fs.writeFileSync('f:/Projects/BusinessEmpire/src/data/combat.test.ts', combatTest, 'utf8');

let nemesisTest = fs.readFileSync('f:/Projects/BusinessEmpire/src/data/nemesis.test.ts', 'utf8');
nemesisTest = nemesisTest.replace(/const composition: ArmyComposition/g, "const composition: any");
fs.writeFileSync('f:/Projects/BusinessEmpire/src/data/nemesis.test.ts', nemesisTest, 'utf8');

console.log('Fixed warlords and tests');
