const fs = require('fs');

let nemesis = fs.readFileSync('f:/Projects/BusinessEmpire/src/data/nemesis.ts', 'utf8');
nemesis = nemesis.replace(
  "return {\n      infantry: Math.floor(size * 0.40),\n      ranged:   Math.floor(size * 0.25),\n      raider:   Math.floor(size * 0.20),\n      guard:    Math.floor(size * 0.15),\n    };",
  "return {\n      infantry: Math.floor(size * 0.30),\n      ranged:   Math.floor(size * 0.20),\n      raider:   Math.floor(size * 0.15),\n      guard:    Math.floor(size * 0.15),\n      heavy:    Math.floor(size * 0.10),\n      air:      Math.floor(size * 0.10),\n    };"
);
fs.writeFileSync('f:/Projects/BusinessEmpire/src/data/nemesis.ts', nemesis, 'utf8');

console.log("Fixed deriveValeArmy");
