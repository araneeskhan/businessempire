const fs = require('fs');
let code = fs.readFileSync('f:/Projects/BusinessEmpire/src/store/slices/megaProjectsSlice.ts', 'utf8');

code = code.replace(
    /stageStartedAt: proj\.stageStartedAt \+ timePaused/g,
    `stageStartedAt: proj.stageStartedAt + protestDef.delayMs`
);

fs.writeFileSync('f:/Projects/BusinessEmpire/src/store/slices/megaProjectsSlice.ts', code, 'utf8');
console.log('Fixed protest bug.');
