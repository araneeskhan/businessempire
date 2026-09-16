const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', 'utf8');

const regex1 = /onPress=\{\(\) => buyFuel\((10000|50000)\)\}/g;
const replace1 = (match, qty) => `onPress={() => {
              const cost = ${qty} * currentFuelPrice;
              const ok = buyFuel(${qty});
              if (ok) {
                toast.show({ variant: 'success', title: \`Bought \${fmt(${qty})} Gal Oil\`, subtitle: \`-\$\${fmt(cost)}\` });
                haptics.success();
              } else {
                toast.show({ variant: 'error', title: 'Cannot buy oil' });
              }
            }}`;
            
text = text.replace(regex1, replace1);

const regex2 = /onPress=\{upgradeFuelCapacity\}/g;
const replace2 = `onPress={() => {
              const ok = upgradeFuelCapacity();
              if (ok) {
                toast.show({ variant: 'success', title: 'Upgraded Fuel Capacity', subtitle: 'Max capacity doubled!' });
                haptics.success();
              }
            }}`;

text = text.replace(regex2, replace2);

fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx', text, 'utf8');
console.log("Toasts added to Fuel Market UI");
