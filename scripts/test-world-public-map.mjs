import { PGlite } from '../node_modules/.cache/sql-validation/node_modules/@electric-sql/pglite/dist/index.js';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
const db=new PGlite(), alice=randomUUID(),bob=randomUUID();
const one=async(sql,args=[]) => (await db.query(sql,args)).rows[0];
const role=async(owner=null) => { await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner??'']); await db.exec('set role authenticated'); };
let passed=0; const pass=name=>{passed++;console.log('PASS '+name);};
try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create table public.profiles(id uuid primary key,username text);
    create table public.game_saves(user_id uuid primary key,save_data jsonb,net_worth numeric,total_earned numeric,prestige_count integer,updated_at timestamptz);
    create table public.social_handles(user_id uuid primary key,code text unique default ('BE-'||substr(gen_random_uuid()::text,1,8)));
    create table public.social_blocks(blocker_id uuid,blocked_id uuid);
    create table public.social_friends(member_a uuid,member_b uuid,status text);`);
  for(const file of ['world.sql','world_operations.sql']) await db.exec(await readFile(new URL('../supabase/'+file,import.meta.url),'utf8'));
  await db.query('insert into public.profiles values($1,$2),($3,$4)',[alice,'Alice',bob,'Bob']);
  const map=await readFile(new URL('../supabase/world_public_map.sql',import.meta.url),'utf8');
  await db.exec(map);
  const original=await one('select world_id,x,y,raids from world_private.accounts where user_id=$1',[alice]);
  assert.equal(original.raids,false); assert.equal((await one('select count(*)::int as n from world_private.accounts')).n,2);
  await db.exec(map);
  assert.deepEqual(await one('select world_id,x,y,raids from world_private.accounts where user_id=$1',[alice]),original);
  pass('existing profiles are backfilled once, preserve their coordinates and never opt into raids');
  const carol=randomUUID(); await db.query('insert into public.profiles values($1,$2)',[carol,'Carol']);
  assert.equal((await one('select count(*)::int as n from world_private.accounts where user_id=$1',[carol])).n,1);
  await role(carol); const self=(await one('select public.world_enroll_self() as e')).e;
  assert.equal(self.mine,true); await one('select public.world_enroll_self()');
  await db.exec('reset role'); assert.equal((await one('select count(*)::int as n from world_private.accounts where user_id=$1',[carol])).n,1);
  pass('new profiles and repeated sign-ins get exactly one protected estate');
  const second=(await one('insert into world_private.worlds default values returning id')).id;
  await db.query('update world_private.accounts set world_id=$1,x=18,y=18 where user_id=$2',[second,bob]);
  await db.query('insert into public.game_saves values($1,$2::jsonb,250000,500000,2,now())',[bob,JSON.stringify({empireNamee:'Northern Holdings',ownedProperties:{office:{count:4},made_up:{count:55}},bankBalance:9999999,email:'private@example.test'})]);
  await role(alice);
  const directory=(await one('select public.world_atlas_players() as p')).p;
  assert.equal(directory.scope,'global'); assert.equal(directory.estates.length,2);
  const target=directory.estates.find(e=>e.username==='Bob'); assert.equal(target.world_id,second); assert.deepEqual(target.properties,['office']);
  assert.equal(target.net_worth,'250000'); assert.equal(target.user_id,undefined); assert.equal(target.bankBalance,undefined); assert.equal(target.email,undefined); assert.equal(target.troops,undefined);
  const region=(await one('select public.world_atlas_region($1,0,0,30,30) as r',[second])).r;
  assert.equal(region.estates[0].username,'Bob');
  assert.equal((await one('select public.world_atlas_search($1) as r',['Northern'])).r[0].username,'Bob');
  pass('real players are globally discoverable and visitable without leaking vaults, emails or private armies');
  await assert.rejects(()=>db.query('select public.world_command($1,$2::jsonb,$3)', ['raid',JSON.stringify({target_code:target.player_code,army:{infantry:1,armor:0,artillery:0,spy:0},requested_at:new Date().toISOString()}),randomUUID()]),/unavailable|world|shield|raid|opt|enable|protected/i);
  await db.exec('reset role'); await db.query('insert into public.social_blocks values($1,$2)',[bob,alice]);
  await role(alice);
  assert.equal((await one('select public.world_atlas_region($1,0,0,30,30) as r',[second])).r.estates.length,0);
  assert.equal((await one('select public.world_atlas_search($1) as r',['Bob'])).r.length,0);
  assert.equal((await one('select public.world_atlas_players() as r')).r.estates.some(e=>e.username==='Bob'),false);
  await assert.rejects(()=>db.query('select * from world_private.accounts'),/permission denied/);
  await assert.rejects(()=>db.query('select public.world_backfill_estates(1)'),/permission denied/);
  await role(); await assert.rejects(()=>db.query('select public.world_enroll_self()'),/Sign in/);
  pass('blocks apply across worlds, private tables stay private and browsing does not permit cross-world attacks');
  await db.exec('reset role'); await db.exec('delete from public.social_blocks');
  // Bulk setup bypasses only the test profile trigger; the production allocator is used for the final player.
  await db.exec(`alter table public.profiles disable trigger profile_world_estate;
    insert into public.profiles select md5('atlas-test-'||n)::uuid,'Test '||n from generate_series(1,4000) n;
    insert into public.social_handles(user_id,code) select id,'BE-'||replace(id::text,'-','') from public.profiles where username like 'Test %';
    alter table public.profiles enable trigger profile_world_estate;
    with people as (select id,row_number() over(order by id) as rn from public.profiles where username like 'Test %'),
    slots as (select n%96 as x,n/96 as y,row_number() over(order by n) as rn from generate_series(0,9215) n
      where not exists(select 1 from world_private.accounts a where a.world_id=1 and a.x=n%96 and a.y=n/96)
      limit 4000-(select count(*) from world_private.accounts where world_id=1))
    insert into world_private.accounts(user_id,world_id,x,y) select people.id,1,slots.x,slots.y from people join slots using(rn);`);
  const next=randomUUID(); await db.query('insert into public.profiles values($1,$2)',[next,'Newcomer']);
  assert.equal((await one('select world_id from world_private.accounts where user_id=$1',[next])).world_id,second);
  const backfill=(await one('select public.world_backfill_estates(50) as r')).r; assert.equal(Number(backfill.remaining),0);
  await role(alice);
  const visited=new Set(); let cursor={world_id:0,x:-1,y:-1}, more=true, pages=0;
  while(more && pages++<200) {
    const page=(await one('select public.world_atlas_players($1,$2,$3) as p',[cursor.world_id,cursor.x,cursor.y])).p;
    assert.ok(page.estates.length<=24);
    for(const estate of page.estates) { if(!estate)continue; assert.ok(!visited.has(estate.player_code)); visited.add(estate.player_code); }
    more=page.has_more; cursor=page.next_cursor;
  }
  assert.equal(more,false); assert.equal(visited.size,4003);
  assert.ok((await one('select public.world_atlas_region(1,0,0,48,48) as r')).r.truncated);
  pass('a full 4,000-player world spills into the next world; bounded regions and cursor pages avoid marker dumps');
  console.log(`${passed} public-map SQL checks passed`);
} finally {await db.close();}
