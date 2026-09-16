const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx', 'utf8');

// 1. Add tab to BarracksSection
text = text.replace(
  "tabs={[\\n              { key: 'train', label: 'Train Troops', badge: readyBadge },\\n              { key: 'upgrade', label: 'Upgrade Barracks' },\\n            ]}",
  `tabs={[
              { key: 'train', label: 'Train Troops', badge: readyBadge },
              { key: 'discharge', label: 'Discharge' },
              { key: 'upgrade', label: 'Upgrade Barracks' },
            ]}`
);
text = text.replace(
  "const [tab, setTab] = useState<'train' | 'upgrade'>('train');",
  "const [tab, setTab] = useState<'train' | 'upgrade' | 'discharge'>('train');"
);
text = text.replace(
  "onChange={k => setTab(k as 'train' | 'upgrade')}",
  "onChange={k => setTab(k as 'train' | 'upgrade' | 'discharge')}"
);
text = text.replace(
  "{tab === 'train' ? <TrainTroopsTab /> : <BarracksUpgradeTab />}",
  "{tab === 'train' ? <TrainTroopsTab /> : tab === 'discharge' ? <DischargeTroopsTab /> : <BarracksUpgradeTab />}"
);

// 2. Insert DischargeTroopsTab
const dischargeTabCode = `
function DischargeTroopsTab() {
  const troops = useGameStore(st => st.troops);
  const dismissTroops = useGameStore(st => st.dismissTroops);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const toast = useToast();

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <Panel padding={12} title="Discharge Troops" headerTone="red">
        <Caption size={11}>
          Discharging troops instantly removes them from your roster. Use this to manage your upkeep if supplies are running low.
        </Caption>
      </Panel>
      {COMBAT_CLASSES.map(id => {
        const def = TROOP_BY_ID[id];
        const held = troops[id] ?? 0;
        if (held <= 0) return null;
        
        const n = counts[id] ?? 0;
        return (
          <Panel key={id} padding={12} headerTone="red" title={def.name}>
             <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12}}>
               <Chip label={\`\${held.toLocaleString()} HELD\`} material="slate" />
               <Btn3D label="Max" size="sm" material="gold" onPress={() => setCounts(c => ({...c, [id]: held}))} />
             </View>
             <View style={s.stepper}>
                <IconBtn3D icon={<Icons.minus size={14} color="#FFFFFF" />} size={30} material="slate" onPress={() => setCounts(c => ({ ...c, [id]: Math.max(0, (c[id]??0) - 100) }))} />
                <Bar3D value={held > 0 ? n / held : 0} material="red" height={16} style={s.flex1} label={\`\${n.toLocaleString()} / \${held.toLocaleString()}\`} />
                <IconBtn3D icon={<Icons.plus size={14} color="#FFFFFF" />} size={30} material="blue" onPress={() => setCounts(c => ({ ...c, [id]: Math.min(held, (c[id]??0) + 100) }))} />
             </View>
             <Btn3D label={n > 0 ? \`Discharge \${n.toLocaleString()}\` : "Discharge"} material={n > 0 ? "red" : "dim"} disabled={n <= 0} fullWidth style={s.mt8} onPress={() => {
                const ok = dismissTroops(id as any, n);
                if (ok) {
                   toast.show({ variant: 'success', title: 'Troops Discharged' });
                   setCounts(c => ({...c, [id]: 0}));
                }
             }} />
          </Panel>
        );
      })}
    </ScrollView>
  );
}
`;

text = text.replace("function BarracksUpgradeTab() {", dischargeTabCode + "\n\nfunction BarracksUpgradeTab() {");

fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx', text, 'utf8');
console.log("Updated Barracks with Discharge tab");
