const fs = require('fs');

let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/data/warlords.ts', 'utf8');

// Warlords
text = text.replace("lootPoolPct: 0.004, lootFloor: 25_000", "lootPoolPct: 0.002, lootFloor: 12_500");
text = text.replace("lootPoolPct: 0.008, lootFloor: 120_000", "lootPoolPct: 0.004, lootFloor: 60_000");
text = text.replace("lootPoolPct: 0.015, lootFloor: 900_000", "lootPoolPct: 0.0075, lootFloor: 450_000");
text = text.replace("lootPoolPct: 0.018, lootFloor: 1_400_000", "lootPoolPct: 0.009, lootFloor: 700_000");
text = text.replace("lootPoolPct: 0.030, lootFloor: 8_000_000", "lootPoolPct: 0.015, lootFloor: 4_000_000");
text = text.replace("lootPoolPct: 0.035, lootFloor: 14_000_000", "lootPoolPct: 0.0175, lootFloor: 7_000_000");
text = text.replace("lootPoolPct: 0.055, lootFloor: 90_000_000", "lootPoolPct: 0.0275, lootFloor: 45_000_000");
text = text.replace("lootPoolPct: 0.090, lootFloor: 1_200_000_000", "lootPoolPct: 0.045, lootFloor: 600_000_000");

// Ghosts
text = text.replace("lootPool: Math.max(50_000, Math.floor(nw * 0.012)),", "lootPool: Math.max(25_000, Math.floor(nw * 0.006)),");

fs.writeFileSync('f:/Projects/BusinessEmpire/src/data/warlords.ts', text, 'utf8');
console.log("Reduced loot values in warlords.ts");
