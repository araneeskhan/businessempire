// Disposable in-memory PostgreSQL. Never reads credentials or connects to Supabase.
// Install the test-only runtime: npm install --prefix node_modules/.cache/sql-validation --no-save --ignore-scripts @electric-sql/pglite
import { PGlite } from '../node_modules/.cache/sql-validation/node_modules/@electric-sql/pglite/dist/index.js';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

const db = new PGlite();
const a = '00000000-0000-4000-8000-000000000001', b = '00000000-0000-4000-8000-000000000002';
const army = { infantry: 10, armor: 0, artillery: 0, spy: 0 };
const empty = { infantry: 0, armor: 0, artillery: 0, spy: 0 };
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const act = async (action, payload, id = randomUUID(), extension = false) => {
  const stamp = await one('select now() as time');
  return (await one(`select public.${extension ? 'world_operations_command' : 'world_command'}($1,$2::jsonb,$3::uuid) as result`,
    [action, JSON.stringify({ ...payload, requested_at: stamp.time }), id])).result;
};
const expectFailure = async (work, message) => { await assert.rejects(work, message); };
let passed = 0;
const pass = name => { passed++; console.log(`PASS ${name}`); };
try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create table public.profiles(id uuid primary key,username text);
    create table public.game_saves(user_id uuid primary key,save_data jsonb,net_worth numeric,total_earned numeric,prestige_count integer,updated_at timestamptz);
    create table public.social_handles(user_id uuid primary key,code text unique default ('BE-'||substr(gen_random_uuid()::text,1,8)));
    create table public.social_blocks(blocker_id uuid,blocked_id uuid);
    create table public.social_friends(member_a uuid,member_b uuid,status text);`);
  const migrations = ['world.sql', 'world_operations.sql'];
  for (const name of migrations) await db.exec(await readFile(new URL(`../supabase/${name}`, import.meta.url), 'utf8'));
  for (const name of migrations) await db.exec(await readFile(new URL(`../supabase/${name}`, import.meta.url), 'utf8'));
  pass('both full migrations compile and reapply');
  await db.query('insert into public.profiles values($1, $2),($3,$4)', [a, 'Alice', b, 'Bob']);
  await db.query('insert into public.social_handles values($1,$2),($3,$4)', [a, 'BE-ALICE', b, 'BE-BOB']);
  await db.exec(`insert into world_private.worlds default values;
    insert into world_private.accounts(user_id,world_id,x,y,raids,shield_until,logistics_level,barracks_level)
      values('${a}',1,0,0,true,now()-interval '1 hour',2,3),('${b}',1,8,0,true,now()-interval '1 hour',2,3);`);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [a]);
  let snapshot = (await one('select public.world_snapshot() as s')).s;
  assert.equal(snapshot.military_version, 3); assert.deepEqual(snapshot.account.defense_reserve, empty);
  pass('snapshot exposes tactical version and private reserves');
  await act('reserve', { army: { ...empty, infantry: 25 } });
  await expectFailure(() => act('raid', { army, target_code: 'BE-BOB' }), /reserve/);
  assert.equal((await one('select troops from world_private.accounts where user_id=$1', [a])).troops.infantry, 30);
  pass('server blocks reserve breaches without spending troops');
  await act('reserve', { army: empty });
  const requested_at = (await one('select now() as time')).time;
  const token = randomUUID(), payload = JSON.stringify({ army, target_code: 'BE-BOB', requested_at, attack_multiplier: 9999 });
  const dispatch = async () => (await one('select public.world_command($1,$2::jsonb,$3::uuid) as r', ['raid', payload, token])).r;
  const first = await dispatch(); assert.deepEqual(await dispatch(), first);
  await expectFailure(() => db.query('select public.world_command($1,$2::jsonb,$3::uuid)', ['spy', payload, token]), /Retry token/);
  let job = await one('select * from world_private.jobs where id=$1', [first.job_id]);
  assert.equal(job.combat_version, 3); assert.equal(job.paid_supplies, 6);
  assert.equal(Number(job.attack_multiplier), 1);
  pass('terrain supply cost and idempotent dispatch');
  const spent = await one('select credits,supplies from world_private.accounts where user_id=$1', [a]);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [b]);
  await expectFailure(() => act('recall', { job_id: first.job_id }), /Only an outbound/);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [a]);
  await act('recall', { job_id: first.job_id });
  assert.equal((await one('select status from world_private.jobs where id=$1', [first.job_id])).status, 'returning');
  assert.deepEqual(await one('select credits,supplies from world_private.accounts where user_id=$1', [a]), spent);
  await expectFailure(() => act('recall', { job_id: first.job_id }), /Only an outbound/);
  await db.query("update world_private.jobs set due_at=now()-interval '1 second' where id=$1", [first.job_id]);
  await one('select world_private.process_due(100)'); await one('select world_private.process_due(100)');
  assert.equal((await one('select troops from world_private.accounts where user_id=$1', [a])).troops.infantry, 30);
  pass('recall retains costs, returns once, and rejects a second recall');
  await db.query("update world_private.jobs set started_at=now()-interval '20 minutes' where id=$1", [first.job_id]);
  const battle = await act('raid', { army, target_code: 'BE-BOB', stance: 'cautious' });
  await db.query("update world_private.jobs set due_at=now()-interval '1 second' where id=$1", [battle.job_id]);
  await one('select world_private.process_due(100)');
  const attackReport = (await one('select data from world_private.reports where owner_id=$1 and job_id=$2', [a, battle.job_id])).data;
  const defenseReport = (await one('select data from world_private.reports where owner_id=$1 and job_id=$2', [b, battle.job_id])).data;
  assert.equal(attackReport.terrain, 'urban'); assert.equal(attackReport.perspective, 'attacker'); assert.equal(defenseReport.perspective, 'defender');
  assert.equal(attackReport.attack_base, 40); assert.ok(Math.abs(attackReport.terrain_attack - 1.15) < 1e-9);
  const expectedAttack = Math.round((attackReport.attack_base * attackReport.terrain_attack + attackReport.attack_counter) * attackReport.attack_multiplier);
  assert.equal(attackReport.attack_power, expectedAttack);
  assert.ok(attackReport.killed.infantry + attackReport.wounded.infantry <= 10);
  pass('server terrain, counter factors and perspective match recorded battle outcome');
  // A pre-upgrade march keeps its original no-terrain resolution.
  await db.query('update world_private.jobs set combat_version=2 where id=$1', [battle.job_id]);
  const legacy = (await one('select world_private.resolve_combat(j,a,d) as r from world_private.jobs j join world_private.accounts a on a.user_id=j.owner_id join world_private.accounts d on d.user_id=j.target_id where j.id=$1', [battle.job_id])).r;
  assert.equal(legacy.terrain, null); assert.equal(legacy.terrain_attack, 1);
  pass('legacy march retains previous combat rules');
  await act('create', { name: 'Test Alliance' }, randomUUID(), true);
  const alliance = await one('select alliance_id from world_private.alliance_members where user_id=$1', [a]);
  await db.query("insert into world_private.alliance_members values($1,$2,'member',now())", [b, alliance.alliance_id]);
  await expectFailure(() => act('spy', { army: { ...empty, spy: 1 }, target_code: 'BE-BOB' }), /already active|Alliance members/);
  await db.exec("update world_private.jobs set due_at=now()-interval '1 second' where status='returning'; select world_private.process_due(100);");
  await db.exec("update world_private.jobs set started_at=now()-interval '20 minutes';");
  await expectFailure(() => act('spy', { army: { ...empty, spy: 1 }, target_code: 'BE-BOB' }), /Alliance members/);
  pass('same-alliance scouting is forbidden on the server');
  const supplies = (await db.query('select supplies from world_private.accounts order by user_id')).rows.map(r => r.supplies);
  await act('supply', { code: 'BE-BOB', count: 25 }, randomUUID(), true);
  const after = (await db.query('select supplies from world_private.accounts order by user_id')).rows.map(r => r.supplies);
  assert.deepEqual(after, [supplies[0] - 25, supplies[1] + 25]);
  await expectFailure(() => act('supply', { code: 'BE-BOB', count: 25 }, randomUUID(), true), /cooldown/);
  assert.equal((await one("select count(*)::integer as n from world_private.journal where kind like 'alliance_supply_%'")).n, 2);
  pass('alliance supply conservation, paired journals and cooldown');
  await db.exec("update world_private.journal set created_at=now()-interval '11 minutes' where kind='alliance_supply_sent';");
  await db.query('update world_private.accounts set supplies=500 where user_id=$1', [b]);
  const beforeOverflow = await one('select supplies from world_private.accounts where user_id=$1', [a]);
  await expectFailure(() => act('supply', { code: 'BE-BOB', count: 25 }, randomUUID(), true), /storage/);
  assert.deepEqual(await one('select supplies from world_private.accounts where user_id=$1', [a]), beforeOverflow);
  pass('recipient storage overflow cannot debit the sender');
  await act('reserve', { army: { ...empty, infantry: 2000 } });
  const operation = (await one('select public.world_operations_snapshot() as s')).s.objectives.find(o => o.kind === 'depot');
  // Use a future deadline so the test is independent of the current quarter-hour.
  await db.query("update world_private.objectives set ends_at=now()+interval '5 minutes' where id=$1", [operation.id]);
  await expectFailure(() => act('objective', { id: operation.id, army }, randomUUID(), true), /reserve/);
  pass('joint objectives enforce the same reserve order');
  await db.query('delete from world_private.alliance_members where user_id=$1', [b]);
  await db.exec("update world_private.accounts set troops=jsonb_set(troops,'{spy}','0');");
  let recon;
  for (let i = 0; i < 20 && !recon; i++) {
    const j = await one(`insert into world_private.jobs(owner_id,target_id,kind,due_at,army,from_x,from_y,to_x,to_y,travel_seconds,combat_version)
      values($1,$2,'spy',now()-interval '1 second','{"infantry":0,"armor":0,"artillery":0,"spy":100}',0,0,8,0,30,3) returning id`, [a,b]);
    await one('select world_private.process_due(100)');
    const r = (await one('select data from world_private.reports where owner_id=$1 and job_id=$2', [a,j.id])).data;
    if (r.outcome === 'success') recon = r;
  }
  assert.ok(recon); assert.ok(recon.enemy_army_min); assert.ok(recon.enemy_army_max); assert.equal(recon.enemy_army, undefined);
  assert.ok(recon.captured_at); assert.equal(recon.enemy_credits, undefined);
  pass('reconnaissance exposes bounded observations, not exact private balances or troops');
  await db.exec('set role authenticated;');
  await expectFailure(() => db.query('select * from world_private.accounts'), /permission denied/);
  assert.equal((await one('select public.world_snapshot() as s')).s.account.player_code, 'BE-ALICE');
  await db.exec('reset role;');
  pass('private tables remain inaccessible while authenticated own snapshots work');
  const beforeReapply = (await db.query('select user_id,credits,supplies,troops,wounded,defense_reserve from world_private.accounts order by user_id')).rows;
  for (const name of migrations) await db.exec(await readFile(new URL(`../supabase/${name}`, import.meta.url), 'utf8'));
  assert.deepEqual((await db.query('select user_id,credits,supplies,troops,wounded,defense_reserve from world_private.accounts order by user_id')).rows, beforeReapply);
  pass('reapplying migrations preserves populated account balances, armies and reserves');
  // Golden battle from the Army design: plains give armor a real 1.15 terrain factor.
  await db.exec(`update world_private.accounts set x=10,y=10,weapons_level=0,armor_level=0 where user_id='${a}';
    update world_private.accounts set x=13,y=14,fort_level=2,armor_level=0,defense_posture='balanced',
      troops='{"infantry":60,"armor":10,"artillery":10,"spy":0}' where user_id='${b}';`);
  const golden = await one(`insert into world_private.jobs(owner_id,target_id,kind,due_at,army,from_x,from_y,to_x,to_y,combat_version,stance,attack_multiplier)
    values($1,$2,'raid',now()+interval '1 minute','{"infantry":80,"armor":20,"artillery":0,"spy":0}',10,10,13,14,3,'balanced',1) returning id`,[a,b]);
  const result = (await one(`select world_private.resolve_combat(j,a,d) as result from world_private.jobs j
    join world_private.accounts a on a.user_id=j.owner_id join world_private.accounts d on d.user_id=j.target_id where j.id=$1`,[golden.id])).result;
  assert.equal(result.victory,true); assert.equal(result.attack_power,645); assert.equal(result.defense_power,588);
  assert.deepEqual(result.casualties_a,{ infantry:16,armor:4,artillery:0,spy:0 });
  assert.deepEqual(result.casualties_d,{ infantry:35,armor:6,artillery:6,spy:0 });
  pass('design worked example matches the actual version-3 terrain-aware battle resolver');
  console.log(`${passed} SQL integration checks passed`);
} catch (error) {
  console.error(error.message, error.detail ?? '', error.where ?? '');
  process.exitCode = 1;
} finally {
  await db.close();
}
