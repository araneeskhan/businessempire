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

const supportEmail = constOf('SUPPORT_EMAIL');
if (supportEmail) {
  warn('SUPPORT_EMAIL must be a monitored mailbox',
       supportEmail,
       'Google Play requires a working contact address, and your own Privacy Policy directs data requests here. Verify it receives mail.');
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

const dsnFromEnv = process.env.EXPO_PUBLIC_SENTRY_DSN ?? '';
const dsnFromFile = envFileValue('EXPO_PUBLIC_SENTRY_DSN');
const dsn = dsnFromEnv || dsnFromFile;

if (!dsn.startsWith('https://')) {
  fail('EXPO_PUBLIC_SENTRY_DSN is not set',
       'crash reporting will be OFF in this build',
       'Set it as an EAS secret, or remove the crash-reporting claim from the Privacy Policy and the Data Safety form. The two must agree.');
} else if (!dsnFromEnv) {
  warn('EXPO_PUBLIC_SENTRY_DSN comes from .env, which EAS never sees',
       '.env is gitignored, and EAS builds from the git archive',
       'Confirm the same value exists on EAS: `npx eas-cli env:list --environment production`. Without it a cloud build ships with crash reporting off.');
}

// ── Store listing prerequisites that live outside the repo ───────────────────
// These cannot be verified from source, so they are surfaced rather than checked.
const MANUAL = [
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
