// Disposable PostgreSQL only. No environment files, credentials or remote database.
import { PGlite } from '../node_modules/.cache/sql-validation/node_modules/@electric-sql/pglite/dist/index.js';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

const db = new PGlite();
const alice = '00000000-0000-4000-8000-000000000001', bob = '00000000-0000-4000-8000-000000000002';
const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
let passed = 0;
const pass = name => { passed++; console.log('PASS ' + name); };
const approve = (owner, manifest, id = randomUUID(), revision = 4) => one(
  'select public.business_approve_migration($1,$2,$3,$4::jsonb,$5) as result', [owner,id,revision,JSON.stringify(manifest),'Reviewed independently for staging']);
try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create table public.profiles(id uuid primary key);
    create table public.game_saves(user_id uuid primary key, save_revision bigint, save_data jsonb);
    insert into public.profiles values('${alice}'),('${bob}');
    insert into public.game_saves values('${alice}',4,'{"money":"999999999999999999","ownedProperties":{"office":{"count":9999}}}'),('${bob}',4,'{}');`);
  const migration = await readFile(new URL('../supabase/business_authority.sql', import.meta.url), 'utf8');
  await db.exec(migration); await db.exec(migration);
  pass('foundation compiles and can be reapplied');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [alice]);
  let snapshot = (await one('select public.business_authority_snapshot() as s')).s;
  assert.equal(snapshot.cutover_ready,false); assert.equal(snapshot.status,'pending_review');
  assert.equal(snapshot.cash,'0'); assert.deepEqual(snapshot.holdings,[]);
  assert.equal((await one('select count(*)::int as n from business_private.accounts')).n,0);
  pass('snapshot is read-only and never imports forged legacy money or ownership');
  await db.exec(`insert into business_private.catalog(kind,asset_id,catalog_version,max_quantity,max_level,enabled)
    values('property','apartment',1,10000,100,true),('fleet','taxi',1,10000,3,true);`);
  const manifest = { cash: '12500.50', assets: [
    { kind: 'property', asset_id: 'apartment', quantity: 2, level: 1 },
    { kind: 'fleet', asset_id: 'taxi', quantity: 1, level: 0 },
  ] };
  await db.exec('set role authenticated;');
  await assert.rejects(() => approve(alice,manifest), /permission denied/);
  await assert.rejects(() => db.query('select * from business_private.holdings'), /permission denied/);
  await assert.rejects(() => db.query('update business_private.accounts set cash=999999'), /permission denied/);
  assert.equal((await one('select public.business_authority_snapshot() as s')).s.cutover_ready,false);
  await db.exec('reset role;');
  pass('player role cannot approve migration, read private tables or forge balances');
  await assert.rejects(() => approve(alice,manifest,randomUUID(),3), /Source save changed/);
  await assert.rejects(() => approve(alice,{ ...manifest, vault: 50000 }), /manifest/);
  await assert.rejects(() => approve(alice,{ ...manifest, assets: [{ ...manifest.assets[0], quantity: -1 }] }), /holding/);
  await assert.rejects(() => approve(alice,{ ...manifest, assets: [{ ...manifest.assets[0], quantity: 10001 }] }), /limits/);
  await assert.rejects(() => approve(alice,{ ...manifest, assets: [{ ...manifest.assets[0], supply_per_unit_minute: 999 }] }), /holding/);
  await assert.rejects(() => approve(alice,{ ...manifest, assets: [manifest.assets[0],manifest.assets[0]] }), /duplicate key/);
  assert.equal((await one('select count(*)::int as n from business_private.holdings')).n,0);
  pass('stale revisions, vault imports, duplicates and forged asset parameters fail atomically');
  const receipt = randomUUID();
  await db.exec('set role service_role;');
  const approved = await approve(alice,manifest,receipt);
  assert.deepEqual(await approve(alice,manifest,receipt),approved);
  await assert.rejects(() => approve(alice,{ ...manifest,cash:'99999' },receipt), /receipt/);
  await assert.rejects(() => approve(alice,manifest), /already migrated/);
  await db.exec('reset role;');
  snapshot = (await one('select public.business_authority_snapshot() as s')).s;
  assert.equal(snapshot.holdings.length,2); assert.equal(snapshot.cash,'12500.50'); assert.equal(snapshot.revision,1);
  assert.equal(snapshot.cutover_ready,false);
  pass('reviewed adoption is idempotent, immutable and cannot enable the unfinished economy');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[bob]);
  assert.deepEqual((await one('select public.business_authority_snapshot() as s')).s.holdings,[]);
  await db.query("select set_config('request.jwt.claim.sub','',false)");
  await assert.rejects(() => one('select public.business_authority_snapshot()'),/Sign in/);
  pass('snapshots are owner-scoped and require authentication');
  await db.exec(migration);
  assert.equal((await one('select count(*)::int as n from business_private.holdings')).n,2);
  assert.equal((await one('select save_revision from public.game_saves where user_id=$1',[alice])).save_revision,4);
  pass('reapplication preserves reviewed assets and does not modify legacy saves');
  console.log(`${passed} business-authority SQL checks passed`);
} catch (error) {
  console.error(error.message,error.detail ?? '',error.where ?? ''); process.exitCode=1;
} finally { await db.close(); }
