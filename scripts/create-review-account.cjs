/* Server/operator tool. Never import this into the app or use an EXPO_PUBLIC admin key. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createClient } = require('@supabase/supabase-js');

const projectRoot = fs.realpathSync(path.resolve(__dirname, '..'));
const modes = process.argv.slice(2);
const clean = value => String(value ?? '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim().replace(/\s+/g, ' ');
const requireValue = name => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Set ${name} locally before running this command.`);
  return value;
};

function credentialPath() {
  const file = requireValue('REVIEW_CREDENTIALS_FILE');
  if (!path.isAbsolute(file)) throw new Error('REVIEW_CREDENTIALS_FILE must be an absolute path outside the project.');
  const parent = fs.realpathSync(path.dirname(file));
  const relative = path.relative(projectRoot, parent);
  if (relative === '' || (!relative.startsWith('..' + path.sep) && !path.isAbsolute(relative))) {
    throw new Error('Keep credentials outside the project and all source-control directories.');
  }
  return path.join(parent, path.basename(file));
}

function validate(record) {
  if (typeof record.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(record.email)
    || /\.(invalid|example|test)$/i.test(record.email)) throw new Error('Use an email address you own, not a placeholder.');
  for (const [label, value, max] of [['Player name', record.username, 24], ['Empire name', record.empire_name, 28]]) {
    if (typeof value !== 'string' || value !== clean(value) || Array.from(value).length < 2 || Array.from(value).length > max) {
      throw new Error(`${label} must be normalized and contain 2 to ${max} characters.`);
    }
  }
  if (!['don', 'wolf', 'mogul', 'phantom', 'fixer', 'commander'].includes(record.avatar_id)) throw new Error('Unknown avatar.');
  if (typeof record.password !== 'string' || record.password.length < 24) throw new Error('Prepared credentials are incomplete.');
  if (typeof record.player_bio !== 'string' || Array.from(record.player_bio).length > 80) throw new Error('Invalid player biography.');
}

async function main() {
  if (modes.length !== 1 || !['--prepare', '--provision', '--verify'].includes(modes[0])) {
    throw new Error('Use --prepare, --provision, or --verify.');
  }
  const file = credentialPath();
  if (modes[0] === '--prepare') {
    const record = {
      email: requireValue('REVIEW_EMAIL'), password: `BE!${crypto.randomBytes(24).toString('base64url')}9aZ`,
      username: clean(process.env.REVIEW_PLAYER_NAME || 'PlayReviewer'),
      empire_name: clean(process.env.REVIEW_EMPIRE_NAME || 'Review Holdings'),
      avatar_id: process.env.REVIEW_AVATAR_ID || 'commander',
      player_bio: 'Business Empire review account', status: 'prepared', prepared_at: new Date().toISOString(),
    };
    validate(record);
    fs.writeFileSync(file, JSON.stringify(record, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    console.log(`Prepared credentials at ${file}. No account or database record has been created.`);
    return;
  }

  const url = requireValue('SUPABASE_URL');
  if (new URL(url).protocol !== 'https:') throw new Error('Use the HTTPS Supabase project URL.');
  const publishableKey = requireValue('SUPABASE_PUBLISHABLE_KEY');
  const record = JSON.parse(fs.readFileSync(file, 'utf8'));
  validate(record);
  const persist = () => fs.writeFileSync(file, JSON.stringify(record, null, 2) + '\n', { mode: 0o600 });
  const options = { auth: { autoRefreshToken: false, persistSession: false } };
  const player = createClient(url, publishableKey, options);
  if (modes[0] === '--verify') {
    try {
      const login = await player.auth.signInWithPassword({ email: record.email, password: record.password });
      if (login.error || !login.data.user?.email_confirmed_at) throw new Error('Password login or email confirmation failed.');
      const identity = await player.rpc('ensure_player_identity');
      if (identity.error || !identity.data?.player_code || identity.data.username !== record.username) throw new Error('Player identity verification failed.');
      const save = await player.from('game_saves').select('save_data, save_revision').eq('user_id', login.data.user.id).single();
      if (save.error || save.data.save_data.empireNamee !== record.empire_name || save.data.save_data.avatarId !== record.avatar_id) {
        throw new Error('Cloud identity verification failed.');
      }
      Object.assign(record, { user_id: login.data.user.id, player_id: identity.data.player_code, status: 'verified', verified_at: new Date().toISOString() });
      persist();
      console.log(`Verified normal password login, confirmed email, ${record.username}, player ID ${record.player_id}, and cloud identity.`);
    } finally { await player.auth.signOut({ scope: 'local' }).catch(() => {}); }
    return;
  }

  if (record.status !== 'prepared') throw new Error('This credential file is already in use. Existing users are never reset.');
  const admin = createClient(url, requireValue('SUPABASE_SERVICE_ROLE_KEY'), options);
  const { data: taken, error: nameError } = await player.rpc('is_username_taken', { uname: record.username });
  if (nameError) throw new Error('Username checks failed. Apply the database migrations before provisioning.');
  if (taken) throw new Error('Player name already taken. Prepare a new, unique name.');
  const { data, error } = await admin.auth.admin.createUser({
    email: record.email, password: record.password, email_confirm: true,
    user_metadata: {
      username: record.username, empire_name: record.empire_name,
      avatar_id: record.avatar_id, player_bio: record.player_bio,
    },
  });
  if (error || !data.user) throw new Error(error?.message || 'Account creation failed.');
  record.user_id = data.user.id;
  record.status = 'created';
  persist();

  try {
    const login = await player.auth.signInWithPassword({ email: record.email, password: record.password });
    if (login.error || login.data.user?.id !== record.user_id) throw new Error('Review-account password login failed.');
    const identity = await player.rpc('ensure_player_identity');
    if (identity.error || !identity.data?.player_code || identity.data.username !== record.username) {
      throw new Error('Account exists, but identity setup needs the player_identity.sql migration.');
    }
    const now = Date.now();
    const save = await player.rpc('commit_game_save', {
      expected_revision: 0,
      payload: {
        saveVersion: 0, saveOwnerId: record.user_id, empireNamee: record.empire_name,
        avatarId: record.avatar_id, playerBio: record.player_bio,
        money: '5000', totalEarned: '5000', xp: 0, gameStartTime: now, lastTickTime: now,
      },
      reported_worth: 5000, reported_earned: 5000, reported_prestige: 0, reported_shield: null,
    });
    if (save.error || save.data?.conflict || !save.data?.revision) throw new Error('Account exists, but initial cloud-save setup failed. Do not overwrite existing progress.');
    record.player_id = identity.data.player_code;
    record.status = 'verified';
    record.verified_at = new Date().toISOString();
    persist();
    console.log(`Created and verified ${record.username}; player ID ${record.player_id}. Credentials remain in ${file}.`);
    console.log('This is a normal starter player, not an all-content unlock or a ranked-progress bypass.');
  } finally {
    await player.auth.signOut({ scope: 'local' }).catch(() => {});
  }
}

main().catch(error => {
  console.error(error.message || 'Review-account setup failed.');
  process.exitCode = 1;
});
