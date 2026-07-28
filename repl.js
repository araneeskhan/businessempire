const fs = require('fs');
['src/screens/DashboardScreen.tsx', 'src/screens/EmpireScreen.tsx', 'src/screens/FinanceScreen.tsx', 'src/screens/HQScreen.tsx', 'src/screens/PropertiesScreen.tsx'].forEach(p => {
  let c = fs.readFileSync(p, 'utf8');
  c = c.replace(/'#(D4C5B0|BCAFA0|E2E8F0|CBD5E1)'/g, "'#1E293B'");
  fs.writeFileSync(p, c);
});
console.log("Done");
