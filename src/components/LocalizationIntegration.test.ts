import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { Text, StyleSheet } from 'react-native';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { LocalizedText, LocalizedMessage } from '../i18n/LocalizedText';
import { localizedFont, setLanguage } from '../i18n';
import { catalogs } from '../i18n/catalog';

const { transformSource } = require('../../scripts/localize-game.cjs');
const { readCommonCatalogs } = require('../../scripts/localization-catalogs.cjs');
const root = path.resolve(__dirname, '../..');
const file = path.join(root, 'src/components/Fixture.tsx');
const keys = new Set(['Empire', 'Settings', 'Open', 'Closed', 'Level {{v1}}', 'Total {{v1}} coins', 'Welcome {{v1}}'].map(key => key.toLowerCase()));
const header = "import { Text as NativeText } from 'react-native';\nimport { T3D, Caption as Copy } from './ui3d';\n";
function transform(body: string) {
  return transformSource(header + body, file, { keys, i18nDirectory: path.join(root, 'src/i18n') });
}

describe('game localization AST integration', () => {
  it('audits the same common and supplemental messages that the runtime uses', () => {
    expect(readCommonCatalogs(root)).toEqual(catalogs);
  });
  it('opts in imported presets, literal expressions and both conditional branches', () => {
    const result = transform("const x = <><T3D testID='ui'>Empire</T3D><Copy>{open ? 'Open' : 'Closed'}</Copy><T3D>{'Settings'}</T3D></>;");
    expect(result.counts.optedIn).toBe(3);
    expect(result.output).toContain("<T3D localize testID='ui'>Empire</T3D>");
    expect(result.output).toContain("<Copy localize>{open ? 'Open' : 'Closed'}</Copy>");
    expect(transformSource(result.output, file, { keys }).output).toBe(result.output);
  });

  it('replaces only static raw Text callsites and preserves imports, props and player fields', () => {
    const result = transform("const x = <><NativeText testID='copy' style={styles.copy}>Empire</NativeText><NativeText>{player.name}</NativeText><Copy>{message.body}</Copy><T3D>{player.email}</T3D><T3D>{player.id}</T3D><T3D>{player.displayName}</T3D></>;");
    expect(result.counts.rawText).toBe(1);
    expect(result.output).toContain("<GameLocalizedText localize testID='copy' style={styles.copy}>Empire</GameLocalizedText>");
    expect(result.output).toContain("import { Text as NativeText } from 'react-native'");
    for (const original of ['<NativeText>{player.name}</NativeText>', '<Copy>{message.body}</Copy>', '<T3D>{player.email}</T3D>', '<T3D>{player.id}</T3D>', '<T3D>{player.displayName}</T3D>']) expect(result.output).toContain(original);
    expect(result.unsupported.map((item: any) => item.category)).toContain('unproven-catalog-field');
  });

  it('does not infer trust from a variable named def or item', () => {
    const result = transform('const x = <><Copy>{def.description}</Copy><Copy>{item.label}</Copy></>;');
    expect(result.counts.optedIn).toBe(0);
    expect(result.unsupported.map((item: any) => item.category)).toEqual(['unproven-catalog-field', 'unproven-catalog-field']);
  });
  it('scopes reviewed presentation props to their audited files', () => {
    const source = header + 'const Fixture = () => <><Copy>{title}</Copy><Copy>{player.name}</Copy></>;';
    const reviewed = transformSource(source, path.join(root, 'src/components/ActionCue.tsx'), { keys });
    const unrelated = transformSource(source, file, { keys });
    expect(reviewed.output).toContain('<Copy localize>{title}</Copy>');
    expect(reviewed.output).toContain('<Copy>{player.name}</Copy>');
    expect(unrelated.output).toBe(source);
  });

  it('includes every text preset while leaving numeric Money displays literal', () => {
    const names = ['Display', 'Title', 'Heading', 'Hero', 'BodyBold', 'Money'];
    const source = `import { ${names.join(', ')} } from './ui3d'; const x = <>${names.map(name => `<${name}>Empire</${name}>`).join('')}<Money>42</Money><Money>{42}</Money></>;`;
    const result = transformSource(source, file, { keys });
    expect(result.counts.optedIn).toBe(names.length);
    for (const name of names) expect(result.output).toContain(`<${name} localize>Empire</${name}>`);
    expect(result.output).toContain('<Money>42</Money><Money>{42}</Money>');
  });

  it('does not reuse a helper import alias that is shadowed in another scope', () => {
    const result = transform("import { LocalizedText as GameLocalizedText } from '../i18n/LocalizedText'; function Fixture({GameLocalizedText}: any) { return <NativeText>Empire</NativeText>; }");
    expect(result.output).toContain('LocalizedText as GameLocalizedText2');
    expect(result.output).toContain('<GameLocalizedText2 localize>Empire</GameLocalizedText2>');
  });

  it('keeps nested elements, spreads, explicit opt-outs and mixed player strings intact', () => {
    const source = "const x = <><T3D>Empire<NativeText>{player.name}</NativeText></T3D><Copy {...props}>Empire</Copy><Copy localize={false}>Empire</Copy><Copy>Empire {player.name}</Copy><T3D>{open ? 'Open' : player.name}</T3D></>;";
    const result = transform(source);
    expect(result.counts.optedIn).toBe(0);
    expect(result.output).toBe(header + source);
    expect(result.unsupported.map((item: any) => item.category)).toEqual(expect.arrayContaining(['nested-elements-preserved', 'spread-props-may-override-children', 'mixed-jsx-fragments']));
  });

  it('constructs known numeric messages and reports missing supplemental template keys', () => {
    const result = transform('const x = <><Copy>Total {42} coins</Copy><NativeText>Owned {7} ships</NativeText></>;');
    expect(result.counts.numericFragments).toBe(1);
    expect(result.output).toContain('<GameLocalizedMessage message={"Total {{v1}} coins"} values={{v1: (42)}} />');
    expect(result.unsupported).toEqual([expect.objectContaining({ category: 'numeric-fragment-missing-template-key', constructedKey: 'Owned {{v1}} ships' })]);
  });

  it('wraps template branches without converting component or unknown interpolation values', () => {
    const result = transform('const x = <><Copy>{open ? `Level ${7}` : "Closed"}</Copy><Copy>{`Level ${component}`}</Copy></>;');
    expect(result.counts.templates).toBe(1);
    expect(result.output).toContain('open ? <GameLocalizedMessage message={"Level {{v1}}"} values={{v1: (7)}} /> : "Closed"');
    expect(result.output).toContain('<Copy>{`Level ${component}`}</Copy>');
    expect(result.unsupported[0].category).toBe('non-scalar-template-interpolation');
  });

  it('avoids alias collisions and retains JSX whitespace and entities', () => {
    const result = transform("const GameLocalizedText = 1; const x = <NativeText>\n  Empire\n</NativeText>;");
    expect(result.output).toContain('LocalizedText as GameLocalizedText2');
    expect(result.output).toContain('>\n  Empire\n</GameLocalizedText2>');
    const entity = transformSource(header + 'const x = <NativeText>Open &amp; Closed</NativeText>;', file, { keys: new Set(['open & closed']) });
    expect(entity.counts.rawText).toBe(1);
  });

  it('uses catalog provenance and actual lexical bindings when a TypeChecker is available', () => {
    const fixture = path.join(root, 'src/components/__localization_virtual__.tsx');
    const source = header + `
      const definitions = [{ title: 'Empire', description: 'Settings' }];
      const player = { name: 'Empire', email: 'Settings', id: 'Empire' };
      const messages: Array<{ body: string }> = [{ body: 'Empire' }];
      const ui = definitions.map(def => <Copy>{def.title}</Copy>);
      const raw = definitions.map(item => <NativeText>{item.description}</NativeText>);
      const chat = messages.map(message => <Copy>{message.body}</Copy>);
      const name = <T3D>{player.name}</T3D>;
      function Custom({ Copy }: { Copy: any }) { return <Copy>Empire</Copy>; }
    `;
    const host = ts.createCompilerHost({ jsx: ts.JsxEmit.ReactJSX });
    const originalRead = host.readFile, originalExists = host.fileExists;
    host.readFile = name => path.resolve(name) === fixture ? source : originalRead(name);
    host.fileExists = name => path.resolve(name) === fixture || originalExists(name);
    const program = ts.createProgram([fixture], { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020, skipLibCheck: true }, host);
    const result = transformSource(source, fixture, { keys, sourceFile: program.getSourceFile(fixture), checker: program.getTypeChecker(), i18nDirectory: path.join(root, 'src/i18n') });
    expect(result.counts.trustedFields).toBe(2);
    expect(result.output).toContain('<Copy localize>{def.title}</Copy>');
    expect(result.output).toContain('<GameLocalizedText localize>{item.description}</GameLocalizedText>');
    expect(result.output).toContain('<Copy>{message.body}</Copy>');
    expect(result.output).toContain('<T3D>{player.name}</T3D>');
    expect(result.output).toContain('return <Copy>Empire</Copy>');
  });

  it('never writes files during source transformation', () => {
    const write = jest.spyOn(fs, 'writeFileSync');
    transform('const x = <T3D>Empire</T3D>;');
    expect(write).not.toHaveBeenCalled();
    write.mockRestore();
  });
  it('translates complete typed sentences while leaving player slots opaque', () => {
    const fixture = path.join(root, 'src/components/__sentence_slots__.tsx');
    const data = path.join(root, 'src/data/__sentence_slots__.ts');
    const source = header + `import type { PropertyDef } from '../data/__sentence_slots__';
      function Fixture({ card, player }: { card: PropertyDef; player: { name: string } }) {
        return <><Copy>Welcome {player.name}</Copy><Copy>Owned {card.name}</Copy><T3D>{player.name}</T3D></>;
      }`;
    const host = ts.createCompilerHost({ jsx: ts.JsxEmit.ReactJSX });
    const read = host.readFile, exists = host.fileExists;
    host.readFile = name => path.resolve(name) === fixture ? source : path.resolve(name) === data ? 'export interface PropertyDef { name: string }' : read(name);
    host.fileExists = name => [fixture, data].includes(path.resolve(name)) || exists(name);
    const program = ts.createProgram([fixture, data], { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020, skipLibCheck: true }, host);
    const result = transformSource(source, fixture, { keys: new Set([...keys, 'owned {{v1}}']), sourceFile: program.getSourceFile(fixture), checker: program.getTypeChecker() });
    expect(result.output).toContain('message={"Welcome {{v1}}"} values={{v1: (player.name)}}');
    expect(result.output).toContain('message={"Owned {{v1}}"} values={{v1: (card.name)}} translateValues={["v1"]}');
    expect(result.output).toContain('<T3D>{player.name}</T3D>');
  });
  it('recognizes reviewed catalog definitions passed through props without translating player types', () => {
    const fixture = path.join(root, 'src/components/__catalog_props__.tsx');
    const data = path.join(root, 'src/data/__catalog_props__.ts');
    const source = header + `import type { PropertyDef } from '../data/__catalog_props__';
      interface Player { name: string; description: string }
      function Fixture({ card, player }: { card: PropertyDef; player: Player }) {
        return <><T3D>{card.name}</T3D><Copy>{card.description}</Copy><T3D>{player.name}</T3D><Copy>{player.description}</Copy></>;
      }`;
    const definitions = 'export interface PropertyDef { name: string; description: string }';
    const host = ts.createCompilerHost({ jsx: ts.JsxEmit.ReactJSX });
    const read = host.readFile, exists = host.fileExists;
    host.readFile = name => path.resolve(name) === fixture ? source : path.resolve(name) === data ? definitions : read(name);
    host.fileExists = name => [fixture, data].includes(path.resolve(name)) || exists(name);
    const program = ts.createProgram([fixture, data], { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020, skipLibCheck: true }, host);
    const result = transformSource(source, fixture, { keys, sourceFile: program.getSourceFile(fixture), checker: program.getTypeChecker() });
    expect(result.counts.trustedFields).toBe(2);
    expect(result.output).toContain('<T3D localize>{card.name}</T3D>');
    expect(result.output).toContain('<Copy localize>{card.description}</Copy>');
    expect(result.output).toContain('<T3D>{player.name}</T3D>');
    expect(result.output).toContain('<Copy>{player.description}</Copy>');
  });
});

describe('native presentation integration', () => {
  let renderer: ReactTestRenderer | undefined;
  beforeEach(async () => { await setLanguage('en'); jest.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(async () => { if (renderer) await act(async () => renderer!.unmount()); renderer = undefined; jest.restoreAllMocks(); });

  it('reacts to language switches while matching player names and chat stay literal', async () => {
    const source = "import React from 'react';\nimport { Text } from 'react-native';\nexport function Fixture({ player, message }: any) { return <><Text testID='ui'>Empire</Text><Text testID='name'>{player.name}</Text><Text testID='chat'>{message.body}</Text><Text testID='email'>{player.email}</Text></>; }";
    const result = transformSource(source, file, { keys, i18nDirectory: path.join(root, 'src/i18n') });
    const compiled = ts.transpileModule(result.output, { compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
    const exports: any = {};
    const load = (name: string) => name.endsWith('i18n/LocalizedText') ? { LocalizedText, LocalizedMessage } : require(name);
    new Function('require', 'exports', compiled)(load, exports);
    const player = { name: 'Empire', email: 'Settings@example.com' }, message = { body: 'Settings' };
    await act(async () => { renderer = TestRenderer.create(React.createElement(exports.Fixture, { player, message })); });
    await act(async () => { await setLanguage('es'); });
    const contents = () => Object.fromEntries(renderer!.root.findAll(node => node.type === Text).map(node => [node.props.testID, node.props.children]));
    expect(contents()).toEqual({ ui: catalogs.es.Empire, name: 'Empire', chat: 'Settings', email: 'Settings@example.com' });
    await act(async () => { await setLanguage('ur'); });
    const native = renderer!.root.findAll(node => node.type === Text && node.props.testID === 'ui')[0];
    expect(StyleSheet.flatten(native.props.style)).toMatchObject({ ...localizedFont('ur'), textAlign: 'right' });
    expect(player.name).toBe('Empire'); expect(message.body).toBe('Settings');
  });

  it('preserves default literal behavior, native props, nested elements and explicit alignment', async () => {
    const child = React.createElement(Text, { testID: 'nested' }, 'Empire');
    await act(async () => {
      await setLanguage('ur');
      renderer = TestRenderer.create(React.createElement(React.Fragment, {},
        React.createElement(LocalizedText, { testID: 'literal', children: 'Empire' }),
        React.createElement(LocalizedText, { localize: true, testID: 'outer', numberOfLines: 2, selectable: true, style: { textAlign: 'center' }, children: child })));
    });
    const literal = renderer!.root.findAll(node => node.type === Text && node.props.testID === 'literal')[0];
    const outer = renderer!.root.findAll(node => node.type === Text && node.props.testID === 'outer')[0];
    expect(literal.props.children).toBe('Empire');
    expect(outer.props.children).toBe(child);
    expect(outer.props).toMatchObject({ numberOfLines: 2, selectable: true });
    expect(StyleSheet.flatten(outer.props.style).textAlign).toBe('center');
  });

  it('keeps template values opaque even when they match English keys or interpolation syntax', async () => {
    await act(async () => {
      renderer = TestRenderer.create(React.createElement(Text, {}, React.createElement(LocalizedMessage, { message: 'Level {{level}}', values: { level: 'Empire {{v1}}' } })));
      await setLanguage('fr');
    });
    expect(JSON.stringify(renderer!.toJSON())).toContain('Niveau Empire {{v1}}');
  });
  it('translates only explicitly approved catalog slots without mutating the values object', async () => {
    const values = { level: 'Empire' };
    await act(async () => {
      await setLanguage('fr');
      renderer = TestRenderer.create(React.createElement(Text, {}, React.createElement(LocalizedMessage, {
        message: 'Level {{level}}', values, translateValues: ['level'],
      })));
    });
    expect(JSON.stringify(renderer!.toJSON())).toContain('Niveau Empire');
    expect(values).toEqual({ level: 'Empire' });
    await act(async () => { await setLanguage('es'); });
    expect(JSON.stringify(renderer!.toJSON())).toContain('Nivel Imperio');
    expect(values.level).toBe('Empire');
  });
  it('keeps optional JSX values empty rather than displaying null or booleans', async () => {
    await act(async () => {
      await setLanguage('es');
      renderer = TestRenderer.create(React.createElement(Text, {}, React.createElement(LocalizedMessage, {
        message: '{{a}}|{{b}}|{{c}}|{{d}}', values: { a: null, b: undefined, c: false, d: 0 },
      })));
    });
    expect(JSON.stringify(renderer!.toJSON())).toContain('|||0');
  });
});
