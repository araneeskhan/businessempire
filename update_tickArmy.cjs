const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/store/slices/armySlice.ts', 'utf8');

const regex = /const loot = victory\s*\?\s*Math\.floor\(Math\.min\(march\.lootPool \* result\.marginOfVictory, result\.lootCapacity\)\)\s*:\s*0;/;
const replacement = `const loot = victory
          ? Math.floor(Math.min(march.lootPool * result.marginOfVictory, result.lootCapacity))
          : 0;
          
        if (victory) {
          // Heroes gain XP
          const activeHeroes = s.activeHeroIds;
          if (activeHeroes && activeHeroes.length > 0) {
            updates.heroXp = { ...s.heroXp };
            for (const hid of activeHeroes) {
              updates.heroXp[hid] = (updates.heroXp[hid] ?? 0) + Math.floor(10 + result.marginOfVictory * 50);
            }
          }
        }`;

text = text.replace(regex, replacement);
fs.writeFileSync('f:/Projects/BusinessEmpire/src/store/slices/armySlice.ts', text, 'utf8');
console.log("Updated tickArmy with Hero XP");
