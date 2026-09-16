const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', 'utf8');

text = text.replace("const OverviewTab = memo(function OverviewTab() {", "const OverviewTab = memo(function OverviewTab() {\n  const toast = useToast();");
fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', text, 'utf8');
console.log("Forced added toast to OverviewTab");
