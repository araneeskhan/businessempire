const fs = require('fs');

let combatTest = fs.readFileSync('f:/Projects/BusinessEmpire/src/data/combat.test.ts', 'utf8');
combatTest = combatTest.replace(/expect\(COUNTER_MATRIX\.guard\[other\]\)/g, "expect((COUNTER_MATRIX.guard as any)[other])");
combatTest = combatTest.replace(/expect\(COUNTER_MATRIX\[other\]\.guard\)/g, "expect((COUNTER_MATRIX as any)[other].guard)");
fs.writeFileSync('f:/Projects/BusinessEmpire/src/data/combat.test.ts', combatTest, 'utf8');

console.log('Fixed combat.test.ts lines 78-79');
