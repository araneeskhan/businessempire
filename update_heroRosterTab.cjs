const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx', 'utf8');

const storeRegex = /const heroShards      = useGameStore\(st => st\.heroShards\);/;
const storeReplace = `const heroShards      = useGameStore(st => st.heroShards);\n  const heroXp          = useGameStore(st => (st as any).heroXp || {});`;
text = text.replace(storeRegex, storeReplace);

const mapRegex = /const stats = heroStatsAt\(def, o\.level, o\.star\);/;
const mapReplace = `const stats = heroStatsAt(def, o.level, o.star);\n        const xp = heroXp[def.id] ?? 0;\n        const vetLevel = Math.floor(xp / 100);`;
text = text.replace(mapRegex, mapReplace);

const renderRegex = /<Value size=\{16\} numberOfLines=\{1\} adjustsFontSizeToFit>\{shortName\(def\)\}<\/Value>/;
const renderReplace = `<Value size={16} numberOfLines={1} adjustsFontSizeToFit>{shortName(def)}</Value>
                  {vetLevel > 0 && <Chip label={\`Vet \${vetLevel}\`} material="warn" compact />}`;
text = text.replace(renderRegex, renderReplace);

const progressRegex = /<StarRow star=\{o\.star\} \/>/;
const progressReplace = `<StarRow star={o.star} />
                  <Caption size={10} style={{marginTop: 4}}>XP: {xp} / {(vetLevel + 1) * 100}</Caption>`;
text = text.replace(progressRegex, progressReplace);

fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx', text, 'utf8');
console.log("Updated HeroRosterTab with XP");
