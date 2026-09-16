const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/theme/icons.ts', 'utf8');

if (!text.includes("train:       'train',")) {
    text = text.replace("car:         'car',", "car:         'car',\n  train:       'train',");
    fs.writeFileSync('f:/Projects/BusinessEmpire/src/theme/icons.ts', text, 'utf8');
    console.log("Added train icon");
}
