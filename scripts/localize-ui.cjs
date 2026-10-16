// Mechanical opt-in for literal UI copy only. Never rewrites dynamic player data.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const catalogSource = ts.createSourceFile('catalog.ts', fs.readFileSync(path.join(root, 'src/i18n/catalog.ts'), 'utf8'), ts.ScriptTarget.Latest, true);
const keys = new Set();
function collect(node) {
  if (ts.isArrayLiteralExpression(node) && node.elements.length === 10 && node.elements.every(ts.isStringLiteral)) keys.add(node.elements[0].text.toLowerCase());
  ts.forEachChild(node, collect);
}
collect(catalogSource);
let count = 0;
function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) { walk(file); continue; }
    if (!file.endsWith('.tsx') || file.includes('.test.')) continue;
    const source = fs.readFileSync(file, 'utf8');
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const names = new Set();
    for (const node of tree.statements) {
      if (!ts.isImportDeclaration(node) || !ts.isStringLiteral(node.moduleSpecifier) || !/ui3d/.test(node.moduleSpecifier.text)) continue;
      const bindings = node.importClause?.namedBindings;
      if (bindings && ts.isNamedImports(bindings)) for (const binding of bindings.elements) {
        if (['T3D', 'Body', 'Caption', 'Label', 'Value', 'ValueSm'].includes((binding.propertyName ?? binding.name).text)) names.add(binding.name.text);
      }
    }
    const inserts = [];
    function visit(node) {
      if (ts.isJsxElement(node)) {
        const opening = node.openingElement;
        if (names.has(opening.tagName.getText(tree)) && !opening.attributes.properties.some(p => ts.isJsxAttribute(p) && p.name.getText(tree) === 'localize')) {
          const parts = node.children.filter(child => !(ts.isJsxText(child) && !child.text.trim()));
          let text;
          if (parts.length === 1) {
            const part = parts[0];
            if (ts.isJsxText(part)) text = part.text.replace(/\s+/g, ' ').trim();
            else if (ts.isJsxExpression(part) && part.expression && ts.isStringLiteral(part.expression)) text = part.expression.text;
          }
          if (text && keys.has(text.toLowerCase())) inserts.push(opening.tagName.end);
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(tree);
    if (inserts.length) {
      let result = source;
      for (const offset of inserts.sort((a, b) => b - a)) result = result.slice(0, offset) + ' localize' + result.slice(offset);
      fs.writeFileSync(file, result);
      count += inserts.length;
      console.log(`${path.relative(root, file)}: ${inserts.length}`);
    }
  }
}
walk(path.join(root, 'src'));
console.log(`Localized ${count} static labels.`);
