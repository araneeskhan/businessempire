const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/store/types.ts', 'utf8');

if (!text.includes("armyPresets: Record<string, ArmyComposition>;")) {
    text = text.replace(
        "troopsLostTotal: number;",
        "troopsLostTotal: number;\n  armyPresets: Record<string, ArmyComposition>;"
    );
    text = text.replace(
        "healTroops: (classId: CombatClassId, count: number) => boolean;",
        "healTroops: (classId: CombatClassId, count: number) => boolean;\n  healAllWounded: () => boolean;\n  saveArmyPreset: (name: string, army: ArmyComposition) => void;\n  deleteArmyPreset: (name: string) => void;"
    );
    text = text.replace(
        "heroShards: Record<string, number>;",
        "heroShards: Record<string, number>;\n  heroXp: Record<string, number>;"
    );
    fs.writeFileSync('f:/Projects/BusinessEmpire/src/store/types.ts', text, 'utf8');
    console.log("Updated types.ts");
} else {
    console.log("types.ts already updated");
}
