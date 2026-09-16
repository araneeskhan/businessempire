const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', 'utf8');

const regex = /<Panel padding=\{12\} headerTone="gold">[\s\S]*?<\/Panel>/;
const replace = `<Panel padding={16} headerTone="gold" style={{ marginBottom: 12 }}>
        <View style={s.rowBetween}>
          <View style={s.shrink}>
            <Label size={11}>LIFETIME LOGISTICS REVENUE</Label>
            <T3D variant="hero" size={28} ink="money" numberOfLines={1} adjustsFontSizeToFit>{fmt(totalTransportEarned ?? 0)}</T3D>
          </View>
          <Slot3D size={48} material="gold" icon={<Icons.trophy size={24} color={inkOnDark.money} />} />
        </View>
        {(weeklyCost > 0 || totalFleetMaintPerHour > 0) && (
          <Well style={{ marginTop: 12, paddingVertical: 10, paddingHorizontal: 12, flexDirection: 'row', gap: 12 }}>
            {weeklyCost > 0 && (
              <View style={{ flex: 1 }}>
                <Label size={9}>Driver Payroll</Label>
                <ValueSm size={12} ink="bad">-{fmt(weeklyCost)}/wk</ValueSm>
              </View>
            )}
            {totalFleetMaintPerHour > 0 && (
              <View style={{ flex: 1 }}>
                <Label size={9}>Maintenance</Label>
                <ValueSm size={12} ink="bad">-{fmt(totalFleetMaintPerHour)}/hr</ValueSm>
              </View>
            )}
          </Well>
        )}
      </Panel>`;

text = text.replace(regex, replace);
fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', text, 'utf8');
console.log("Updated Lifetime Revenue UI");
