const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', 'utf8');

const regex = /\{\(activeRoutes\?\.length \|\| 0\) \* 10\} Gal\/sec/;
const replace = `{Object.values(ownedFleets || {}).reduce((s, f) => s + (f.count || 0), 0) * 1} Gal/sec`;

text = text.replace(regex, replace);
fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', text, 'utf8');
console.log("Updated UI for consumption");
