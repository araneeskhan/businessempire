const fs = require('fs');
let code = fs.readFileSync('f:/Projects/BusinessEmpire/src/store/slices/crimeSlice.ts', 'utf8');

const buggy = `        const ticksMissed = Math.min(Math.floor((now - lastRun) / intervalMs), Math.ceil(4 * 3_600_000 / intervalMs));
      if (ticksMissed <= 0) { if (!crewLastRun[crewId]) crewLastRun[crewId] = now; continue; }

      crewLastRun[crewId] = lastRun + ticksMissed * intervalMs;`;

// A more robust regex replacement since whitespace might vary slightly
code = code.replace(
    /const ticksMissed = Math\.min\(Math\.floor\(\(now - lastRun\) \/ intervalMs\), Math\.ceil\(4 \* 3_600_000 \/ intervalMs\)\);\s*if \(ticksMissed <= 0\) \{ if \(!crewLastRun\[crewId\]\) crewLastRun\[crewId\] = now; continue; \}\s*crewLastRun\[crewId\] = lastRun \+ ticksMissed \* intervalMs;/g,
    `const totalTicksPassed = Math.floor((now - lastRun) / intervalMs);
      if (totalTicksPassed <= 0) { if (!crewLastRun[crewId]) crewLastRun[crewId] = now; continue; }

      crewLastRun[crewId] = lastRun + totalTicksPassed * intervalMs;
      const ticksMissed = Math.min(totalTicksPassed, Math.ceil(4 * 3_600_000 / intervalMs));`
);

fs.writeFileSync('f:/Projects/BusinessEmpire/src/store/slices/crimeSlice.ts', code, 'utf8');
console.log('Regex replace complete.');
