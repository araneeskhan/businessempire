const fs = require('fs');

let combatTest = fs.readFileSync('f:/Projects/BusinessEmpire/src/data/combat.test.ts', 'utf8');
combatTest = combatTest.replace(/const row = \(COUNTER_MATRIX as any\)\[atk\];/g, "const row = (COUNTER_MATRIX as any)[atk[0] || atk];");
combatTest = combatTest.replace(/expect\(\(row as any\)\[def\]\)\.toBe\(val\);/g, "expect((row as any)[def[0] || def]).toBe(val[1] !== undefined ? val[1] : val);");
// actually it's easier to just cast the whole map.
// Let's replace the test body completely to avoid TS inference issues.
combatTest = combatTest.replace(/for \(const \[atk, match\] of \(Object\.entries\(COUNTER_MATRIX\) as any\)\) \{[\s\S]*?\}/, `
  const matrix: any = COUNTER_MATRIX;
  for (const atk of Object.keys(matrix)) {
    const match = matrix[atk];
    for (const def of Object.keys(match)) {
      const val = match[def];
      expect(matrix[atk][def]).toBe(val);
      expect(matrix[def][atk]).toBe(2 - val);
    }
  }
`);
fs.writeFileSync('f:/Projects/BusinessEmpire/src/data/combat.test.ts', combatTest, 'utf8');

let armyTest = fs.readFileSync('f:/Projects/BusinessEmpire/src/store/armySlice.test.ts', 'utf8');
armyTest = armyTest.replace(/target: \{\s*infantry: 15,\s*ranged: 5,\s*raider: 0,\s*guard: 10\s*\}/g, "target: { infantry: 15, ranged: 5, raider: 0, guard: 10, heavy: 0, air: 0 }");
fs.writeFileSync('f:/Projects/BusinessEmpire/src/store/armySlice.test.ts', armyTest, 'utf8');

console.log('Fixed final TS errors again');
