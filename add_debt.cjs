const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/DashboardScreen.tsx', 'utf8');

const regex = /label="Reputation"[\s\S]*?<\/View>/;
const replace = `label="Reputation"
              ink={reputation >= 70 ? 'good' : reputation >= 40 ? 'warn' : 'bad'} />
            {loans.length > 0 && (
              <StatCell icon="warning" value={fmt(loans.reduce((sum, l) => sum + l.totalDue, 0))} label="Active Debt" ink="bad" />
            )}
          </View>`;

if (regex.test(text)) {
    text = text.replace(regex, replace);
    fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/DashboardScreen.tsx', text, 'utf8');
    console.log("Successfully added Active Debt to KPI Grid.");
} else {
    console.log("Could not find KPI Grid regex match.");
}
