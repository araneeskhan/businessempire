// Isolated in-memory PostgreSQL. This script never contacts the production database.
import { PGlite } from '../node_modules/.cache/sql-validation/node_modules/@electric-sql/pglite/dist/index.js';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
const db = new PGlite();
const user = '00000000-0000-4000-8000-000000000001';
const rival = '00000000-0000-4000-8000-000000000002';
const setup = `create role anon; create role authenticated; create role service_role; create schema auth;
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create table public.profiles(id uuid primary key,username text);
    create table public.game_saves(user_id uuid primary key,save_data jsonb,net_worth numeric,total_earned numeric,prestige_count integer,updated_at timestamptz);
    create table public.social_handles(user_id uuid primary key,code text unique default ('BE-'||substr(gen_random_uuid()::text,1,8)));
    create table public.social_blocks(blocker_id uuid,blocked_id uuid);
    create table public.social_friends(member_a uuid,member_b uuid,status text);`;
try {
  await db.exec(setup);
  for (const name of ['world.sql','world_army_expansion.sql','world_army_foundation_update.sql','world_army_foundation_update.sql','world_troop_compatibility.sql','world_march_recall_map.sql','world_march_recall_map.sql']) {
    await db.exec(await readFile(new URL(`../supabase/${name}`,import.meta.url),'utf8'));
  }
  const {rows:[compat]}=await db.query(`select world_private.army_add('{"infantry":5,"carrier":7}', '{"infantry":2,"carrier":999}',-1) as result`);
  assert.deepEqual(compat.result,{infantry:3,armor:0,artillery:0,spy:0,carrier:7});
  const sparse = await db.query(`select world_private.triage('{"infantry":10}', 100) as patients,
    world_private.triage('{}', 100) as empty,
    world_private.triage('{"armor":10,"infantry":10}', 4) as limited,
    world_private.triage('{"infantry":10}', null) as no_beds`);
  assert.deepEqual(sparse.rows[0].patients,{infantry:7,armor:0,artillery:0,spy:0});
  assert.deepEqual(sparse.rows[0].empty,{infantry:0,armor:0,artillery:0,spy:0});
  assert.deepEqual(sparse.rows[0].limited,{infantry:0,armor:4,artillery:0,spy:0});
  assert.deepEqual(sparse.rows[0].no_beds,{infantry:0,armor:0,artillery:0,spy:0});
  await db.exec(await readFile(new URL('../supabase/world_triage_safety.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../supabase/world_triage_safety.sql',import.meta.url),'utf8'));
  const upgraded=new PGlite();
  try {
    await upgraded.exec(setup);
    for (const name of ['world.sql','world_army_expansion.sql','world_expedition_choice.sql','world_army_foundation_update.sql'])
      await upgraded.exec(await readFile(new URL(`../supabase/${name}`,import.meta.url),'utf8'));
    const result=await upgraded.query("select position('{\"army_expansion_version\":7}' in prosrc)>0 as updated from pg_proc where oid='public.world_army_snapshot()'::regprocedure");
    assert.equal(result.rows[0].updated,true);
  } finally { await upgraded.close(); }
  await db.exec(`insert into public.profiles values('${user}','Alice');
    insert into public.social_handles values('${user}','BE-ALICE');
    insert into world_private.worlds default values;
    insert into world_private.accounts(user_id,world_id,x,y,troops,wounded) values('${user}',1,0,0,'{"infantry":10,"armor":0,"artillery":0,"spy":0}','{"infantry":0,"armor":0,"artillery":0,"spy":0}');
    select set_config('request.jwt.claim.sub','${user}',false);`);
  await db.query('select public.world_army_snapshot()');
  await db.query('update world_private.accounts set credits=20000 where user_id=$1',[user]);
  const cancelStamp=(await db.query('select now() as value')).rows[0].value;
  const started=(await db.query('select public.world_army_command($1,$2::jsonb,$3) as result',
    ['train',JSON.stringify({unit:'infantry',count:100,requested_at:cancelStamp}),randomUUID()])).rows[0].result;
  const beforeCancel=(await db.query('select credits,troops from world_private.accounts where user_id=$1',[user])).rows[0];
  const cancelId=randomUUID();
  const cancel=()=>db.query('select public.world_command($1,$2::jsonb,$3)', ['cancel_training',JSON.stringify({job_id:started.job_id,requested_at:cancelStamp}),cancelId]);
  await cancel(); await cancel();
  const afterCancel=(await db.query('select credits,troops from world_private.accounts where user_id=$1',[user])).rows[0];
  assert.equal(afterCancel.credits,beforeCancel.credits+750); assert.deepEqual(afterCancel.troops,beforeCancel.troops);
  await assert.rejects(()=>db.query('select public.world_command($1,$2::jsonb,$3)',
    ['cancel_training',JSON.stringify({job_id:started.job_id,requested_at:cancelStamp}),randomUUID()]),/unfinished training/);
  const finished=(await db.query('select public.world_army_command($1,$2::jsonb,$3) as result',
    ['train',JSON.stringify({unit:'infantry',count:10,requested_at:cancelStamp}),randomUUID()])).rows[0].result;
  await db.query("update world_private.jobs set due_at=now()-interval '1 second' where id=$1",[finished.job_id]);
  await assert.rejects(()=>db.query('select public.world_command($1,$2::jsonb,$3)',
    ['cancel_training',JSON.stringify({job_id:finished.job_id,requested_at:cancelStamp}),randomUUID()]),/unfinished training/);
  await db.query('select public.world_tick()');
  assert.equal((await db.query('select troops from world_private.accounts where user_id=$1',[user])).rows[0].troops.infantry,20);
  await db.query("update world_private.accounts set troops=jsonb_set(troops,'{infantry}','10') where user_id=$1",[user]);
  await db.query("update world_private.accounts set troops=troops||'{\"carrier\":7}' where user_id=$1",[user]);
  await db.query(`insert into world_private.jobs(owner_id,kind,due_at,army,unit,count,from_x,from_y,to_x,to_y)
    values($1,'train',now()-interval '1 minute','{"infantry":5,"armor":0,"artillery":0,"spy":0}','infantry',5,0,0,0,0)`,[user]);
  await db.query('select public.world_tick()');
  const kept=(await db.query('select troops from world_private.accounts where user_id=$1',[user])).rows[0].troops;
  assert.equal(kept.infantry,15); assert.equal(kept.carrier,7);
  await db.query("update world_private.accounts set troops=jsonb_set(troops,'{infantry}','10') where user_id=$1",[user]);
  await db.query("update world_private.accounts set defense_reserve=defense_reserve||'{\"carrier\":7}' where user_id=$1",[user]);
  const reserveTime=(await db.query('select now() as value')).rows[0].value;
  await db.query('select public.world_command($1,$2::jsonb,$3)', ['reserve',JSON.stringify({army:{infantry:0,armor:0,artillery:0,spy:0},requested_at:reserveTime}),randomUUID()]);
  assert.equal((await db.query('select defense_reserve from world_private.accounts where user_id=$1',[user])).rows[0].defense_reserve.carrier,7);
  const {rows:[speeds]}=await db.query(`select world_private.army_march_speed('{"infantry":1,"armor":1,"artillery":0,"spy":0}') as mixed,
    world_private.army_march_speed('{"infantry":0,"armor":0,"artillery":0,"spy":1}') as scouts`);
  assert.equal(speeds.mixed,80); assert.equal(speeds.scouts,140);
  const site=(await db.query('select id from world_private.silver_mines where world_id=1 limit 1')).rows[0].id;
  const {rows:[job]}=await db.query(`insert into world_private.mining_jobs(owner_id,mine_id,level,army,started_at,arrives_at,gathers_at,returns_at,from_x,from_y,to_x,to_y,silver,drops)
    values($1,$2,1,'{"infantry":20,"armor":0,"artillery":0,"spy":0}',now()-interval '4 minutes',now()-interval '3 minutes',now()-interval '2 minutes',now()-interval '1 minute',0,0,1,1,0,'{}') returning id,casualties,mission_outcome`,[user,site]);
  assert.equal(job.mission_outcome,'defeat'); assert.equal(job.casualties.infantry,3);
  await db.query('select public.world_tick()');
  const {rows:[{s}]}=await db.query('select public.world_army_snapshot() as s');
  assert.equal(s.account.army_expansion_version,7);
  assert.equal(s.account.troops.infantry,27);
  assert.equal(s.account.wounded.infantry,2);
  assert.equal(s.account.troops_lost,1);
  const receipt=s.mining_receipts.find(row=>row.id===job.id);
  assert.equal(receipt.outcome,'defeat'); assert.equal(receipt.troops_returned,17); assert.equal(receipt.wounded.infantry,2);
  await db.query('select public.world_tick()');
  const again=(await db.query('select public.world_army_snapshot() as s')).rows[0].s;
  assert.equal(again.account.troops.infantry,27); assert.equal(again.account.wounded.infantry,2);
  await db.query(`update world_private.accounts set wounded='{"infantry":200,"armor":0,"artillery":0,"spy":0}' where user_id=$1`,[user]);
  const {rows:[full]}=await db.query(`insert into world_private.mining_jobs(owner_id,mine_id,level,army,started_at,arrives_at,gathers_at,returns_at,from_x,from_y,to_x,to_y,silver,drops)
    values($1,$2,1,'{"infantry":20,"armor":0,"artillery":0,"spy":0}',now()-interval '4 minutes',now()-interval '3 minutes',now()-interval '2 minutes',now()-interval '1 minute',0,0,1,1,0,'{}') returning id`,[user,site]);
  await db.query('select public.world_tick()');
  const fullSnapshot=(await db.query('select public.world_army_snapshot() as s')).rows[0].s;
  assert.equal(fullSnapshot.account.wounded.infantry,200);
  assert.equal(fullSnapshot.mining_receipts.find(row=>row.id===full.id).wounded.infantry,0);
  assert.equal(fullSnapshot.account.troops_lost,4);
  await db.exec('alter table world_private.mining_jobs disable trigger expedition_combat_on_dispatch');
  const {rows:[legacy]}=await db.query(`insert into world_private.mining_jobs(owner_id,mine_id,level,army,started_at,arrives_at,gathers_at,returns_at,from_x,from_y,to_x,to_y,silver,drops)
    values($1,$2,1,'{"infantry":20,"armor":0,"artillery":0,"spy":0}',now()-interval '4 minutes',now()-interval '3 minutes',now()-interval '2 minutes',now()-interval '1 minute',0,0,1,1,0,'{}') returning id`,[user,site]);
  await db.exec('alter table world_private.mining_jobs enable trigger expedition_combat_on_dispatch');
  await db.query('select public.world_tick()');
  const legacySnapshot=(await db.query('select public.world_army_snapshot() as s')).rows[0].s;
  assert.equal(legacySnapshot.mining_receipts.find(row=>row.id===legacy.id).troops_returned,20);
  assert.equal(legacySnapshot.account.troops_lost,4);
  await db.query(`update world_private.accounts set troops='{"infantry":100,"armor":10,"artillery":0,"spy":0}',supplies=500 where user_id=$1`,[user]);
  const requested_at=(await db.query('select now() as value')).rows[0].value;
  const dispatch=(await db.query('select public.world_army_command($1,$2::jsonb,$3) as result',
    ['mine',JSON.stringify({mine_id:site,army:{infantry:20,armor:1,artillery:0,spy:0},requested_at}),randomUUID()])).rows[0].result;
  const actual=(await db.query(`select extract(epoch from arrives_at-started_at)::integer as seconds,from_x,from_y,to_x,to_y from world_private.mining_jobs where id=$1`,[dispatch.job_id])).rows[0];
  const base=Math.max(15,Math.ceil(Math.min(900,Math.max(30,Math.ceil(Math.hypot(actual.from_x-actual.to_x,actual.from_y-actual.to_y)*6)))));
  const withGeneral=Math.max(15,Math.ceil(base*s.account.command_march_factor));
  assert.equal(actual.seconds,Math.max(15,Math.ceil(withGeneral*100/80)));
  await db.query("update world_private.army_inventory set items=items||'{\"speed_1m\":5}' where owner_id=$1",[user]);
  const speedStamp=(await db.query('select now() as value')).rows[0].value;
  const speedId=randomUUID();
  const useSpeed=()=>db.query('select public.world_army_command($1,$2::jsonb,$3) as result',
    ['use_item',JSON.stringify({item_id:'speed_1m',job_id:dispatch.job_id,requested_at:speedStamp}),speedId]);
  const before=(await db.query('select arrives_at,gathers_at,returns_at from world_private.mining_jobs where id=$1',[dispatch.job_id])).rows[0];
  await useSpeed(); await useSpeed();
  const after=(await db.query('select arrives_at,gathers_at,returns_at from world_private.mining_jobs where id=$1',[dispatch.job_id])).rows[0];
  const cut=new Date(before.arrives_at)-new Date(after.arrives_at);
  assert.ok(cut>0&&cut<=60000);
  assert.equal(new Date(before.gathers_at)-new Date(after.gathers_at),cut);
  assert.equal(new Date(before.returns_at)-new Date(after.returns_at),cut);
  assert.equal((await db.query('select items from world_private.army_inventory where owner_id=$1',[user])).rows[0].items.speed_1m,4);
  const speedOnce=()=>db.query('select public.world_army_command($1,$2::jsonb,$3) as result',
    ['use_item',JSON.stringify({item_id:'speed_1m',job_id:dispatch.job_id,requested_at:speedStamp}),randomUUID()]);
  await db.query(`update world_private.mining_jobs set started_at=now()-interval '4 minutes',arrives_at=now()-interval '2 minutes',gathers_at=now()+interval '5 minutes',returns_at=now()+interval '10 minutes' where id=$1`,[dispatch.job_id]);
  const gatheringBefore=(await db.query('select arrives_at,gathers_at,returns_at from world_private.mining_jobs where id=$1',[dispatch.job_id])).rows[0];
  await speedOnce();
  const gatheringAfter=(await db.query('select arrives_at,gathers_at,returns_at from world_private.mining_jobs where id=$1',[dispatch.job_id])).rows[0];
  assert.equal(+new Date(gatheringBefore.arrives_at),+new Date(gatheringAfter.arrives_at));
  assert.equal(new Date(gatheringBefore.gathers_at)-new Date(gatheringAfter.gathers_at),60000);
  assert.equal(new Date(gatheringBefore.returns_at)-new Date(gatheringAfter.returns_at),60000);
  await db.query(`update world_private.mining_jobs set started_at=now()-interval '6 minutes',arrives_at=now()-interval '4 minutes',gathers_at=now()-interval '2 minutes',returns_at=now()+interval '5 minutes' where id=$1`,[dispatch.job_id]);
  const returningBefore=(await db.query('select arrives_at,gathers_at,returns_at from world_private.mining_jobs where id=$1',[dispatch.job_id])).rows[0];
  await speedOnce();
  const returningAfter=(await db.query('select arrives_at,gathers_at,returns_at from world_private.mining_jobs where id=$1',[dispatch.job_id])).rows[0];
  assert.equal(+new Date(returningBefore.arrives_at),+new Date(returningAfter.arrives_at));
  assert.equal(+new Date(returningBefore.gathers_at),+new Date(returningAfter.gathers_at));
  assert.equal(new Date(returningBefore.returns_at)-new Date(returningAfter.returns_at),60000);
  await db.exec(`insert into public.profiles values('${rival}','Bob');
    insert into public.social_handles values('${rival}','BE-BOB');
    insert into world_private.accounts(user_id,world_id,x,y,troops,credits,supplies,raids,shield_until)
      values('${rival}',1,20,0,'{"infantry":500,"armor":0,"artillery":0,"spy":0}',20000,500,true,now()-interval '1 day');
    update world_private.accounts set troops='{"infantry":100,"armor":0,"artillery":0,"spy":0}',raids=true,shield_until=now()-interval '1 day',credits=20000,supplies=500 where user_id='${user}';`);
  const weakRaid={target_code:'BE-BOB',army:{infantry:1,armor:0,artillery:0,spy:0},stance:'balanced',requested_at};
  const launched=await db.query('select public.world_command($1,$2::jsonb,$3) as result',['raid',JSON.stringify(weakRaid),randomUUID()]);
  assert.ok(launched.rows[0].result.job_id);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[rival]);
  await db.query('select public.world_army_snapshot()');
  await db.query("update world_private.army_inventory set items=items||'{\"speed_1m\":1}' where owner_id=$1",[rival]);
  await assert.rejects(()=>db.query('select public.world_army_command($1,$2::jsonb,$3)',
    ['use_item',JSON.stringify({item_id:'speed_1m',job_id:dispatch.job_id,requested_at:speedStamp}),randomUUID()]),/Choose active/);
  assert.equal((await db.query('select items from world_private.army_inventory where owner_id=$1',[rival])).rows[0].items.speed_1m,1);
  const strongRaid={...weakRaid,target_code:'BE-ALICE'};
  await assert.rejects(()=>db.query('select public.world_command($1,$2::jsonb,$3)',['raid',JSON.stringify(strongRaid),randomUUID()]),/power bracket/);
  const raidId=launched.rows[0].result.job_id;
  const incoming=(await db.query('select public.world_army_snapshot() as s')).rows[0].s.incoming.find(job=>job.id===raidId);
  assert.ok(incoming);
  assert.equal(incoming.army.infantry,0);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
  await db.query("update world_private.jobs set started_at=now()-interval '30 seconds',due_at=now()+interval '90 seconds',travel_seconds=120 where id=$1",[raidId]);
  const recallStamp=(await db.query('select now() as value')).rows[0].value;
  const recallId=randomUUID();
  const recall=()=>db.query('select public.world_command($1,$2::jsonb,$3) as result',
    ['recall',JSON.stringify({job_id:raidId,requested_at:recallStamp}),recallId]);
  await recall(); await recall();
  const recalled=(await db.query('select public.world_army_snapshot() as s')).rows[0].s.jobs.find(job=>job.id===raidId);
  assert.equal(recalled.status,'returning');
  assert.ok(Math.abs(recalled.recall_progress-.25)<.02);
  assert.ok(new Date(recalled.due_at)-new Date(recalled.started_at)<35000);
  await db.query("update world_private.jobs set due_at=now()-interval '1 second' where id=$1",[raidId]);
  await db.query('select public.world_tick()');
  await db.query('select public.world_tick()');
  assert.equal((await db.query('select troops from world_private.accounts where user_id=$1',[user])).rows[0].troops.infantry,100);
  console.log('PASS incoming formation privacy, partial recall position and exactly-once return');
  console.log('PASS migration compatibility, legacy troop preservation, training cancellation, expedition phases, casualties, hospital admission and raid eligibility');
} finally { await db.close(); }
