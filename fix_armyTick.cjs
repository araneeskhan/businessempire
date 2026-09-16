const fs = require('fs');
let code = fs.readFileSync('f:/Projects/BusinessEmpire/src/data/armyTick.ts', 'utf8');
code = code.replace(/\{ infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0, spy: 0, heavy: 0, air: 0 \}/g, "{ infantry: 0, ranged: 0, raider: 0, guard: 0, spy: 0, heavy: 0, air: 0 }");
fs.writeFileSync('f:/Projects/BusinessEmpire/src/data/armyTick.ts', code, 'utf8');
console.log('Fixed armyTick.ts');
