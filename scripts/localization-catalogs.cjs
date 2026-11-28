const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const codes = ['en', 'es', 'fr', 'pt-BR', 'zh-Hans', 'it', 'tr', 'ar', 'hi', 'ur'];

// Read authored literal rows without executing application code in Node.
function readCommonCatalogs(root) {
  const rows = [];
  for (const name of ['armyExpeditionCatalog.ts', 'hubNavigationCatalog.ts', 'updateCatalog.ts', 'guidanceCatalog.ts', 'armyCatalog.ts', 'townCatalog.ts', 'propertyDistrictCatalog.ts', 'transportDistrictCatalog.ts', 'industryDistrictCatalog.ts', 'capitalCatalog.ts', 'operationalDistrictCatalog.ts', 'profileCatalog.ts', 'redesignCatalog.ts', 'catalog.ts', 'dashboardCatalog.ts']) {
    const file = path.join(root, 'src/i18n', name);
    const tree = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
    function visit(node) {
      if (ts.isArrayLiteralExpression(node) && node.elements.length === codes.length && node.elements.every(ts.isStringLiteral))
        rows.push(node.elements.map(element => element.text));
      ts.forEachChild(node, visit);
    }
    visit(tree);
  }
  return Object.fromEntries(codes.map((code, index) => [code, Object.fromEntries(rows.map(row => [row[0], row[index]]))]));
}

module.exports = { codes, readCommonCatalogs };
