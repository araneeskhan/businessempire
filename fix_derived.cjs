const fs = require('fs');
let derivedTest = fs.readFileSync('f:/Projects/BusinessEmpire/src/store/derived.test.ts', 'utf8');
derivedTest = derivedTest.replace("expect(income).toBeCloseTo(1.08, 5);", "expect(income).toBeCloseTo(1.04, 5);"); // upgrade bonus
fs.writeFileSync('f:/Projects/BusinessEmpire/src/store/derived.test.ts', derivedTest, 'utf8');
