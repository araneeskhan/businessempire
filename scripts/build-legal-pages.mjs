/**
 * build-legal-pages.mjs — renders the in-app legal documents to standalone HTML.
 *
 * ⚠️ WHY THIS EXISTS: Google Play's listing has a MANDATORY "Privacy policy URL"
 * field, and the reviewer opens it in a browser. An in-app screen cannot satisfy
 * it — the policy has to be readable BEFORE the app is installed. But keeping a
 * second hand-written copy on a web host is exactly how the two drift: a clause
 * gets edited in `legalDocs.ts`, the hosted page keeps saying something else,
 * and the published policy is then wrong about what the app does.
 *
 * So the hosted page is GENERATED from `src/data/legalDocs.ts`. One source of
 * truth, same rule the rest of this repo follows for catalogs. Re-run this after
 * any edit to that file:
 *
 *     npm run build:legal
 *
 * Output lands in `docs/`, which is what GitHub Pages serves when a repository
 * is configured to publish from the `/docs` folder on its default branch.
 *
 * ⚠️ NO NEW DEPENDENCY. `legalDocs.ts` is TypeScript and node cannot import it
 * directly, but the file is pure data with zero imports — so `ts.transpileModule`
 * (typescript is already a devDependency) is enough, and there is no bundler,
 * loader or `tsx` in the chain to break later.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const SRC  = resolve(ROOT, 'src/data/legalDocs.ts');
const OUT  = resolve(ROOT, 'docs');

// ── Load the TS data module without a bundler ────────────────────────────────
const source = readFileSync(SRC, 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
});

const moduleShim = { exports: {} };
new Function('exports', 'module', outputText)(moduleShim.exports, moduleShim);
const {
  PRIVACY_POLICY, TERMS_OF_SERVICE, ACCOUNT_DELETION,
  COMPANY_NAME, SUPPORT_EMAIL, LEGAL_LAST_UPDATED, GOVERNING_LAW,
} = moduleShim.exports;

if (!PRIVACY_POLICY || !TERMS_OF_SERVICE || !ACCOUNT_DELETION) {
  throw new Error('legalDocs.ts did not export PRIVACY_POLICY / TERMS_OF_SERVICE / ACCOUNT_DELETION');
}

// ── Rendering ────────────────────────────────────────────────────────────────
/** Text from the catalogue is DATA — it must never be able to inject markup. */
const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

/** Turn a bare support email into a mailto link after escaping, never before. */
const linkEmail = (html) =>
  html.replace(
    new RegExp(esc(SUPPORT_EMAIL).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'),
    `<a href="mailto:${esc(SUPPORT_EMAIL)}">${esc(SUPPORT_EMAIL)}</a>`,
  );

const CSS = `
:root{--bg:#fbfcfe;--fg:#16202f;--soft:#55637a;--rule:#e2e8f2;--acc:#8a6111;--card:#fff}
@media(prefers-color-scheme:dark){:root{--bg:#0d1420;--fg:#e2eaf6;--soft:#95a7c2;--rule:#243247;--acc:#f0a81f;--card:#141e2f}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);
  font:16px/1.68 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
  -webkit-font-smoothing:antialiased}
.wrap{max-width:760px;margin:0 auto;padding:48px 22px 88px}
header{border-bottom:2px solid var(--rule);padding-bottom:22px;margin-bottom:34px}
.brand{font-size:12px;font-weight:700;letter-spacing:.15em;text-transform:uppercase;color:var(--acc);margin:0 0 10px}
h1{font-size:clamp(27px,5vw,38px);line-height:1.12;margin:0 0 10px;letter-spacing:-.02em}
.updated{color:var(--soft);font-size:14px;margin:0}
.intro p{color:var(--soft);font-size:17px}
h2{font-size:19px;margin:38px 0 12px;letter-spacing:-.01em;scroll-margin-top:20px}
p{margin:0 0 14px}
ul{padding-left:22px;margin:0 0 16px}
li{margin-bottom:10px}
a{color:var(--acc)}
nav{background:var(--card);border:1px solid var(--rule);border-radius:10px;padding:16px 20px;margin-bottom:34px}
nav p{font-size:12px;font-weight:700;letter-spacing:.13em;text-transform:uppercase;color:var(--soft);margin:0 0 8px}
nav a{display:inline-block;margin:0 14px 6px 0;font-size:14px}
footer{margin-top:52px;padding-top:20px;border-top:1px solid var(--rule);color:var(--soft);font-size:14px}
`.trim();

function renderDoc(doc, links) {
  const toc = doc.sections
    .map((s, i) => `<a href="#s${i}">${esc(s.heading)}</a>`).join('\n      ');

  const body = doc.sections.map((s, i) => {
    const paras = s.body.map((p) => `<p>${linkEmail(esc(p))}</p>`).join('\n      ');
    const bul = s.bullets?.length
      ? `<ul>\n        ${s.bullets.map((b) => `<li>${linkEmail(esc(b))}</li>`).join('\n        ')}\n      </ul>`
      : '';
    return `    <h2 id="s${i}">${esc(s.heading)}</h2>\n      ${paras}\n      ${bul}`;
  }).join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(doc.title)} — ${esc(COMPANY_NAME)}</title>
<meta name="description" content="${esc(doc.title)} for ${esc(COMPANY_NAME)}.">
<style>${CSS}</style>
</head>
<body>
<div class="wrap">
  <header>
    <p class="brand">${esc(COMPANY_NAME)}</p>
    <h1>${esc(doc.title)}</h1>
    <p class="updated">Last updated ${esc(LEGAL_LAST_UPDATED)} · Governed by the laws of ${esc(GOVERNING_LAW)}</p>
  </header>

  <div class="intro">
    ${doc.intro.map((p) => `<p>${linkEmail(esc(p))}</p>`).join('\n    ')}
  </div>

  <nav>
    <p>Contents</p>
      ${toc}
  </nav>

${body}

  <footer>
    <p>${links.map((l) => `<a href="${l.href}">${esc(l.label)}</a>`).join(' · ')} · Contact: <a href="mailto:${esc(SUPPORT_EMAIL)}">${esc(SUPPORT_EMAIL)}</a></p>
    <p>This page is generated from the same source as the copy shown inside the app, so the two cannot disagree.</p>
  </footer>
</div>
</body>
</html>
`;
}

const INDEX = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Legal — ${esc(COMPANY_NAME)}</title>
<style>${CSS}</style>
</head>
<body>
<div class="wrap">
  <header>
    <p class="brand">${esc(COMPANY_NAME)}</p>
    <h1>Legal</h1>
    <p class="updated">Last updated ${esc(LEGAL_LAST_UPDATED)}</p>
  </header>
  <ul>
    <li><a href="privacy.html">Privacy Policy</a></li>
    <li><a href="terms.html">Terms of Service</a></li>
    <li><a href="delete-account.html">Delete Your Account</a></li>
  </ul>
  <footer><p>Contact: <a href="mailto:${esc(SUPPORT_EMAIL)}">${esc(SUPPORT_EMAIL)}</a></p></footer>
</div>
</body>
</html>
`;

mkdirSync(OUT, { recursive: true });
const PAGES = [
  { file: 'privacy.html',        label: 'Privacy Policy',     doc: PRIVACY_POLICY },
  { file: 'terms.html',          label: 'Terms of Service',   doc: TERMS_OF_SERVICE },
  { file: 'delete-account.html', label: 'Delete Your Account', doc: ACCOUNT_DELETION },
];

for (const page of PAGES) {
  const siblings = PAGES.filter((o) => o.file !== page.file)
                        .map((o) => ({ href: o.file, label: o.label }));
  writeFileSync(resolve(OUT, page.file), renderDoc(page.doc, siblings));
}
writeFileSync(resolve(OUT, 'index.html'), INDEX);
// GitHub Pages runs Jekyll by default, which SKIPS files and folders beginning
// with an underscore and can rewrite output. Nothing here needs it.
writeFileSync(resolve(OUT, '.nojekyll'), '');

for (const page of PAGES) {
  console.log(`✓ docs/${page.file.padEnd(20)} ${page.doc.sections.length} sections`);
}
console.log('✓ docs/index.html');
