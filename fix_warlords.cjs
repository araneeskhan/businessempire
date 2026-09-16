const fs = require('fs');
let code = fs.readFileSync('f:/Projects/BusinessEmpire/src/data/warlords.ts', 'utf8');
code = code.replace(/army: \{ infantry: 250, ranged: 100, raider: 1_100, guard: 80 \},/g, "army: { infantry: 250, ranged: 100, raider: 1_100, guard: 80, heavy: 0, air: 0 },");
code = code.replace(/army: \{ infantry: 400, ranged: 2_200, raider: 200, guard: 400 \},/g, "army: { infantry: 400, ranged: 2_200, raider: 200, guard: 400, heavy: 0, air: 0 },");
code = code.replace(/army: \{ infantry: 3_000, ranged: 2_400, raider: 1_800, guard: 3_400 \},/g, "army: { infantry: 3_000, ranged: 2_400, raider: 1_800, guard: 3_400, heavy: 0, air: 0 },");
code = code.replace(/army: \{ infantry: Math\.floor\(size \* 0\.55\), ranged: Math\.floor\(size \* 0\.25\), raider: Math\.floor\(size \* 0\.15\), guard: Math\.floor\(size \* 0\.05\) \},/g, "army: { infantry: Math.floor(size * 0.55), ranged: Math.floor(size * 0.25), raider: Math.floor(size * 0.15), guard: Math.floor(size * 0.05), heavy: 0, air: 0 },");
fs.writeFileSync('f:/Projects/BusinessEmpire/src/data/warlords.ts', code, 'utf8');
console.log('Fixed warlords.ts');
