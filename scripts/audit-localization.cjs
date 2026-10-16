const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { readCommonCatalogs } = require('./localization-catalogs.cjs');
const root = path.resolve(__dirname, '..');
const entries = new Map();
const fields = new Set(['title', 'label', 'subtitle', 'sublabel', 'eyebrow', 'description', 'desc', 'detail', 'body', 'message', 'tagline', 'flavor', 'flavour', 'summary', 'hint', 'reason', 'pitch', 'opening', 'familiar', 'codename', 'perkDescription', 'effectDescription', 'benefit', 'agenda', 'specialty', 'purpose', 'backstory', 'objective', 'perkTitle', 'perkDesc', 'provenance', 'categoryLabel', 'heading', 'note', 'cta', 'buttonText', 'confirmLabel', 'cancelLabel', 'placeholder', 'accessibilityLabel', 'accessibilityHint', 'emptyText']);
const textTags = new Set(['Text', 'T3D', 'Body', 'BodyBold', 'Caption', 'Label', 'Value', 'ValueSm', 'Heading', 'Title', 'Display', 'Hero', 'Money', 'GameText', 'LocalizedText', 'GameLocalizedText']);
function add(key, file, node, template = false) {
  key = key.replace(/\s+/g, ' ').trim();
  if (!/[a-zA-Z]{2}/.test(key) || /^(https?:|mailto:|#[0-9a-f]|[./\\])/.test(key) || key.length > 2000) return;
  const ref = path.relative(root, file).replace(/\\/g, '/') + ':' + (node.getSourceFile().getLineAndCharacterOfPosition(node.getStart()).line + 1);
  if (!entries.has(key)) entries.set(key, { key, template, refs: [] });
  const entry = entries.get(key);
  if (!entry.refs.includes(ref)) entry.refs.push(ref);
}
function collectExpression(node, file) {
  if (!node) return;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) add(node.text, file, node);
  else if (ts.isTemplateExpression(node)) {
    let key = node.head.text;
    node.templateSpans.forEach((span, index) => { key += '{{v' + (index + 1) + '}}' + span.literal.text; });
    add(key, file, node, true);
  } else if (ts.isConditionalExpression(node)) {
    collectExpression(node.whenTrue, file); collectExpression(node.whenFalse, file);
  } else if (ts.isParenthesizedExpression(node)) collectExpression(node.expression, file);
}
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) { if (!['i18n', '__tests__'].includes(entry.name)) walk(file); continue; }
    if (!/\.tsx?$/.test(file) || /\.test\./.test(file)) continue;
    const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
    function visit(node) {
      // Copy also originates in local formatter functions and store-generated
      // reports. Inventory natural-language literals even when no JSX sees them.
      if (ts.isStringLiteral(node) && /[A-Za-z]{2,}\s+[A-Za-z]{2,}/.test(node.text)) add(node.text, file, node);
      if (ts.isTemplateExpression(node) && /[a-zA-Z]{2}\s|\s[a-zA-Z]{2}/.test(node.head.text + node.templateSpans.map(span => span.literal.text).join(' '))) collectExpression(node, file);
      if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && !ts.isPropertyAssignment(node.parent?.parent)) {
        let declaration = node.parent;
        while (declaration && !ts.isVariableDeclaration(declaration)) declaration = declaration.parent;
        if (declaration && /(?:LABEL|BLURB|DESCRIPTION|COPY|TOOLTIP|NAMES)(?:S)?(?:_|$)/i.test(declaration.name.getText(source))) add(node.text, file, node);
      }
      // Narrative paragraphs and dialogue can live in arrays rather than named
      // UI fields. Only inspect authored data modules, never player snapshots.
      if (ts.isStringLiteral(node) && file.includes(path.sep + 'data' + path.sep) && /[a-zA-Z]+\s+[a-zA-Z]+/.test(node.text)) add(node.text, file, node);
      if (ts.isTemplateExpression(node) && file.includes(path.sep + 'data' + path.sep)
        && /[a-zA-Z]{2}\s|\s[a-zA-Z]{2}/.test(node.head.text + node.templateSpans.map(span => span.literal.text).join(' '))) collectExpression(node, file);
      if (ts.isJsxElement(node) && textTags.has(node.openingElement.tagName.getText(source))) {
        for (const child of node.children) {
          if (ts.isJsxText(child)) add(child.text, file, child);
          else if (ts.isJsxExpression(child)) collectExpression(child.expression, file);
        }
      } else if (ts.isJsxAttribute(node) && fields.has(node.name.getText(source))) {
        const value = node.initializer;
        collectExpression(value && ts.isJsxExpression(value) ? value.expression : value, file);
      } else if (ts.isPropertyAssignment(node)) {
        const name = ts.isIdentifier(node.name) || ts.isStringLiteral(node.name) ? node.name.text : '';
        if (fields.has(name) || (name === 'name' && file.includes(path.sep + 'data' + path.sep))) collectExpression(node.initializer, file);
      } else if (ts.isCallExpression(node) && /^(setError|setInfo|setMessage|alert|t|translateLabel)$/.test(node.expression.getText(source))) {
        collectExpression(node.arguments[0], file);
      } else if (ts.isNewExpression(node) && node.expression.getText(source) === 'Error') collectExpression(node.arguments?.[0], file);
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
}
walk(path.join(root, 'src'));
const manifest = [...entries.values()].sort((a, b) => a.key.localeCompare(b.key, 'en'));
const output = path.join(root, 'src/i18n/source-manifest.json');
if (process.argv.includes('--check')) {
  const recorded = new Set([...JSON.parse(fs.readFileSync(output, 'utf8')).map(entry => entry.key), ...Object.keys(readCommonCatalogs(root).en)]);
  const added = manifest.filter(entry => !recorded.has(entry.key));
  console.log(JSON.stringify({ entries: manifest.length, unrecorded: added.length, examples: added.slice(0, 20) }, null, 2));
  if (added.length) process.exitCode = 1;
} else {
  // Retain messages moved out of JSX by the codemod and keys used by older saves.
  const merged = new Map(JSON.parse(fs.readFileSync(output, 'utf8')).map(entry => [entry.key, entry]));
  for (const entry of manifest) merged.set(entry.key, entry);
  const all = [...merged.values()].sort((a, b) => a.key.localeCompare(b.key, 'en'));
  fs.writeFileSync(output, JSON.stringify(all, null, 2) + '\n');
  console.log(JSON.stringify({ entries: all.length, templates: all.filter(e => e.template).length, output }, null, 2));
}
