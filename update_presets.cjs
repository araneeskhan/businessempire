const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx', 'utf8');

const regex = /const \[force, setForce\] = useState<ArmyComposition>\(emptyComposition\(\)\);/;
const replacement = `const [force, setForce] = useState<ArmyComposition>(emptyComposition());
    const armyPresets = useGameStore(st => (st as any).armyPresets || {});
    const saveArmyPreset = useGameStore(st => (st as any).saveArmyPreset);
    const deleteArmyPreset = useGameStore(st => (st as any).deleteArmyPreset);
    const toast = useToast();`;

text = text.replace(regex, replacement);

const presetsRegex = /<SectionTitle title="Choose your force" action=\{\`\$\{total\.toLocaleString\(\)\} marching\`\} \/>/;
const presetsReplacement = `<SectionTitle title="Choose your force" action={\`\${total.toLocaleString()} marching\`} />
        {Object.keys(armyPresets).length > 0 && (
           <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8}}>
             {Object.keys(armyPresets).map(presetName => (
               <Btn3D key={presetName} label={presetName} material="gold" size="sm" onPress={() => setForce(armyPresets[presetName])} onLongPress={() => {
                 deleteArmyPreset(presetName);
                 toast.show({ variant: 'info', title: 'Preset deleted' });
               }} />
             ))}
           </View>
        )}`;
text = text.replace(presetsRegex, presetsReplacement);

// Add Save Preset button near "Suggest Force"
const suggestRegex = /<Btn3D\s*label="Clear" size="sm" material="slate" style=\{s\.flex1\}\s*onPress=\{\(\) => setForce\(emptyComposition\(\)\)\}\s*\/>/;
const suggestReplacement = `<Btn3D
            label="Clear" size="sm" material="slate" style={s.flex1}
            onPress={() => setForce(emptyComposition())}
          />
          <Btn3D
            label="Save Preset" size="sm" material="green" style={s.flex1} disabled={total === 0}
            onPress={() => {
               // A hacky prompt workaround since react-native doesn't have a prompt.
               // We will just save it as "Preset {n}"
               const num = Object.keys(armyPresets).length + 1;
               saveArmyPreset(\`Preset \${num}\`, force);
               toast.show({ variant: 'success', title: 'Preset saved', subtitle: 'Long press preset to delete' });
            }}
          />`;
text = text.replace(suggestRegex, suggestReplacement);

fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx', text, 'utf8');
console.log("Updated AttackPlanner with Presets");
