const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/data/troops.ts', 'utf8');

// 1. Add to CombatClassId
const classRegex = /export type TroopClassId = 'infantry' \| 'ranged' \| 'raider' \| 'guard' \| 'spy';/;
const classReplacement = `export type TroopClassId = 'infantry' | 'ranged' | 'raider' | 'guard' | 'spy' | 'heavy' | 'air';`;
text = text.replace(classRegex, classReplacement);

const combatClassRegex = /export const COMBAT_CLASSES: CombatClassId\[\] = \['infantry', 'ranged', 'raider', 'guard'\];/;
const combatClassReplacement = `export const COMBAT_CLASSES: CombatClassId[] = ['infantry', 'ranged', 'raider', 'guard', 'heavy', 'air'];`;
text = text.replace(combatClassRegex, combatClassReplacement);

// 2. Add to COUNTER_MATRIX
const matrixRegex = /export const COUNTER_MATRIX: Record<CombatClassId, Record<CombatClassId, number>> = \{[\s\S]*?\};/;
const matrixReplacement = `export const COUNTER_MATRIX: Record<CombatClassId, Record<CombatClassId, number>> = {
  infantry: { infantry: COUNTER_EVEN,    ranged: COUNTER_PENALTY, raider: COUNTER_BONUS,   guard: COUNTER_EVEN,    heavy: COUNTER_PENALTY, air: COUNTER_EVEN },
  ranged:   { infantry: COUNTER_BONUS,   ranged: COUNTER_EVEN,    raider: COUNTER_PENALTY, guard: COUNTER_EVEN,    heavy: COUNTER_PENALTY, air: COUNTER_BONUS },
  raider:   { infantry: COUNTER_PENALTY, ranged: COUNTER_BONUS,   raider: COUNTER_EVEN,    guard: COUNTER_EVEN,    heavy: COUNTER_BONUS,   air: COUNTER_PENALTY },
  guard:    { infantry: COUNTER_EVEN,    ranged: COUNTER_EVEN,    raider: COUNTER_EVEN,    guard: COUNTER_EVEN,    heavy: COUNTER_EVEN,    air: COUNTER_BONUS },
  heavy:    { infantry: COUNTER_BONUS,   ranged: COUNTER_BONUS,   raider: COUNTER_PENALTY, guard: COUNTER_EVEN,    heavy: COUNTER_EVEN,    air: COUNTER_PENALTY },
  air:      { infantry: COUNTER_EVEN,    ranged: COUNTER_PENALTY, raider: COUNTER_BONUS,   guard: COUNTER_PENALTY, heavy: COUNTER_BONUS,   air: COUNTER_EVEN },
};`;
text = text.replace(matrixRegex, matrixReplacement);

// 3. Add to TROOP_IMAGES (reuse)
const imagesRegex = /export const TROOP_IMAGES: Record<TroopClassId, any> = \{[\s\S]*?\};/;
const imagesReplacement = `export const TROOP_IMAGES: Record<TroopClassId, any> = {
  infantry: require('../../assets/images/troops/troop_enforcer.png'),
  ranged:   require('../../assets/images/troops/troop_sharpshooter.png'),
  raider:   require('../../assets/images/troops/troop_raider.png'),
  guard:    require('../../assets/images/troops/troop_warden.png'),
  spy:      require('../../assets/images/troops/troop_operative.png'),
  heavy:    require('../../assets/images/troops/troop_warden.png'),
  air:      require('../../assets/images/troops/troop_operative.png'),
};`;
text = text.replace(imagesRegex, imagesReplacement);

// 4. Add to TROOP_CATALOG
const spyDefRegex = /\{\s*id: 'spy',[\s\S]*?hospitalRate: 0,\s*\},/;
const spyDefMatch = text.match(spyDefRegex)[0];
const newDefs = `  {
    id: 'heavy',
    name: 'Juggernauts',
    description: 'Heavily armored shock troops. Devastates infantry and marksmen, but outmaneuvered by raiders and drones.',
    flavour: 'Walking tanks.',
    icon: 'shield',
    image: TROOP_IMAGES.heavy,
    material: 'slate',
    attack: 35, health: 180, defense: 30, speed: 2, range: 1,
    carryCapacity: 3000,
    trainCostMoney: 35_000,
    trainCostSupplies: 45,
    trainSecPerUnit: 120,
    upkeepSuppliesPerSec: perMin(2.5),
    hospitalRate: 0.60,
  },
  {
    id: 'air',
    name: 'Drones',
    description: 'Unmanned combat aerial vehicles. Rains fire on juggernauts and raiders, but easily shot down by marksmen and wardens.',
    flavour: 'Death from above.',
    icon: 'plane',
    image: TROOP_IMAGES.air,
    material: 'blue',
    attack: 55, health: 35, defense: 5, speed: 18, range: 4,
    carryCapacity: 1500,
    trainCostMoney: 55_000,
    trainCostSupplies: 15,
    trainSecPerUnit: 95,
    upkeepSuppliesPerSec: perMin(1.8),
    hospitalRate: 0.25,
  },`;
text = text.replace(spyDefRegex, spyDefMatch + '\n' + newDefs);

fs.writeFileSync('f:/Projects/BusinessEmpire/src/data/troops.ts', text, 'utf8');
console.log("Added heavy and air to troops.ts");
