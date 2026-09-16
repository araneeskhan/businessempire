const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/data/troops.ts', 'utf8');

text = text.replace("icon: 'shield',", "icon: 'resilience',");

fs.writeFileSync('f:/Projects/BusinessEmpire/src/data/troops.ts', text, 'utf8');
console.log("Fixed heavy icon in troops.ts");
