const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx', 'utf8');

const regex1 = /const armyPresets = useGameStore\(st => \(st as any\)\.armyPresets \|\| \{\}\);/;
const replacement1 = `const armyPresets = useGameStore(st => (st as any).armyPresets) || {};`;
text = text.replace(regex1, replacement1);

// I should check if I did this in HeroRosterTab too for heroXp!
const regex2 = /const heroXp\s*=\s*useGameStore\(st => \(st as any\)\.heroXp \|\| \{\}\);/;
const replacement2 = `const heroXp = useGameStore(st => (st as any).heroXp) || {};`;
text = text.replace(regex2, replacement2);

fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx', text, 'utf8');
console.log("Fixed infinite loops");
