const fs = require('fs');

let crimeCode = fs.readFileSync('f:/Projects/BusinessEmpire/src/store/slices/crimeSlice.ts', 'utf8');
crimeCode = crimeCode.replace(/4 \* 3_600_000/g, '1 * 3_600_000');
fs.writeFileSync('f:/Projects/BusinessEmpire/src/store/slices/crimeSlice.ts', crimeCode, 'utf8');

let hookCode = fs.readFileSync('f:/Projects/BusinessEmpire/src/hooks/useOfflineEarnings.ts', 'utf8');
hookCode = hookCode.replace('const MAX_OFFLINE_SECONDS = 1 * 3600;    // 1-hour cap', 'const MAX_OFFLINE_SECONDS = 30 * 60;     // 30-min cap');
// The comment for crime cap in useOfflineEarnings
hookCode = hookCode.replace('// `||` (not `??`) so a legacy 0 timestamp also falls back; cap runs at the 1h offline window', '// `||` (not `??`) so a legacy 0 timestamp also falls back; cap runs at the offline window');
// Wait, if MAX_OFFLINE_SECONDS is used for crime during useOfflineEarnings, it will be 30 mins, not 1 hr.
// The user says "reduce to 1 hr of payout !" which applies to the 4 hr backlog we just fixed.
// I will also make sure the useOfflineEarnings crime loop has a 1-hour cap if they want crime offline cap to be 1hr everywhere.
// But wait! `runCount = Math.min(Math.floor((now / 1000 - lastRun) / intervalS), Math.ceil(MAX_OFFLINE_SECONDS / intervalS));`
// I'll change it to `Math.ceil((1 * 3600) / intervalS))` just to be explicitly 1 hour for crimes, and 30 mins for normal earnings.
hookCode = hookCode.replace('Math.ceil(MAX_OFFLINE_SECONDS / intervalS)', 'Math.ceil((1 * 3600) / intervalS)');
fs.writeFileSync('f:/Projects/BusinessEmpire/src/hooks/useOfflineEarnings.ts', hookCode, 'utf8');

console.log("Replaced caps in crimeSlice and useOfflineEarnings.");
