const fs = require('fs');
const path = require('path');

function replaceInFile(filePath) {
  let text = fs.readFileSync(filePath, 'utf8');
  let original = text;
  
  text = text.replace(/heavy:\s*0,\s*air:\s*0,\s*heavy:\s*0,\s*air:\s*0/g, "heavy: 0, air: 0");
  text = text.replace(/heavy:\s*0,\s*air:\s*0,\s*heavy:\s*\d+,\s*air:\s*\d+/g, "heavy: 0, air: 0");
  text = text.replace(/heavy:\s*0,\s*air:\s*0\s*\}/g, "}"); // just in case? no, wait.
  
  if (text !== original) {
    fs.writeFileSync(filePath, text, 'utf8');
    console.log("Cleaned duplicates in", filePath);
  }
}

function walk(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    if (fs.statSync(fullPath).isDirectory()) {
      walk(fullPath);
    } else if (fullPath.endsWith('.ts') || fullPath.endsWith('.tsx')) {
      let t = fs.readFileSync(fullPath, 'utf8');
      if (t.includes('heavy: 0, air: 0, heavy: 0, air: 0')) {
         t = t.replace(/heavy:\s*0,\s*air:\s*0,\s*heavy:\s*0,\s*air:\s*0/g, "heavy: 0, air: 0");
         fs.writeFileSync(fullPath, t, 'utf8');
      }
    }
  }
}

walk('f:/Projects/BusinessEmpire/src');
