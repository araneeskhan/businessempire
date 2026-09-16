const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx', 'utf8');

const regex = /<ScrollView contentContainerStyle=\{s.content\} showsVerticalScrollIndicator=\{false\}>/;
const replace = `<ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      {wounded > 0 && (
        <Btn3D
          label="Heal All Wounded"
          sublabel="Instantly queue max affordable"
          material="green"
          size="md"
          glow
          fullWidth
          style={{ marginBottom: 8 }}
          onPress={() => {
             const ok = (useGameStore.getState() as any).healAllWounded();
             if (ok) {
               toast.show({ variant: 'success', title: 'Mass Heal Initiated', subtitle: 'Wounded troops added to queue' });
             } else {
               toast.show({ variant: 'error', title: 'Cannot afford healing' });
             }
          }}
        />
      )}`;

if (text.includes("function TreatWoundedTab() {")) {
  // We need to target the specific ScrollView inside TreatWoundedTab
  const parts = text.split("function TreatWoundedTab() {");
  parts[1] = parts[1].replace(regex, replace);
  text = parts.join("function TreatWoundedTab() {");
}

fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/ArmyScreen.tsx', text, 'utf8');
console.log("Updated TreatWoundedTab");
