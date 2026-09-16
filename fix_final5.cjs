const fs = require('fs');

let armyTest = fs.readFileSync('f:/Projects/BusinessEmpire/src/store/armySlice.test.ts', 'utf8');
armyTest = armyTest.replace(/\{ infantry: 99_999, ranged: 0, raider: 0, guard: 0 \}/g, "{ infantry: 99_999, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 }");
fs.writeFileSync('f:/Projects/BusinessEmpire/src/store/armySlice.test.ts', armyTest, 'utf8');

console.log('Fixed armySlice.test.ts line 400');
