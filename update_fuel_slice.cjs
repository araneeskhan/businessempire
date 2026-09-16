const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/store/slices/transportationSlice.ts', 'utf8');

const regex = /const consumption = Math\.floor\(activeRouteCount \* 10 \* elapsed\);/;
const replace = `let totalVehicles = 0;
      if (state.ownedFleets) {
        Object.values(state.ownedFleets).forEach((f: any) => {
          totalVehicles += f.count;
        });
      }
      const consumption = Math.floor(totalVehicles * 1 * elapsed);`;

text = text.replace(regex, replace);
fs.writeFileSync('f:/Projects/BusinessEmpire/src/store/slices/transportationSlice.ts', text, 'utf8');
console.log("Updated fuel consumption logic");
