const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', 'utf8');

if (!text.includes('import { haptics }')) {
    text = text.replace("import { useToast", "import { haptics } from '../theme/haptics';\nimport { useToast");
    fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', text, 'utf8');
    console.log("Added haptics import");
}
