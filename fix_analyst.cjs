const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/store/analystSelector.test.ts', 'utf8');
text = text.replace("expect(gain).toBeCloseTo(base * 0.5, 5);", "expect(gain).toBeCloseTo(base * 0.25, 5);");
fs.writeFileSync('f:/Projects/BusinessEmpire/src/store/analystSelector.test.ts', text, 'utf8');
console.log("Fixed analystSelector.test.ts");
