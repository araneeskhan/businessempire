const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/store/slices/armySlice.ts', 'utf8');

const regex = /healTroops: \(classId, count\) => \{[\s\S]*?get\(\)\._logTx\('army_heal', \`Treating \$\{n\}- \$\{TROOP_BY_ID\[classId\].name\}\`, -cost.money\);\s*return true;\s*\},/;
const replacement = `healTroops: (classId, count) => {
      const s = get();
      const wounded = s.hospital[classId] ?? 0;
      const n = Math.min(wounded, Math.max(0, Math.floor(count)));
      if (n <= 0) return false;
  
      const cost = treatmentCost(classId, n);
      if (s.money.lt(cost.money) || s.supplies < cost.supplies) return false;
  
      const durationSec = treatmentDurationSec(classId, n, s.healSpeedMult());
  
      set(st => ({
        money: st.money.subtract(cost.money),
        supplies: st.supplies - cost.supplies,
        hospital: { ...st.hospital, [classId]: (st.hospital[classId] ?? 0) - n },
        activeHealing: [
          ...st.activeHealing,
          { classId, count: n, readyAt: Date.now() + durationSec * 1000 },
        ],
      }));
      get()._logTx('army_heal', \`Treating \${n}x \${TROOP_BY_ID[classId].name}\`, -cost.money);
      return true;
    },

    healAllWounded: () => {
      const s = get();
      let totalMoneyCost = 0;
      let totalSuppliesCost = 0;
      let newHospital = { ...s.hospital };
      let newHealing = [ ...s.activeHealing ];
      let anyHealed = false;

      // Sort classes so we heal cheapest first, or just iterate. We'll just iterate for simplicity.
      for (const classId of COMBAT_CLASSES) {
        const wounded = newHospital[classId] ?? 0;
        if (wounded <= 0) continue;
        
        let affordableN = wounded;
        // Check if we can afford the full amount, if not, find max we can afford
        let cost = treatmentCost(classId, affordableN);
        while (affordableN > 0 && (s.money.lt(totalMoneyCost + cost.money) || s.supplies < totalSuppliesCost + cost.supplies)) {
           affordableN = Math.floor(affordableN / 2);
           cost = treatmentCost(classId, affordableN);
        }
        
        if (affordableN <= 0) continue;
        // Fine tune upward
        while (affordableN < wounded) {
           const nextCost = treatmentCost(classId, affordableN + 1);
           if (s.money.lt(totalMoneyCost + nextCost.money) || s.supplies < totalSuppliesCost + nextCost.supplies) break;
           affordableN++;
           cost = nextCost;
        }

        if (affordableN > 0) {
          totalMoneyCost += cost.money;
          totalSuppliesCost += cost.supplies;
          newHospital[classId] -= affordableN;
          const durationSec = treatmentDurationSec(classId, affordableN, s.healSpeedMult());
          newHealing.push({ classId, count: affordableN, readyAt: Date.now() + durationSec * 1000 });
          anyHealed = true;
        }
      }

      if (!anyHealed) return false;

      set(st => ({
        money: st.money.subtract(totalMoneyCost),
        supplies: st.supplies - totalSuppliesCost,
        hospital: newHospital,
        activeHealing: newHealing,
      }));
      get()._logTx('army_heal', \`Mass Treat Wounded\`, -totalMoneyCost);
      return true;
    },
    
    saveArmyPreset: (name, army) => {
      set(st => ({
        armyPresets: { ...st.armyPresets, [name]: { ...army } }
      }));
    },
    
    deleteArmyPreset: (name) => {
      set(st => {
        const newPresets = { ...st.armyPresets };
        delete newPresets[name];
        return { armyPresets: newPresets };
      });
    },`;

text = text.replace(regex, replacement);
fs.writeFileSync('f:/Projects/BusinessEmpire/src/store/slices/armySlice.ts', text, 'utf8');
console.log("Updated armySlice.ts");
