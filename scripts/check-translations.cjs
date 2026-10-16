const fs = require('node:fs');
const path = require('node:path');
const { readCommonCatalogs } = require('./localization-catalogs.cjs');
const root = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'src/i18n/source-manifest.json'), 'utf8'));
const common = readCommonCatalogs(root);
const source = { ...Object.fromEntries(manifest.map(entry => [entry.key, entry.key])), ...common.en };
const required = Object.keys(source);
const codes = ['es', 'fr', 'pt-BR', 'zh-Hans', 'it', 'tr', 'ar', 'hi', 'ur'];
const slots = text => [...text.matchAll(/{{\s*(\w+)\s*}}/g)].map(match => match[1]).sort().join(',');
if (process.argv.includes('--english')) {
  fs.mkdirSync(path.join(root, 'src/i18n/locales'), { recursive: true });
  fs.writeFileSync(path.join(root, 'src/i18n/locales/en.json'), JSON.stringify(source, null, 2) + '\n');
}
const reports = [];
for (const code of codes) {
  const file = path.join(root, 'src/i18n/locales', code + '.json');
  let translations;
  try { translations = { ...JSON.parse(fs.readFileSync(file, 'utf8')), ...common[code] }; }
  catch (error) { reports.push({ code, error: error.message, expected: required.length, translated: 0 }); continue; }
  const missing = [], empty = [], interpolation = [], unchanged = [];
  for (const key of required) {
    if (!Object.hasOwn(translations, key)) missing.push(key);
    else if (typeof translations[key] !== 'string' || !translations[key].trim()) empty.push(key);
    else if (slots(key) !== slots(translations[key])) interpolation.push(key);
    else if (key === translations[key]) unchanged.push(key);
  }
  reports.push({ code, expected: required.length, translated: required.length - missing.length - empty.length - interpolation.length,
    missing: missing.length, empty: empty.length, interpolation: interpolation.length, unchanged: unchanged.length,
    examples: { missing: missing.slice(0, 5), empty: empty.slice(0, 5), interpolation: interpolation.slice(0, 5) } });
}
console.log(JSON.stringify(reports, null, 2));
if (process.argv.includes('--strict') && reports.some(report => report.error || report.missing || report.empty || report.interpolation)) process.exitCode = 1;
