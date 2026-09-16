const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/store/gameStore.ts', 'utf8');

if (!text.includes("armyPresets: {},")) {
    text = text.replace(
        "troopsLostTotal: 0,",
        "troopsLostTotal: 0,\n      armyPresets: {},"
    );
    text = text.replace(
        "heroShards: {},",
        "heroShards: {},\n      heroXp: {},"
    );
    fs.writeFileSync('f:/Projects/BusinessEmpire/src/store/gameStore.ts', text, 'utf8');
    console.log("Updated gameStore.ts initial state");
} else {
    console.log("gameStore.ts initial state already updated");
}
