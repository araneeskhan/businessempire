const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/store/slices/propertiesSlice.ts', 'utf8');

const regex1 = /const cost = Math\.max\(Math\.floor\(def\.cost \* 0\.1\), Math\.floor\(ips \* 60\)\);/;
const replace1 = "const cost = Math.floor(ips * 60);";

const regex2 = /const cost = Math\.max\(def\.cost \* existing\.count \* 0\.15, Math\.floor\(ips \* 300\)\);/;
const replace2 = "const cost = Math.floor(ips * 300);";

if (regex1.test(text) && regex2.test(text)) {
    text = text.replace(regex1, replace1).replace(regex2, replace2);
    fs.writeFileSync('f:/Projects/BusinessEmpire/src/store/slices/propertiesSlice.ts', text, 'utf8');
    console.log("Successfully updated costs in propertiesSlice");
} else {
    console.log("Could not find regex targets");
}
