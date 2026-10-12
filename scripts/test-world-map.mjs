// Local, disposable PostgreSQL audit. No credentials or production connections.
// Install the test-only runtime as documented in scripts/test-world-tactics.mjs.
import { PGlite } from '../node_modules/.cache/sql-validation/node_modules/@electric-sql/pglite/dist/index.js';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const db = new PGlite();
const root = new URL('../', import.meta.url);
const a = '00000000-0000-4000-8000-000000000001', b = '00000000-0000-4000-8000-000000000002';
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const login = id => db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
let passed = 0;
const pass = name => { passed++; console.log(`PASS ${name}`); };
try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create table public.profiles(id uuid primary key,username text);
    create table public.game_saves(user_id uuid primary key,save_data jsonb,net_worth numeric,total_earned numeric,prestige_count integer,updated_at timestamptz);
    create table public.social_handles(user_id uuid primary key,code text unique default upper(substr(replace(gen_random_uuid()::text,'-',''),1,16)));
    create table public.social_blocks(blocker_id uuid,blocked_id uuid);
    create table public.social_friends(member_a uuid,member_b uuid,status text);`);
  for (let i = 0; i < 2; i++) for (const file of ['world.sql', 'world_operations.sql']) {
    await db.exec(await readFile(new URL(`supabase/${file}`, root), 'utf8'));
  }
  pass('world and alliance SQL compile and reapply');
  await assert.rejects(() => db.query('select public.world_enter()'), /Sign in/);
  await db.query('insert into public.profiles values($1,$2),($3,$4)', [a, 'Alice', b, 'Bob']);
  await login(a);
  const alice = (await one('select public.world_enter() as s')).s.account;
  const again = (await one('select public.world_enter() as s')).s.account;
  assert.deepEqual([again.world_id, again.x, again.y], [alice.world_id, alice.x, alice.y]);
  assert.equal(alice.raids, false); assert.ok(Date.parse(alice.shield_until) > Date.now());
  assert.equal((await one('select count(*)::int as n from world_private.accounts')).n, 1);
  pass('signed-in enrollment is protected, persistent and idempotent');
  await login(b);
  assert.equal((await one('select public.world_snapshot() as s')).s.account, null);
  await assert.rejects(() => db.query('select public.world_region(1,0,0,48,48)'), /Enter this world/);
  const bob = (await one('select public.world_enter() as s')).s.account;
  assert.equal(bob.world_id, alice.world_id);
  assert.notDeepEqual([bob.x, bob.y], [alice.x, alice.y]);
  pass('signup alone does not enroll; joined players receive unique tiles');
  await db.query(`insert into public.game_saves values($1,$2::jsonb,1e40,1e41,3,now())`, [b, JSON.stringify({
    empireNamee: 'Bob Industries', avatarId: 'don', money: 'private-wallet', ownedProperties: { apartment: { count: 3, upgradeLevel: 2 } },
    password: 'private-test-placeholder', troopOrders: ['private'],
  })]);
  await db.query("update world_private.accounts set properties='[\"office\"]',last_active_at=now()-interval '30 days' where user_id=$1", [b]);
  await login(a);
  const publicBob = (await one('select public.world_search($1) as rows', [bob.player_code])).rows[0];
  assert.equal(publicBob.username, 'Bob'); assert.equal(publicBob.empire_name, 'Bob Industries');
  assert.equal(Number(publicBob.net_worth), 1e40); assert.equal(Number(publicBob.total_earned), 1e41);
  assert.equal(publicBob.prestige_count, 3); assert.deepEqual(publicBob.properties, ['office']);
  for (const field of ['user_id', 'email', 'password', 'money', 'troops', 'wounded', 'credits', 'supplies', 'save_data', 'troopOrders']) {
    assert.equal(field in publicBob, false);
  }
  pass('public identity, large wealth and offline estates are visible without private save fields');
  console.log('LIMIT public properties are cosmetic types, not full inventory or quantities');
  await db.query('insert into public.social_blocks values($1,$2)', [b,a]);
  assert.equal((await one('select public.world_search($1) as rows', [bob.player_code])).rows.length, 0);
  assert.equal((await one('select public.world_players() as p')).p.estates.length, 0);
  await db.exec('delete from public.social_blocks');
  pass('blocks in either direction hide search and browse results');
  await db.exec('set role authenticated');
  await assert.rejects(() => db.query('select * from world_private.accounts'), /permission denied/);
  await assert.rejects(() => db.query('select public.world_region(999,0,0,1,1)'), /Enter this world/);
  assert.equal((await one('select public.world_players() as p')).p.estates[0].player_code, bob.player_code);
  await db.exec('reset role');
  pass('authenticated clients cannot access private tables or foreign-world regions');

  // Fill World 1 in one transaction. This checks allocation, not production throughput.
  await db.exec(`delete from world_private.accounts; delete from public.game_saves; delete from public.social_handles; delete from public.profiles;
    insert into public.profiles select ('10000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'Player '||i from generate_series(1,4001) i;
    insert into public.social_handles select id,'TEST-'||right(id::text,12) from public.profiles;
    insert into world_private.accounts(user_id,world_id,x,y)
      select id,1,(row_number() over(order by id)-1)::int%96,(row_number() over(order by id)-1)::int/96
      from public.profiles order by id limit 4000;`);
  const overflow = '10000000-0000-4000-8000-000000004001';
  await login(overflow);
  const next = (await one('select public.world_enter() as s')).s.account;
  assert.notEqual(next.world_id, 1);
  assert.equal((await one('select count(*)::int as n from world_private.accounts where world_id=1')).n, 4000);
  assert.equal((await one('select count(*)::int as n from world_private.accounts')).n, 4001);
  pass('the 4001st enrolled estate is allocated to a new world');
  await login('10000000-0000-4000-8000-000000000001');
  const seen = new Set();
  for (let offset = 0; offset < 4000; offset += 24) {
    const page = (await one('select public.world_players($1,24) as p', [offset])).p;
    assert.ok(page.estates.length <= 24);
    for (const estate of page.estates) {
      assert.equal(estate.world_id, 1); assert.equal(seen.has(estate.player_code), false); seen.add(estate.player_code);
    }
    if (!page.has_more) break;
  }
  assert.equal(seen.size, 3999);
  pass('all 3999 other estates remain discoverable through bounded pages');
  const region = (await one('select public.world_region(1,0,0,24,24) as r')).r;
  assert.equal(region.estates.length,120); assert.equal(region.truncated,true);
  assert.equal(region.estates[0].mine,true);
  assert.ok(region.estates.every(e => e.x >= 0 && e.x <= 24 && e.y >= 0 && e.y <= 24));
  pass('dense regions stay bounded at 120 and retain the home estate');
  const expected = (await db.query(`select h.code from world_private.accounts a join public.social_handles h on h.user_id=a.user_id
    where a.world_id=1 and a.x between 0 and 24 and a.y between 0 and 24
    order by a.user_id=auth.uid() desc,power((a.x-12)::numeric,2)+power((a.y-12)::numeric,2),a.x,a.y limit 120`)).rows.map(r => r.code);
  const actual = region.estates.map(e => e.player_code);
  assert.deepEqual(actual, expected);
  pass('dense-region selection retains the nearest 120 estates in consistent order');
  await assert.rejects(() => db.query('select public.world_region(1,0,0,95,95)'), /Zoom in/);
  await db.query('delete from public.profiles where id=$1', [overflow]);
  assert.equal((await one('select count(*)::int as n from world_private.accounts where user_id=$1', [overflow])).n, 0);
  pass('oversized queries are rejected and profile deletion removes the estate');
  console.log(`\n${passed} database audit checks passed. No production data was read or changed.`);
} finally { await db.close(); }
