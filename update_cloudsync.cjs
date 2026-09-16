const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/hooks/useCloudSync.ts', 'utf8');

if (!text.includes("'armyPresets'")) {
    text = text.replace(
        "'lastArmyRaidCheck', 'armyShieldBroken', 'armyIntroSeen',",
        "'lastArmyRaidCheck', 'armyShieldBroken', 'armyIntroSeen', 'armyPresets',"
    );
    text = text.replace(
        "'heroShards', 'ownedHeroes', 'activeHeroIds', 'nextFreeRecruitAt',",
        "'heroShards', 'ownedHeroes', 'activeHeroIds', 'nextFreeRecruitAt', 'heroXp',"
    );
    fs.writeFileSync('f:/Projects/BusinessEmpire/src/hooks/useCloudSync.ts', text, 'utf8');
    console.log("Updated useCloudSync.ts");
}
