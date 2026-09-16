const fs = require('fs');

let derived = fs.readFileSync('f:/Projects/BusinessEmpire/src/store/derived.ts', 'utf8');
derived = derived.replace(
  "const upgBase = PREMIUM_MEGA_TIERS.has(def.tier) ? 1.03 : PREMIUM_HIGH_TIERS.has(def.tier) ? 1.05 : 1.08;",
  "const upgBase = PREMIUM_MEGA_TIERS.has(def.tier) ? 1.01 : PREMIUM_HIGH_TIERS.has(def.tier) ? 1.02 : 1.04;"
);
derived = derived.replace(
  "const managerBonus = owned.hasManager ? 1.5 : 1;",
  "const managerBonus = owned.hasManager ? 1.25 : 1;"
);
derived = derived.replace(
  "Math.pow(1.08, owned.level - 1)",
  "Math.pow(1.04, owned.level - 1)"
);
fs.writeFileSync('f:/Projects/BusinessEmpire/src/store/derived.ts', derived, 'utf8');

let properties = fs.readFileSync('f:/Projects/BusinessEmpire/src/data/properties.ts', 'utf8');
properties = properties.replace(
  "const upgBase = PREMIUM_MEGA_TIERS.has(def.tier) ? 1.03 : PREMIUM_HIGH_TIERS.has(def.tier) ? 1.05 : 1.08;",
  "const upgBase = PREMIUM_MEGA_TIERS.has(def.tier) ? 1.01 : PREMIUM_HIGH_TIERS.has(def.tier) ? 1.02 : 1.04;"
);
properties = properties.replace(
  "const managerBonus = hasManager ? 1.5 : 1;",
  "const managerBonus = hasManager ? 1.25 : 1;"
);
fs.writeFileSync('f:/Projects/BusinessEmpire/src/data/properties.ts', properties, 'utf8');

console.log("Updated multipliers in derived.ts and properties.ts");
