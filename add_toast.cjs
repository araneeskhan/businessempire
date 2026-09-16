const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', 'utf8');

if (!text.includes('const toast = useToast()')) {
    text = text.replace("export default function TransportationScreen() {", "export default function TransportationScreen() {\n  const toast = useToast();");
    fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', text, 'utf8');
    console.log("Added toast initialization");
}
