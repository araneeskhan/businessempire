const fs = require('fs');

let combatTest = fs.readFileSync('f:/Projects/BusinessEmpire/src/data/combat.test.ts', 'utf8');
combatTest = combatTest.replace(/Object\.entries\(COUNTER_MATRIX\)/g, '(Object.entries(COUNTER_MATRIX) as any)');
combatTest = combatTest.replace(/const row = COUNTER_MATRIX\[atk\];/g, "const row = (COUNTER_MATRIX as any)[atk];");
combatTest = combatTest.replace(/expect\(row\[def\]\)\.toBe\(val\);/g, "expect((row as any)[def]).toBe(val);");
fs.writeFileSync('f:/Projects/BusinessEmpire/src/data/combat.test.ts', combatTest, 'utf8');

let nemesisTest = fs.readFileSync('f:/Projects/BusinessEmpire/src/data/nemesis.test.ts', 'utf8');
nemesisTest = nemesisTest.replace(/const id of Object\.keys\(composition\)/g, "const id of Object.keys(composition) as (keyof typeof composition)[]");
nemesisTest = nemesisTest.replace(/if \(composition\[id\] > 0\)/g, "if ((composition as any)[id] > 0)");
fs.writeFileSync('f:/Projects/BusinessEmpire/src/data/nemesis.test.ts', nemesisTest, 'utf8');

let warlords = fs.readFileSync('f:/Projects/BusinessEmpire/src/data/warlords.ts', 'utf8');
warlords = warlords.replace(/const army: ArmyComposition = \{\s*infantry: Math\.floor\(size \* w\[0\]\),\s*ranged:\s*Math\.floor\(size \* w\[1\]\),\s*raider:\s*Math\.floor\(size \* w\[2\]\),\s*guard:\s*Math\.floor\(size \* w\[3\]\)\s*\}/g, "const army: ArmyComposition = { infantry: Math.floor(size * w[0]), ranged: Math.floor(size * w[1]), raider: Math.floor(size * w[2]), guard: Math.floor(size * w[3]), heavy: 0, air: 0 }");
fs.writeFileSync('f:/Projects/BusinessEmpire/src/data/warlords.ts', warlords, 'utf8');

let armyTest = fs.readFileSync('f:/Projects/BusinessEmpire/src/store/armySlice.test.ts', 'utf8');
armyTest = armyTest.replace(/target: \{ infantry: 50, ranged: 10, raider: 5, guard: 0 \}/g, "target: { infantry: 50, ranged: 10, raider: 5, guard: 0, heavy: 0, air: 0 }");
fs.writeFileSync('f:/Projects/BusinessEmpire/src/store/armySlice.test.ts', armyTest, 'utf8');

console.log('Fixed final TS errors again');
