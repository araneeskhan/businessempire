const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/PropertiesScreen.tsx', 'utf8');

const target = "const canAffordThis = useGameStore(s => {";
const replacement = `const activeAdCampaigns = useGameStore(s => (s as any).activeAdCampaigns || {});
  const now = useGameStore(s => s.lastTickTime);
  const toast = useToast();
  const canAffordThis = useGameStore(s => {`;

text = text.replace(target, replacement);

if (!text.includes("import { useToast")) {
    text = text.replace("import { View,", "import { useToast } from '../components/ui';\nimport { View,");
}

fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/PropertiesScreen.tsx', text, 'utf8');
console.log("Fixed PropertyCard scope");
