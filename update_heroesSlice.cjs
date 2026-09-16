const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/store/slices/heroesSlice.ts', 'utf8');

function applyVeterancy(funcName) {
  const regex = new RegExp(`${funcName}:  \\(\\) => \\{ const s = get\\(\\); return _${funcName}\\(s\\.activeHeroIds, s\\.ownedHeroes\\); \\},`);
  const replace = `${funcName}:  () => { 
    const s = get(); 
    let base = _${funcName}(s.activeHeroIds, s.ownedHeroes);
    // Apply Veterancy (+1% per 100 XP)
    let vetMult = 0;
    for (const hid of s.activeHeroIds) {
       vetMult += Math.floor((s.heroXp[hid] ?? 0) / 100) * 0.01;
    }
    return base * (1 + vetMult);
  },`;
  text = text.replace(regex, replace);
}

applyVeterancy('heroAttackBonus');
applyVeterancy('heroDefenseBonus');
applyVeterancy('heroHealthBonus');

// Also update heroPower
const powerRegex = /heroPower: \(heroId\) => \{[\s\S]*?return heroPowerOf\(heroStatsAt\(def, owned\.level, owned\.star\)\);\s*\},/;
const powerReplace = `heroPower: (heroId) => {
      const s = get();
      const def = HERO_BY_ID[heroId];
      const owned = s.ownedHeroes[heroId];
      if (!def || !owned) return 0;
      let power = heroPowerOf(heroStatsAt(def, owned.level, owned.star));
      const vetLevel = Math.floor((s.heroXp[heroId] ?? 0) / 100);
      return power * (1 + vetLevel * 0.01);
    },`;
text = text.replace(powerRegex, powerReplace);

fs.writeFileSync('f:/Projects/BusinessEmpire/src/store/slices/heroesSlice.ts', text, 'utf8');
console.log("Updated heroesSlice.ts");
