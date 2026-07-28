const fs = require('fs');
const path = require('path');

const screensDir = 'src/screens';
const screens = fs.readdirSync(screensDir).filter(f => f.endsWith('.tsx'));

for (const screen of screens) {
  const filePath = path.join(screensDir, screen);
  let code = fs.readFileSync(filePath, 'utf8');

  let changed = false;
  
  // Replace Buttons
  if (code.includes('<Button')) {
    code = code.replace(/<Button\s+([^>]*?)variant="primary"([^>]*?)>/g, '<GameButton color="blue" $1$2>');
    code = code.replace(/<Button\s+([^>]*?)variant="danger"([^>]*?)>/g, '<GameButton color="red" $1$2>');
    code = code.replace(/<Button\s+([^>]*?)variant="secondary"([^>]*?)>/g, '<GameButton color="blue" $1$2>');
    code = code.replace(/<Button\s+([^>]*?)variant="success"([^>]*?)>/g, '<GameButton color="green" $1$2>');
    
    // Fallback if no variant is found but it's a Button component
    code = code.replace(/<Button\s+(?!.*color=)([^>]*?)>/g, '<GameButton color="blue" $1>');
    code = code.replace(/<\/Button>/g, '</GameButton>');
    
    // Remove unsupported props
    code = code.replace(/size="sm"/g, '');
    code = code.replace(/accentColor=\{.*?\}/g, '');
    code = code.replace(/accentGradient=\{.*?\}/g, '');
    
    // Fix imports
    if (!code.includes('import { GameButton }') && code.includes('GameButton')) {
      code = code.replace(/import \{([^\}]*?)Button([^\}]*?)\}\s+from\s+'\.\.\/components\/ui';/, "import {$1$2} from '../components/ui';\nimport { GameButton } from '../components/ui/GameButton';");
    }
    changed = true;
  }

  if (changed) {
    fs.writeFileSync(filePath, code);
    console.log(`Updated ${screen}`);
  }
}
