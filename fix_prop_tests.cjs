const fs = require('fs');

let propertiesTest = fs.readFileSync('f:/Projects/BusinessEmpire/src/data/properties.test.ts', 'utf8');

propertiesTest = propertiesTest.replace("expect(getPropertyHourlyMaintenance(DUMMY[0], 1, 1)).toBe(9_720);", "expect(getPropertyHourlyMaintenance(DUMMY[0], 1, 1)).toBe(9_360);");
propertiesTest = propertiesTest.replace("expect(getPropertyHourlyMaintenance(DUMMY[0], 1, 0, true)).toBe(13_500);", "expect(getPropertyHourlyMaintenance(DUMMY[0], 1, 0, true)).toBe(11_250);");
propertiesTest = propertiesTest.replace("expect(getPropertyHourlyMaintenance(DUMMY[0], 1, 1, true)).toBe(14_580);", "expect(getPropertyHourlyMaintenance(DUMMY[0], 1, 1, true)).toBe(11_700);");

fs.writeFileSync('f:/Projects/BusinessEmpire/src/data/properties.test.ts', propertiesTest, 'utf8');

let derivedTest = fs.readFileSync('f:/Projects/BusinessEmpire/src/store/derived.test.ts', 'utf8');
derivedTest = derivedTest.replace("expect(income).toBeCloseTo(1.5, 5);", "expect(income).toBeCloseTo(1.25, 5);"); // manager bonus
fs.writeFileSync('f:/Projects/BusinessEmpire/src/store/derived.test.ts', derivedTest, 'utf8');

console.log("Fixed properties tests");
