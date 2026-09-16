const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/data/properties.test.ts', 'utf8');

text = text.replace("expect(getMilestoneMultiplier(10)).toBe(2);", "expect(getMilestoneMultiplier(10)).toBe(1.2);");
text = text.replace("expect(getMilestoneMultiplier(24)).toBe(2);", "expect(getMilestoneMultiplier(24)).toBe(1.2);");
text = text.replace("expect(getMilestoneMultiplier(25)).toBe(4);", "expect(getMilestoneMultiplier(25)).toBe(1.5);");
text = text.replace("expect(getMilestoneMultiplier(400)).toBe(128);", "expect(getMilestoneMultiplier(400)).toBe(5.0);");
text = text.replace("expect(nextMilestone(500)).toBeNull();", "expect(nextMilestone(1000)).toBeNull();");

fs.writeFileSync('f:/Projects/BusinessEmpire/src/data/properties.test.ts', text, 'utf8');
console.log("Updated properties.test.ts");
