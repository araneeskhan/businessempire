#!/usr/bin/env node
/**
 * Release preflight — fails while anything store-blocking is still a placeholder.
 *
 * Every item here is something that ships silently if nobody looks: a crash
 * reporter that no-ops, a privacy policy pointing at a domain nobody owns, a
 * support address that bounces. None of them break a dev build, none of them
 * fail typecheck, and all of them are visible to a store reviewer or to the
 * player. So the check has to be a build gate, not a comment.
 *
 *   npm run preflight          # warnings do not fail
 *   npm run preflight -- --ci  # warnings fail too (use in release CI)
 *
 * Wired into `build:android:production`, so a release build cannot start while
 * a HARD item is outstanding.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { execSync } from 'node:child_process';
import dns from 'node:dns/promises';

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const STRICT = process.argv.includes('--ci');

const problems = [];
const warnings = [];
const fail = (what, why, fix) => problems.push({ what, why, fix });
const warn = (what, why, fix) => warnings.push({ what, why, fix });

// ── Source sweep ─────────────────────────────────────────────────────────────
function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (['.ts', '.tsx'].includes(extname(name)) && !name.endsWith('.test.ts')) out.push(p);
  }
  return out;
}

const files = walk(join(ROOT, 'src'));
const rel = (p) => p.slice(ROOT.length).replace(/\\/g, '/');

/** Markers that mean "nobody filled this in". */
const MARKERS = [
  { re: /REPLACE_WITH/,                 label: 'REPLACE_WITH placeholder' },
  { re: /https?:\/\/(www\.)?example\.com/, label: 'example.com URL' },
  { re: /oXXXXXX|XXXXXXX/,              label: 'XXXXXXX placeholder' },
  { re: /YOUR_[A-Z_]+_HERE/,            label: 'YOUR_..._HERE placeholder' },
];

for (const f of files) {
  const text = readFileSync(f, 'utf8');
  const lines = text.split('\n');
  for (const { re, label } of MARKERS) {
    lines.forEach((line, i) => {
      const code = line.trim();
      // Prose legitimately names these markers while explaining them.
      if (code.startsWith('//') || code.startsWith('*') || code.startsWith('/*')) return;
      // Code that DETECTS a placeholder has to contain it. Opt out explicitly
      // rather than by pattern-guessing, so the exemption is visible at the
      // site that needs it and cannot quietly widen.
      if (line.includes('preflight-allow')) return;
      if (re.test(line)) fail(`${label} in ${rel(f)}:${i + 1}`, code.slice(0, 100), 'Replace with a real value.');
    });
  }
}

// ── Legal document fields ────────────────────────────────────────────────────
const legal = readFileSync(join(ROOT, 'src/data/legalDocs.ts'), 'utf8');
const constOf = (name) => (legal.match(new RegExp(`export const ${name}\\s*=\\s*'([^']*)'`)) ?? [])[1];

const governingLaw = constOf('GOVERNING_LAW');
if (governingLaw && /the jurisdiction in which the developer is established/i.test(governingLaw)) {
  fail('GOVERNING_LAW is still the placeholder',
       governingLaw,
       'Set the real jurisdiction in src/data/legalDocs.ts — a Terms of Service with no governing law is not enforceable.');
}

/**
 * ⚠️ "IS IT MONITORED" IS UNKNOWABLE. "CAN IT RECEIVE MAIL AT ALL" IS NOT.
 *
 * This shipped as a bare warning telling the operator to go and check — which
 * under `--ci` is a hard fail nobody can clear, and which in practice gets
 * waved through because a human confirming their own address always says yes.
 *
 * A domain with no MX and no A record cannot accept mail from anyone, ever.
 * That half IS checkable, and it is the half that was actually wrong here:
 * `businessempire.game` was never registered, so the address printed in the
 * Privacy Policy as the route for GDPR data-subject requests bounced every
 * message sent to it. The developer is EU-established, which makes being
 * unreachable for those requests a real exposure and not a cosmetic one.
 *
 * So: unresolvable domain → HARD fail, with proof. Resolvable → the residual
 * "is a human reading it" question stays a warning, because that part genuinely
 * cannot be answered from here.
 */
async function mailDomainStatus(domain) {
  // An MX record is the direct answer. Its absence is not the end of it: RFC
  // 5321 §5.1 says a host with an A record and no MX still accepts mail at
  // itself, so checking MX alone would condemn a perfectly working address.
  try {
    const mx = await dns.resolveMx(domain);
    if (mx.length) return 'live';
  } catch (e) {
    // ENOTFOUND / NXDOMAIN on the MX query means the NAME does not resolve at
    // all; ENODATA means it resolves but publishes no MX, which the A-record
    // fallback below is exactly for. Anything else (SERVFAIL, timeout, no
    // network) is "I could not check" and must not be reported as "dead".
    if (e.code !== 'ENOTFOUND' && e.code !== 'ENODATA' && e.code !== 'NXDOMAIN') return 'unknown';
  }
  try {
    const a = await dns.resolve4(domain);
    return a.length ? 'live' : 'dead';
  } catch (e) {
    if (e.code === 'ENOTFOUND' || e.code === 'ENODATA' || e.code === 'NXDOMAIN') return 'dead';
    return 'unknown';
  }
}

const supportEmail = constOf('SUPPORT_EMAIL');
if (supportEmail) {
  const domain = supportEmail.split('@')[1] ?? '';
  const mx = domain ? await mailDomainStatus(domain) : 'invalid';

  if (mx === 'invalid') {
    fail('SUPPORT_EMAIL is not a valid address', supportEmail,
         'Set a real address in src/data/legalDocs.ts.');
  } else if (mx === 'dead') {
    fail(`SUPPORT_EMAIL domain "${domain}" cannot receive mail`,
         'the domain has no MX and no A record — every message to this address bounces',
         'Set an address on a domain you control in src/data/legalDocs.ts, then re-run `npm run build:legal`. Google Play requires a working contact address, and your Privacy Policy routes GDPR data-subject requests here.');
  } else if (mx === 'unknown') {
    warn('SUPPORT_EMAIL domain could not be resolved (offline?)', supportEmail,
         'Re-run with a network connection, or confirm by hand that the address receives mail.');
  }
  // mx === 'live' → nothing to report HERE. Whether a human reads the mailbox
  // is genuinely unanswerable from a build script, and under `--ci` warnings
  // are fatal — so phrasing it as one would make the release build unpassable
  // for a fact nobody can prove, which is the exact defect the DSN check above
  // was just rescued from. It belongs in MANUAL, with the other things this
  // script surfaces rather than checks.
}

const lastUpdated = constOf('LEGAL_LAST_UPDATED');
if (lastUpdated) {
  const parsed = Date.parse(lastUpdated);
  if (!Number.isNaN(parsed) && Date.now() - parsed > 365 * 864e5) {
    warn('LEGAL_LAST_UPDATED is over a year old', lastUpdated,
         'Re-read the policy against what the app now does, then bump the date.');
  }
}

// ── Crash reporting ──────────────────────────────────────────────────────────
// ⚠️ `process.env` alone is a FALSE NEGATIVE here. This script is a plain node
// process — nothing in it loads `.env`, and node does not do so on its own — so
// reading only `process.env` reported "not set" for a DSN that was sitting in
// `.env` all along, and a false alarm on a build gate is how a build gate stops
// being read. The bundler DOES load `.env`, so that file is a real source.
//
// It is not the CLOUD's source, though: `.env` is gitignored and EAS archives
// from git, so a value that exists only there is absent from every cloud build.
// The two cases therefore get two different outcomes rather than one verdict.
function envFileValue(key) {
  try {
    for (const raw of readFileSync(join(ROOT, '.env'), 'utf8').split('\n')) {
      const l = raw.trim();
      if (!l || l.startsWith('#') || !l.startsWith(`${key}=`)) continue;
      return l.slice(key.length + 1).trim().replace(/^["']|["']$/g, '');
    }
  } catch { /* no .env — that is a legitimate state, not an error */ }
  return '';
}

/**
 * ⚠️ ASK EAS, DO NOT ASK THE OPERATOR.
 *
 * This check used to end in a warning saying "confirm the value exists on EAS"
 * — and under `--ci`, where warnings fail, that made a release build
 * UNPASSABLE: the warning fires whenever the DSN is not in the local shell,
 * and putting it there proves nothing about the cloud. Measured: the variable
 * was correctly set on EAS for both environments and the gate failed anyway.
 *
 * That is the same "cries wolf" defect this file's own history records, one
 * level up — a gate nobody can satisfy gets bypassed, and then it is not a
 * gate. So the strict path QUERIES EAS instead of asking a human to.
 *
 * Every failure mode of that query (no eas-cli, not logged in, offline, a
 * changed output format) degrades to the old warning rather than a hard fail:
 * "I could not check" and "it is missing" are different facts and must not
 * share a verdict.
 */
function easHasVar(key, environment) {
  try {
    // ⚠️ `shell: true`, and on Windows it is not optional. Node's fix for
    // CVE-2024-27980 refuses to execFile a `.cmd`/`.bat` directly, so
    // `execFileSync('npx.cmd', …)` throws EINVAL before npx is ever reached —
    // and this function's catch turns that into 'unknown', i.e. the query
    // silently never ran while the report said it had been attempted. Measured
    // exactly that. Every argument here is a fixed literal, so routing through
    // a shell adds no injection surface.
    const out = execSync(
      `npx eas-cli env:list --environment ${environment}`,
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 120_000 },
    );
    return out.includes(key) ? 'yes' : 'no';
  } catch {
    return 'unknown';
  }
}

const dsnFromEnv = process.env.EXPO_PUBLIC_SENTRY_DSN ?? '';
const dsnFromFile = envFileValue('EXPO_PUBLIC_SENTRY_DSN');
const dsn = dsnFromEnv || dsnFromFile;

if (!dsn.startsWith('https://')) {
  fail('EXPO_PUBLIC_SENTRY_DSN is not set',
       'crash reporting will be OFF in this build',
       'Set it as an EAS secret, or remove the crash-reporting claim from the Privacy Policy and the Data Safety form. The two must agree.');
} else if (!dsnFromEnv && STRICT) {
  // Only the release path pays the ~30s network round-trip. A local
  // `npm run preflight` stays instant and says NOTHING here — reporting
  // "EAS could not be queried" when it was never queried is the same
  // cry-wolf defect the comment above records, one step further on.
  const onEas = easHasVar('EXPO_PUBLIC_SENTRY_DSN', 'production');

  if (onEas === 'no') {
    fail('EXPO_PUBLIC_SENTRY_DSN is missing from the EAS production environment',
         'the value exists only in .env, which is gitignored and never reaches a cloud build',
         'Run: npx eas-cli env:create --environment production --name EXPO_PUBLIC_SENTRY_DSN --value "<dsn>" --visibility plaintext');
  } else if (onEas === 'unknown') {
    warn('EXPO_PUBLIC_SENTRY_DSN comes from .env, and EAS could not be queried',
         'not logged in, offline, or eas-cli unavailable — this is "unchecked", not "missing"',
         'Confirm by hand: `npx eas-cli env:list --environment production`. Without it a cloud build ships with crash reporting off.');
  }
  // onEas === 'yes' → the cloud has it. Nothing to report.
}

// ── Store listing prerequisites that live outside the repo ───────────────────
// These cannot be verified from source, so they are surfaced rather than checked.
const MANUAL = [
  `A human actually reads ${constOf('SUPPORT_EMAIL')} — the domain resolves, but nothing here can prove the mailbox is monitored, and your Privacy Policy routes GDPR requests to it.`,
  'Hosted privacy-policy URL pasted into the Play Console (the in-app text does NOT satisfy the field).',
  'Web-accessible account-deletion URL (Play requires one in addition to in-app deletion).',
  'Data Safety form: email, username (PUBLICLY VISIBLE via leaderboard), game saves, crash logs.',
  'IARC questionnaire: crime themes, contraband/drug analogues, bribery, combat, simulated gambling (Daily Spin, hero shard gacha).',
];

// ── Report ───────────────────────────────────────────────────────────────────
const line = '─'.repeat(72);
console.log(`\n${line}\nRELEASE PREFLIGHT\n${line}`);

if (problems.length) {
  console.log(`\n✖ ${problems.length} blocking issue${problems.length > 1 ? 's' : ''}:\n`);
  for (const p of problems) console.log(`  ✖ ${p.what}\n      ${p.why}\n      → ${p.fix}\n`);
} else {
  console.log('\n✔ No blocking placeholders found.\n');
}

if (warnings.length) {
  console.log(`⚠ ${warnings.length} to confirm by hand:\n`);
  for (const w of warnings) console.log(`  ⚠ ${w.what}\n      ${w.why}\n      → ${w.fix}\n`);
}

console.log('☐ Cannot be checked from source — confirm in the Play Console:\n');
for (const m of MANUAL) console.log(`  ☐ ${m}`);
console.log(`\n${line}`);

const failed = problems.length > 0 || (STRICT && warnings.length > 0);
if (failed) {
  console.error('\nPreflight FAILED. Fix the items above before building for release.\n');
  process.exit(1);
}
console.log('\nPreflight passed.\n');
