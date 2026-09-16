const fs = require('fs');

let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/DashboardScreen.tsx', 'utf8');

const dailyBlockStart = text.indexOf('{/* \u256D\u2500\u2500 DAILY STREAK');
if (dailyBlockStart === -1) {
    const backupStart = text.indexOf('DAILY STREAK');
    console.log("Could not find exact block. Index of DAILY STREAK: ", backupStart);
}

const lines = text.split('\n');
let startIdx = -1;
let endIdx = -1;

for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes('DAILY STREAK')) {
        startIdx = i - 1; // get the comment line or before
    }
    if (startIdx !== -1 && lines[i].includes('ARMY')) {
        endIdx = i - 1;
        break;
    }
}

if (startIdx !== -1 && endIdx !== -1) {
    const dailyBlock = lines.slice(startIdx, endIdx);
    lines.splice(startIdx, endIdx - startIdx);
    
    let seasonIdx = -1;
    for (let i = 0; i < lines.length; i++) {
        if (lines[i].includes('<SeasonCard />')) {
            seasonIdx = i;
            break;
        }
    }
    
    if (seasonIdx !== -1) {
        lines.splice(seasonIdx + 1, 0, '', ...dailyBlock);
        fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/DashboardScreen.tsx', lines.join('\n'), 'utf8');
        console.log("Moved successfully.");
    }
}
