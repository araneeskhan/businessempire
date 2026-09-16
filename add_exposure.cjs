const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/DashboardScreen.tsx', 'utf8');

const target1 = "const loans              = useGameStore(s => s.loans);";
const replace1 = "const loans              = useGameStore(s => s.loans);\n    const exposure           = useGameStore(s => s.exposure || 0);";

const target2 = "{loans.length > 0 && (\n              <StatCell icon=\"warning\" value={fmt(loans.reduce((sum, l) => sum + l.totalDue, 0))} label=\"Active Debt\" ink=\"bad\" />\n            )}";
const replace2 = "{loans.length > 0 && (\n              <StatCell icon=\"warning\" value={fmt(loans.reduce((sum, l) => sum + l.totalDue, 0))} label=\"Active Debt\" ink=\"bad\" />\n            )}\n            {exposure > 0 && (\n              <StatCell icon=\"shield\" value={exposure.toFixed(1) + '/100'} label=\"Exposure\" ink={exposure > 80 ? 'bad' : exposure > 40 ? 'warn' : 'good'} />\n            )}";

if (text.includes(target1) && text.includes(target2)) {
    text = text.replace(target1, replace1).replace(target2, replace2);
    fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/DashboardScreen.tsx', text, 'utf8');
    console.log("Successfully added Exposure to Dashboard.");
} else {
    console.log("Could not find targets.");
}
