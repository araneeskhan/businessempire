const fs = require('fs');
const glob = require('glob'); // Not available by default, I will use a simple find loop
const files = [
  'f:/Projects/BusinessEmpire/src/screens/SettingsScreen.tsx',
  'f:/Projects/BusinessEmpire/src/store/armySlice.test.ts',
  'f:/Projects/BusinessEmpire/src/store/saveMigration.test.ts',
  'f:/Projects/BusinessEmpire/src/store/saveMigration.ts',
  'f:/Projects/BusinessEmpire/src/store/slices/armySlice.ts',
  'f:/Projects/BusinessEmpire/src/store/slices/prestigeSlice.ts',
  'f:/Projects/BusinessEmpire/src/data/combat.test.ts',
  'f:/Projects/BusinessEmpire/src/data/nemesis.test.ts',
  'f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx'
];

for (const file of files) {
  if (!fs.existsSync(file)) continue;
  let code = fs.readFileSync(file, 'utf8');
  
  // Fix the duplicate keys
  code = code.replace(/heavy: 0, air: 0, spy: 0, heavy: 0, air: 0/g, 'spy: 0, heavy: 0, air: 0');
  
  // Fix combat.test.ts Record<CombatClassId>
  if (file.includes('combat.test.ts')) {
     code = code.replace(/Record<string, /g, 'Record<any, ');
  }
  
  // Fix nemesis.test.ts Element implicitly has 'any' type because expression of type 'string' can't be used to index type 'ArmyComposition'
  if (file.includes('nemesis.test.ts')) {
     code = code.replace(/const id of Object\.keys/g, 'const id of Object.keys(composition) as (keyof typeof composition)[]');
  }
  
  // Fix ArmyScreen.tsx Type '"shield-alt"' is not assignable to type '"mask" | ...'
  if (file.includes('ArmyScreen.tsx')) {
     code = code.replace(/glyph: 'shield-alt'/g, "glyph: 'shield'");
     code = code.replace(/icon: 'shield-alt'/g, "icon: 'shield'");
  }
  
  fs.writeFileSync(file, code, 'utf8');
}
console.log('Fixed globally');
