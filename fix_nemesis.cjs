const fs = require('fs');

let nemesisTest = fs.readFileSync('f:/Projects/BusinessEmpire/src/data/nemesis.test.ts', 'utf8');
nemesisTest = nemesisTest.replace(/expect\(a\[id\]\)\.toBeGreaterThanOrEqual\(0\);/g, "expect((a as any)[id]).toBeGreaterThanOrEqual(0);");
fs.writeFileSync('f:/Projects/BusinessEmpire/src/data/nemesis.test.ts', nemesisTest, 'utf8');

console.log('Fixed nemesis.test.ts line 171');
