const fs = require('fs');
const path = require('path');

function replaceInFile(filePath) {
  let text = fs.readFileSync(filePath, 'utf8');
  let original = text;
  
  text = text.replace(/\{\s*infantry:\s*0,\s*ranged:\s*0,\s*raider:\s*0,\s*guard:\s*0/g, "{ infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0");
  text = text.replace(/\{\s*spy:\s*0,\s*infantry:\s*0,\s*ranged:\s*0,\s*raider:\s*0,\s*guard:\s*0/g, "{ spy: 0, infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0");
  
  // Specific fix for ArmyScreen.tsx
  if (filePath.includes("ArmyScreen.tsx")) {
    text = text.replace(/spy:\s*'spy',\s*\}/, "spy: 'spy',\n  heavy: 'shield-alt',\n  air: 'plane',\n}");
  }

  if (text !== original) {
    fs.writeFileSync(filePath, text, 'utf8');
    console.log("Updated", filePath);
  }
}

function walk(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    if (fs.statSync(fullPath).isDirectory()) {
      walk(fullPath);
    } else if (fullPath.endsWith('.ts') || fullPath.endsWith('.tsx')) {
      replaceInFile(fullPath);
    }
  }
}

walk('f:/Projects/BusinessEmpire/src');
