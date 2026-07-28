const fs = require('fs');
const path = require('path');

const screensDir = 'src/screens';
const screens = fs.readdirSync(screensDir).filter(f => f.endsWith('.tsx'));

for (const screen of screens) {
  const filePath = path.join(screensDir, screen);
  let code = fs.readFileSync(filePath, 'utf8');

  let changed = false;

  if (code.includes('GameBackground')) {
    // Already wrapped by a subagent or me
    continue;
  }
  
  if (code.includes('export default function')) {
    // Replace safe view background
    if (code.includes('safe: {') || code.includes('safe:    {')) {
      code = code.replace(/(safe:\s*\{\s*flex:\s*1,\s*backgroundColor:\s*)([^\}]+)(\})/g, "$1'transparent'$3");
      changed = true;
    }

    if (code.includes('root: {') || code.includes('root:    {')) {
      code = code.replace(/(root:\s*\{\s*flex:\s*1,\s*backgroundColor:\s*)([^\}]+)(\})/g, "$1'transparent'$3");
      changed = true;
    }

    // Wrap with GameBackground
    // Find the return statement of the main component
    const compMatch = code.match(/export default function \w+\(.*?\)\s*\{([\s\S]*?)return \(([\s\S]*?)\);\s*\}/);
    if (compMatch) {
       // Only if it doesn't already have GameBackground
       if (!code.includes('<GameBackground>')) {
           const returnInner = compMatch[2];
           const newReturnInner = `\n    <GameBackground>\n      ${returnInner.trim()}\n    </GameBackground>\n  `;
           code = code.replace(compMatch[2], newReturnInner);
           
           if (!code.includes('import { GameBackground }')) {
               code = code.replace(/import React/, "import { GameBackground } from '../components/ui/GameBackground';\nimport React");
               if (!code.includes("import { GameBackground }")) {
                 code = "import { GameBackground } from '../components/ui/GameBackground';\n" + code;
               }
           }
           changed = true;
       }
    }
  }

  if (changed) {
    fs.writeFileSync(filePath, code);
    console.log(`Updated backgrounds in ${screen}`);
  }
}
