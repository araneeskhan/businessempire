const fs = require('fs');

let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/store/slices/crimeSlice.ts', 'utf8');

if (text.includes('crewLastRun[crewId] = lastRun + ticksMissed * intervalMs;')) {
    console.log("Bug found in crimeSlice!");
} else {
    console.log("Bug NOT found in crimeSlice.");
}
