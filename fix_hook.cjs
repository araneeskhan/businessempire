const fs = require('fs');
let code = fs.readFileSync('f:/Projects/BusinessEmpire/src/hooks/useOfflineEarnings.ts', 'utf8');

const regex = /const runCount\s*=\s*Math\.min\(Math\.floor\(\(now \/ 1000 - lastRun\) \/ intervalS\), Math\.ceil\(\(1 \* 3600\) \/ intervalS\)\);\s*if \(runCount <= 0\) continue;\s*newCrewLastRun\[crewId\] = \(lastRun \+ runCount \* intervalS\) \* 1000;/g;

const fixed = `const totalRuns = Math.floor((now / 1000 - lastRun) / intervalS);
      if (totalRuns <= 0) continue;

      newCrewLastRun[crewId] = (lastRun + totalRuns * intervalS) * 1000;
      const runCount = Math.min(totalRuns, Math.ceil((1 * 3600) / intervalS));`;

code = code.replace(regex, fixed);
fs.writeFileSync('f:/Projects/BusinessEmpire/src/hooks/useOfflineEarnings.ts', code, 'utf8');
console.log('Fixed useOfflineEarnings backlog handling.');
