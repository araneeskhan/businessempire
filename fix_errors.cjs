const fs = require('fs');
function update(f, src, dst) {
    let t = fs.readFileSync(f, 'utf8');
    t = t.replace(src, dst);
    fs.writeFileSync(f, t, 'utf8');
}

update('f:/Projects/BusinessEmpire/src/data/armyTick.test.ts', 
  "const base: TroopRoster = { spy: 0, infantry: 0, ranged: 0, raider: 0, guard: 0, ...overrides };",
  "const base: TroopRoster = { spy: 0, infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0, ...overrides };"
);

let nemesis = fs.readFileSync('f:/Projects/BusinessEmpire/src/data/nemesis.ts', 'utf8');
nemesis = nemesis.replace(
  "return { infantry: 0, ranged: 0, raider: 0, guard: 0 };",
  "return { infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 };"
);
fs.writeFileSync('f:/Projects/BusinessEmpire/src/data/nemesis.ts', nemesis, 'utf8');

let warlords = fs.readFileSync('f:/Projects/BusinessEmpire/src/data/warlords.ts', 'utf8');
warlords = warlords.replace(/army:\s*\{\s*infantry:\s*(\d+),\s*ranged:\s*(\d+),\s*raider:\s*(\d+),\s*guard:\s*(\d+)\s*\}/g, "army: { infantry: $1, ranged: $2, raider: $3, guard: $4, heavy: 0, air: 0 }");
warlords = warlords.replace("return { infantry: 0, ranged: 0, raider: 0, guard: 0 };", "return { infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 };");
fs.writeFileSync('f:/Projects/BusinessEmpire/src/data/warlords.ts', warlords, 'utf8');

let warRoomTest = fs.readFileSync('f:/Projects/BusinessEmpire/src/data/warRoom.test.ts', 'utf8');
warRoomTest = warRoomTest.replace("const base: ArmyComposition = { infantry: 0, ranged: 0, raider: 0, guard: 0, ...overrides };", "const base: ArmyComposition = { infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0, ...overrides };");
fs.writeFileSync('f:/Projects/BusinessEmpire/src/data/warRoom.test.ts', warRoomTest, 'utf8');

let armyScreen = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx', 'utf8');
armyScreen = armyScreen.replace(
  "spy: 'spy',\n};",
  "spy: 'spy',\n  heavy: 'shield',\n  air: 'plane',\n};"
);
fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx', armyScreen, 'utf8');

let armySliceTest = fs.readFileSync('f:/Projects/BusinessEmpire/src/store/armySlice.test.ts', 'utf8');
armySliceTest = armySliceTest.replace("{ infantry: 4000, ranged: 0, raider: 0, guard: 0 }", "{ infantry: 4000, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 }");
fs.writeFileSync('f:/Projects/BusinessEmpire/src/store/armySlice.test.ts', armySliceTest, 'utf8');

console.log("Fixed remaining errors");
