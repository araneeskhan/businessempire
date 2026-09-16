const fs = require('fs');
const path = require('path');

function replaceInFile(filePath) {
  let text = fs.readFileSync(filePath, 'utf8');
  let original = text;
  
  // ArmyComposition
  text = text.replace(/\{\s*infantry:\s*0,\s*ranged:\s*0,\s*raider:\s*0,\s*guard:\s*0\s*\}/g, "{ infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 }");
  // Some places might have arbitrary numbers like { infantry: 10, ranged: 0, raider: 0, guard: 0 }
  text = text.replace(/\{\s*infantry:\s*(\d+),\s*ranged:\s*(\d+),\s*raider:\s*(\d+),\s*guard:\s*(\d+)\s*\}/g, "{ infantry: $1, ranged: $2, raider: $3, guard: $4, heavy: 0, air: 0 }");

  // TroopRoster
  text = text.replace(/\{\s*infantry:\s*0,\s*ranged:\s*0,\s*raider:\s*0,\s*guard:\s*0,\s*spy:\s*0\s*\}/g, "{ infantry: 0, ranged: 0, raider: 0, guard: 0, spy: 0, heavy: 0, air: 0 }");
  
  // ArmyScreen.tsx icon mappings
  if (filePath.includes("ArmyScreen.tsx")) {
     text = text.replace(/\{\s*infantry: 'helmet',\s*ranged: 'crosshair',\s*raider: 'dagger',\s*guard: 'shield',\s*spy: 'spy'\s*\}/g, "{ infantry: 'helmet', ranged: 'crosshair', raider: 'dagger', guard: 'shield', spy: 'spy', heavy: 'shield', air: 'plane' }");
  }

  // Warlords.ts
  if (filePath.includes("warlords.ts")) {
    text = text.replace(/army:\s*\{\s*infantry:\s*(\d+),\s*ranged:\s*(\d+),\s*raider:\s*(\d+),\s*guard:\s*(\d+)\s*\}/g, "army: { infantry: $1, ranged: $2, raider: $3, guard: $4, heavy: 0, air: 0 }");
  }

  // warRoom.test.ts
  if (filePath.includes("warRoom.test.ts")) {
    text = text.replace(/const base: ArmyComposition = \{ infantry: 0, ranged: 0, raider: 0, guard: 0, \.\.\.overrides \};/g, "const base: ArmyComposition = { infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0, ...overrides };");
    text = text.replace(/const mockTarget = \{ infantry: 0, ranged: 0, raider: 0, guard: 0 \};/g, "const mockTarget = { infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 };");
    text = text.replace(/const mockTarget: Record<CombatClassId, number> = \{ infantry: 0, ranged: 0, raider: 0, guard: 0 \};/g, "const mockTarget: Record<CombatClassId, number> = { infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 };");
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
