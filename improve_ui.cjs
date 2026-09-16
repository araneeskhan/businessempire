const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', 'utf8');

// Update Cell to accept icon
text = text.replace(
  "function Cell({ value, label, ink = 'primary' }: { value: string; label: string; ink?: InkRole }) {",
  "function Cell({ value, label, ink = 'primary', icon }: { value: string; label: string; ink?: InkRole; icon?: React.ReactNode }) {"
);
text = text.replace(
  "<Value size={15} ink={ink} numberOfLines={1} adjustsFontSizeToFit>{value}</Value>",
  "{icon && <View style={{marginBottom: 4}}>{icon}</View>}\n      <Value size={15} ink={ink} numberOfLines={1} adjustsFontSizeToFit>{value}</Value>"
);

// Update OverviewTab tiles
const tileRowRegex = /<View style=\{s\.tileRow\}>\s*<Cell value=\{fmt\(ips\)\} label="Income\/sec" ink="good" \/>\s*<Cell value=\{String\(totalUnits\)\} label="Fleet Units" \/>\s*<Cell value=\{String\(routes\.length\)\} label="Routes" \/>\s*<\/View>/;
const newTileRow = `<View style={s.tileRow}>
        <Cell icon={<Icons.income size={18} color={inkOnDark.good} />} value={fmt(ips)} label="Income/sec" ink="good" />
        <Cell icon={<Icons.truck size={18} color={inkOnDark.primary} />} value={String(totalUnits)} label="Fleet Units" />
        <Cell icon={<Icons.globe size={18} color={inkOnDark.primary} />} value={String(routes.length)} label="Routes" />
      </View>`;
text = text.replace(tileRowRegex, newTileRow);

// Update Fleet Breakdown
const breakdownRegex = /<View style=\{s\.tileGrid\}>\s*\{\(\['road', 'rail', 'sea', 'air'\] as FleetCategory\[\]\)\.map\(cat => \(\s*<Cell key=\{cat\} value=\{fmt\(catIPS\[cat\]\)\} label=\{`\$\{cat\}\/s`\} ink="good" \/>\s*\)\)\}\s*<\/View>/;
const newBreakdown = `<View style={s.tileGrid}>
          {(['road', 'rail', 'sea', 'air'] as FleetCategory[]).map(cat => {
            const iconMap = { road: Icons.car, rail: Icons.train, sea: Icons.anchor, air: Icons.plane };
            const CatIcon = iconMap[cat];
            return (
              <Cell key={cat} icon={<CatIcon size={16} color={inkOnDark.muted} />} value={fmt(catIPS[cat])} label={\`\${cat.toUpperCase()}/s\`} ink="good" />
            );
          })}
        </View>`;
text = text.replace(breakdownRegex, newBreakdown);

fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', text, 'utf8');
console.log("Updated OverviewTab UI");
