const fs = require('fs');
let code = fs.readFileSync('f:/Projects/BusinessEmpire/src/store/slices/crimeSlice.ts', 'utf8');

const buggy = `        const ticksMissed = Math.min(Math.floor((now - lastRun) / intervalMs), Math.ceil(4 * 3_600_000 / intervalMs));
        if (ticksMissed <= 0) { if (!crewLastRun[crewId]) crewLastRun[crewId] = now; continue; }

        crewLastRun[crewId] = lastRun + ticksMissed * intervalMs;`;

const fixed = `        const totalTicksPassed = Math.floor((now - lastRun) / intervalMs);
        if (totalTicksPassed <= 0) { if (!crewLastRun[crewId]) crewLastRun[crewId] = now; continue; }

        crewLastRun[crewId] = lastRun + totalTicksPassed * intervalMs;
        const ticksMissed = Math.min(totalTicksPassed, Math.ceil(4 * 3_600_000 / intervalMs));`;

if (code.includes(buggy)) {
    code = code.replace(buggy, fixed);
    fs.writeFileSync('f:/Projects/BusinessEmpire/src/store/slices/crimeSlice.ts', code, 'utf8');
    console.log('Fixed offline crime loop bug.');
} else {
    console.log('Bug not found exactly as expected.');
}
