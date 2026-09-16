const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/data/combat.ts', 'utf8');

text = text.replace(
  "return { infantry: 0, ranged: 0, raider: 0, guard: 0 };",
  "return { infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 };"
);

fs.writeFileSync('f:/Projects/BusinessEmpire/src/data/combat.ts', text, 'utf8');
console.log("Fixed emptyComposition in combat.ts");
