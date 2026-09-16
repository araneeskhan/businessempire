const fs = require('fs');
let code = fs.readFileSync('f:/Projects/BusinessEmpire/src/components/ProfileModal.tsx', 'utf8');
code = code.replace(/troops: \{ infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0, spy: 0, heavy: 0, air: 0 \}/g, "troops: { infantry: 0, ranged: 0, raider: 0, guard: 0, spy: 0, heavy: 0, air: 0 }");
fs.writeFileSync('f:/Projects/BusinessEmpire/src/components/ProfileModal.tsx', code, 'utf8');
console.log('Fixed ProfileModal.tsx');
