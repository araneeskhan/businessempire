// Disposable database only; does not contact production.
import { PGlite } from '../node_modules/.cache/sql-validation/node_modules/@electric-sql/pglite/dist/index.js';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
const db = new PGlite();
const a='00000000-0000-4000-8000-000000000001', b='00000000-0000-4000-8000-000000000002', c='00000000-0000-4000-8000-000000000003';
const one=async(sql,params=[])=>(await db.query(sql,params)).rows[0];
const login=id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
const stamp=async()=>(await one('select now() as t')).t;
const execute=async(fn,action,payload,id=randomUUID())=>(await one(`select public.${fn}($1,$2::jsonb,$3::uuid) as r`,[action,JSON.stringify({...payload,requested_at:payload.requested_at??await stamp()}),id])).r;
const directory=async(term='')=>(await one('select public.world_alliance_directory($1) as data',[term])).data;
try {
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create table public.profiles(id uuid primary key,username text);
    create table public.game_saves(user_id uuid primary key,save_data jsonb,net_worth numeric,total_earned numeric,prestige_count integer,updated_at timestamptz);
    create table public.social_handles(user_id uuid primary key,code text unique);
    create table public.social_blocks(blocker_id uuid,blocked_id uuid);
    create table public.social_friends(member_a uuid,member_b uuid,status text);`);
  for (const file of ['world.sql','world_operations.sql','world_army_expansion.sql','alliance_discovery.sql','alliance_discovery.sql'])
    await db.exec(await readFile(new URL(`../supabase/${file}`,import.meta.url),'utf8'));
  await db.query('insert into public.profiles values ($1,$2),($3,$4),($5,$6)',[a,'Alice',b,'Bob',c,'Carol']);
  await db.query('insert into public.social_handles values ($1,$2),($3,$4),($5,$6)',[a,'BE-ALICE',b,'BE-BOB',c,'BE-CAROL']);
  await db.exec(`insert into world_private.worlds default values; insert into world_private.accounts(user_id,world_id,x,y,credits) values
    ('${a}',1,0,0,3000),('${b}',1,1,0,3000),('${c}',1,2,0,3000);`);
  await login(a); await execute('world_operations_command','create',{name:'Cedar Company'});
  const alliance=(await one('select id from world_private.alliances')).id;
  await login(b); let list=await directory('cedar'); assert.equal(list.alliances.length,1); assert.equal(list.alliances[0].member_count,1); assert(list.alliances[0].power>=0);
  assert.equal((await directory('nothing')).alliances.length,0);
  await execute('world_alliance_application','apply',{alliance_id:alliance});
  assert.equal((await directory()).alliances[0].applied,true);
  await assert.rejects(()=>execute('world_alliance_application','accept',{code:'BE-BOB'}),/Officer permission/);
  await login(a); assert.equal((await directory()).requests[0].code,'BE-BOB');
  const receipt=randomUUID(), accepted={code:'BE-BOB',requested_at:await stamp()};
  const result=await execute('world_alliance_application','accept',accepted,receipt);
  assert.deepEqual(await execute('world_alliance_application','accept',accepted,receipt),result);
  await assert.rejects(()=>execute('world_alliance_application','decline',accepted,receipt),/Retry token/);
  assert.equal((await one('select count(*)::int as n from world_private.alliance_members where alliance_id=$1',[alliance])).n,2);
  assert.equal((await one('select count(*)::int as n from world_private.alliance_applications')).n,0);
  await login(c); await db.query('insert into public.social_blocks values($1,$2)',[a,c]);
  assert.equal((await directory()).alliances.length,0);
  await assert.rejects(()=>execute('world_alliance_application','apply',{alliance_id:alliance}),/unavailable/);
  await db.query('delete from public.social_blocks');
  await execute('world_alliance_application','apply',{alliance_id:alliance});
  await login(a); await db.query('insert into public.social_blocks values($1,$2)',[a,c]);
  assert.equal((await directory()).requests.length,0);
  await assert.rejects(()=>execute('world_alliance_application','accept',{code:'BE-CAROL'}),/unavailable/);
  await db.query('delete from public.social_blocks'); await login(c);
  await execute('world_alliance_application','cancel',{alliance_id:alliance});
  assert.equal((await directory()).alliances[0].applied,false);
  await execute('world_alliance_application','apply',{alliance_id:alliance});
  await db.query("insert into world_private.alliance_members(user_id,alliance_id,role) values($1,$2,'member')",[c,alliance]);
  assert.equal((await one('select count(*)::int as n from world_private.alliance_applications where user_id=$1',[c])).n,0);
  await db.query('delete from world_private.alliance_members where user_id=$1',[c]);
  for (let index=0;index<10;index++) {
    const id=randomUUID();
    await db.query('insert into public.profiles values($1,$2)',[id,`Member ${index}`]);
    await db.query('insert into world_private.accounts(user_id,world_id,x,y) values($1,1,$2,3)',[id,index]);
    await db.query("insert into world_private.alliance_members(user_id,alliance_id,role) values($1,$2,'member')",[id,alliance]);
  }
  assert.equal((await directory()).alliances[0].member_count,12);
  await assert.rejects(()=>execute('world_alliance_application','apply',{alliance_id:alliance}),/full/);
  const other=randomUUID(); await db.exec('insert into world_private.worlds default values');
  await db.query('insert into public.profiles values($1,$2)',[other,'Other world']);
  await db.query('insert into world_private.accounts(user_id,world_id,x,y) values($1,2,0,0)',[other]);
  await login(other); assert.equal((await directory()).alliances.length,0);
  await assert.rejects(()=>execute('world_alliance_application','apply',{alliance_id:alliance}),/unavailable/);
  assert.equal((await one("select has_table_privilege('authenticated','world_private.alliance_applications','select') as ok")).ok,false);
  assert.equal((await one("select has_function_privilege('anon','public.world_alliance_directory(text)','execute') as ok")).ok,false);
  console.log('PASS discovery, search, application, officer approval, idempotent retries, block protection, withdrawal and permissions');
} finally { await db.close(); }
