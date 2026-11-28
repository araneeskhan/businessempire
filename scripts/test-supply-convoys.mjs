// Disposable PostgreSQL. The suite does not contact Supabase.
import { PGlite } from '../node_modules/.cache/sql-validation/node_modules/@electric-sql/pglite/dist/index.js';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

const db = new PGlite();
const sender = '00000000-0000-4000-8000-000000000001';
const recipient = '00000000-0000-4000-8000-000000000002';
const stranger = '00000000-0000-4000-8000-000000000003';
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const login = id => db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
const snapshot = async () => (await one('select public.world_command_snapshot() as data')).data;
const request = async (target_code = 'BE-ALLY') => ({
  target_code, supplies: 20, army: { infantry: 4, armor: 1, artillery: 0, spy: 0 },
  requested_at: (await one('select now() as stamp')).stamp,
});
const dispatch = async (payload, id = randomUUID()) =>
  (await one('select public.world_send_supply_convoy($1::jsonb,$2) as result', [JSON.stringify(payload), id])).result.job_id;
const train = async (payload, id = randomUUID()) =>
  (await one('select public.world_train_logistics($1::jsonb,$2) as result', [JSON.stringify(payload), id])).result.job_id;
const supportOrder = async (payload, id = randomUUID()) =>
  (await one('select public.world_set_allied_defense($1::jsonb,$2) as result', [JSON.stringify(payload), id])).result;
const command = async (rpc, action, payload) => one(`select public.${rpc}($1,$2::jsonb,$3)`,
  [action, JSON.stringify({ ...payload, requested_at: (await request()).requested_at }), randomUUID()]);
const account = id => one('select troops,supplies,returned_supply_reserve from world_private.accounts where user_id=$1', [id]);
const forceDue = id => db.query("update world_private.jobs set due_at=now()-interval '1 second' where id=$1", [id]);
const tick = () => db.query('select public.world_tick()');

try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create table public.profiles(id uuid primary key,username text);
    create table public.game_saves(user_id uuid primary key,save_data jsonb,net_worth numeric,total_earned numeric,prestige_count integer,updated_at timestamptz);
    create table public.social_handles(user_id uuid primary key,code text unique);
    create table public.social_blocks(blocker_id uuid,blocked_id uuid);
    create table public.social_friends(member_a uuid,member_b uuid,status text);`);
  const foundation = process.argv.includes('--standalone-foundation')
    ? ['world_expedition_choice.sql', 'world_expedition_combat.sql', 'world_expedition_speedups.sql', 'world_training_cancel.sql']
    : ['world_army_foundation_update.sql'];
  for (const file of ['world.sql', 'world_operations.sql', 'world_army_expansion.sql', ...foundation,
    'world_march_recall_map.sql', 'world_supply_convoys.sql', 'world_supply_convoys.sql']) {
    await db.exec(await readFile(new URL(`../supabase/${file}`, import.meta.url), 'utf8'));
  }
  await db.exec(`insert into public.profiles values ('${sender}','Sender'),('${recipient}','Ally'),('${stranger}','Stranger');
    insert into public.social_handles values ('${sender}','BE-SENDER'),('${recipient}','BE-ALLY'),('${stranger}','BE-STRANGER');
    insert into world_private.worlds default values;
    insert into world_private.accounts(user_id,world_id,x,y,supplies,troops,defense_reserve) values
      ('${sender}',1,0,0,100,'{"infantry":10,"armor":5,"artillery":0,"spy":2}','{"infantry":6,"armor":0,"artillery":0,"spy":0}'),
      ('${recipient}',1,10,0,490,default,default),('${stranger}',1,11,0,100,default,default);
    insert into world_private.alliances(world_id,name) values (1,'Convoy team');
    insert into world_private.alliance_members(user_id,alliance_id,role)
      select '${sender}'::uuid,id,'leader' from world_private.alliances
      union all select '${recipient}'::uuid,id,'member' from world_private.alliances;`);
  await login(sender);
  const before = await snapshot();
  assert.equal(before.account.supply_convoy_version, 1);
  assert.equal(before.account.army_expansion_version, 7);
  const order = await request();
  await assert.rejects(() => dispatch({ ...order, target_code: 'BE-STRANGER' }), /alliance member/);
  await assert.rejects(() => dispatch({ ...order, army: { ...order.army, infantry: 5 } }), /home reserves/);
  await assert.rejects(() => dispatch({ ...order, army: { ...order.army, spy: 1 } }), /valid escort/);
  await assert.rejects(() => dispatch({ ...order, supplies: 60 }), /cannot carry/);
  await assert.rejects(() => dispatch({ ...order, supplies: 99, army: { ...order.army, armor: 5 } }), /cannot carry|Not enough supplies/);
  await db.query('insert into public.social_blocks values($1,$2)', [recipient, sender]);
  await assert.rejects(() => dispatch(order), /alliance member/);
  await db.exec('delete from public.social_blocks');

  const token = randomUUID();
  const job = await dispatch(order, token);
  assert.equal(await dispatch(order, token), job);
  await assert.rejects(() => dispatch({ ...order, supplies: 21 }, token), /Retry token/);
  await assert.rejects(() => dispatch(order), /already deployed/);
  const moving = await snapshot();
  assert.equal(moving.account.power, before.account.power);
  assert.equal(moving.account.troops.infantry, 6);
  assert.equal(moving.account.supplies, 75);
  assert.equal(moving.jobs.find(row => row.id === job).cargo_supplies, 20);
  assert.equal((await one('select travel_seconds from world_private.jobs where id=$1', [job])).travel_seconds, 75);
  await login(stranger);
  assert.deepEqual((await snapshot()).incoming, []);
  await login(recipient);
  const inbound = (await snapshot()).incoming[0];
  assert.equal(inbound.cargo_supplies, 20);
  assert.equal(inbound.target_code, 'BE-SENDER');
  assert.equal(inbound.army, undefined);

  await forceDue(job);
  await tick();
  assert.equal((await account(recipient)).supplies, 500);
  assert.equal((await snapshot()).reports[0].delivered_supplies, 10);
  await forceDue(job);
  await tick();
  await tick();
  await login(sender);
  const returned = await snapshot();
  assert.equal(returned.account.troops.infantry, 10);
  assert.equal(returned.account.troops.armor, 5);
  assert.equal(returned.account.supplies, 85);
  assert.equal(returned.reports[0].returned_supplies, 10);
  assert.equal(returned.jobs.length, 0);
  await assert.rejects(() => dispatch(order), /cooldown/);

  await db.query("update world_private.journal set created_at=now()-interval '11 minutes' where owner_id=$1", [sender]);
  const bounced = await dispatch(await request());
  await db.query('delete from world_private.alliance_members where user_id=$1', [recipient]);
  await db.query('update world_private.accounts set supplies=500 where user_id=$1', [sender]);
  await forceDue(bounced);
  await tick();
  await forceDue(bounced);
  await tick();
  assert.equal((await account(sender)).returned_supply_reserve, 20);
  assert.equal((await snapshot()).reports[0].delivered_supplies, 0);
  await db.query('update world_private.accounts set supplies=495 where user_id=$1', [sender]);
  assert.equal((await account(sender)).supplies, 500);
  assert.equal((await account(sender)).returned_supply_reserve, 15);

  const finished = (await one(`insert into world_private.jobs(owner_id,kind,due_at,army,unit,count,from_x,from_y,to_x,to_y)
    values($1,'train',now()-interval '1 minute','{"infantry":2}','infantry',2,0,0,0,0) returning id`, [sender])).id;
  await tick();
  assert.equal((await account(sender)).troops.infantry, 12);

  assert.equal((await one('select status from world_private.jobs where id=$1', [finished])).status, 'completed');

  // Support batches share the durable queue, cancellation and speed-ups.
  const lesson = { unit: 'logistics_crew', count: 3, requested_at: (await request()).requested_at };
  await assert.rejects(() => train({ ...lesson, unit: 'cargo_carrier' }), /facilities/);
  const lessonToken = randomUUID();
  const lessonId = await train(lesson, lessonToken);
  assert.equal(await train(lesson, lessonToken), lessonId);
  assert.equal((await snapshot()).jobs[0].support_unit, 'logistics_crew');
  await command('world_army_command', 'use_item', { item_id: 'speed_5m', job_id: lessonId });
  await tick();
  assert.equal((await snapshot()).account.logistics_roster.logistics_crew, 3);
  const cancelled = await train(lesson);
  await command('world_command', 'cancel_training', { job_id: cancelled });
  await tick();
  assert.equal((await snapshot()).account.logistics_roster.logistics_crew, 3);
  await db.query('update world_private.accounts set barracks_level=2,logistics_level=1 where user_id=$1', [sender]);
  const carrier = await train({ ...lesson, unit: 'cargo_carrier', count: 1 });
  await forceDue(carrier);
  await tick();
  assert.equal((await snapshot()).account.logistics_roster.cargo_carrier, 1);

  await db.query("insert into world_private.alliance_members(user_id,alliance_id,role) select $1,id,'member' from world_private.alliances", [recipient]);
  await db.query("update world_private.journal set created_at=now()-interval '11 minutes' where owner_id=$1", [sender]);
  await db.query('update world_private.accounts set supplies=400 where user_id=$1', [recipient]);
  const crewOrder = { ...(await request()), supplies: 56, army: { infantry: 0, armor: 0, artillery: 0, spy: 0, logistics_crew: 0, cargo_carrier: 1 } };
  const carrierConvoy = await dispatch(crewOrder);
  const convoySnapshot = await snapshot();
  assert.equal(convoySnapshot.jobs.find(row => row.id === carrierConvoy).support_escort.cargo_carrier, 1);
  assert.equal(convoySnapshot.account.logistics_roster.cargo_carrier, 0);
  assert.equal(convoySnapshot.account.troops.infantry, 12);
  assert.equal((await one('select travel_seconds from world_private.jobs where id=$1', [carrierConvoy])).travel_seconds, 83);
  await forceDue(carrierConvoy);
  await tick();
  await forceDue(carrierConvoy);
  await tick();
  assert.equal((await snapshot()).account.logistics_roster.cargo_carrier, 1);
  assert.equal((await account(recipient)).supplies, 456);

  await db.query("update world_private.journal set created_at=now()-interval '11 minutes' where owner_id=$1", [sender]);
  const reinforcements = { ...(await request()), mode: 'reinforce', supplies: 0, army: { infantry: 4, armor: 0, artillery: 0, spy: 0 } };
  await assert.rejects(() => dispatch(reinforcements), /not accepting/);
  await login(recipient);
  await supportOrder({ enabled: true, requested_at: (await request()).requested_at });
  await db.query(`update world_private.accounts set troops='{"infantry":10,"armor":0,"artillery":0,"spy":0}' where user_id=$1`, [recipient]);
  await login(sender);
  const defenseJob = await dispatch(reinforcements);
  assert.equal((await snapshot()).account.troops.infantry, 8);
  await forceDue(defenseJob);
  await tick();
  await login(recipient);
  const station = (await snapshot()).incoming.find(row => row.id === defenseJob);
  assert.equal(station.reinforcement, true);
  assert.equal(station.army, undefined);
  assert.equal(Date.parse(station.due_at) - Date.parse(station.stationed_at), 1_800_000);

  const raid = (await one(`insert into world_private.jobs(owner_id,target_id,kind,due_at,army,from_x,from_y,to_x,to_y)
    values($1,$2,'raid',now()+interval '30 seconds','{"infantry":11,"armor":0,"artillery":0,"spy":0}',11,0,10,0)
    returning id`, [stranger, recipient])).id;
  const combat = await one(`select world_private.resolve_combat(j,a,d) as supported from world_private.jobs j
    join world_private.accounts a on a.user_id=j.owner_id join world_private.accounts d on d.user_id=j.target_id where j.id=$1`, [raid]);
  assert.equal(combat.supported.allied_defense_power, 10);
  assert.equal(combat.supported.victory, false);
  await db.query('update world_private.jobs set allied_defense_rules=false where id=$1', [raid]);
  const oldRules = await one(`select world_private.resolve_combat(j,a,d) as combat from world_private.jobs j
    join world_private.accounts a on a.user_id=j.owner_id join world_private.accounts d on d.user_id=j.target_id where j.id=$1`, [raid]);
  assert.equal(oldRules.combat.allied_defense_power, 0);
  await db.query("update world_private.accounts set raids=true,shield_until=now()-interval '1 day' where user_id=$1", [recipient]);
  await db.query('update world_private.jobs set allied_defense_rules=true where id=$1', [raid]);
  await forceDue(raid);
  await tick();
  const defended = (await snapshot()).reports.find(row => row.job_id === raid);
  assert.equal(defended.outcome, 'victory');
  assert.equal(defended.allied_defense_power, 10);
  const afterRaid = await account(recipient);
  await supportOrder({ enabled: false, requested_at: (await request()).requested_at });
  await tick();
  await forceDue(defenseJob);
  await tick();
  await tick();
  assert.equal((await account(sender)).troops.infantry, 12);
  assert.equal((await account(recipient)).troops.infantry, afterRaid.troops.infantry);
  assert.equal((await snapshot()).incoming.length, 0);

  await login(sender);
  await db.query("update world_private.journal set created_at=now()-interval '11 minutes' where owner_id=$1", [sender]);
  const recalled = await dispatch(await request());
  const recall = { job_id: recalled, requested_at: (await request()).requested_at };
  const recallToken = randomUUID();
  assert.deepEqual(await supportOrder(recall, recallToken), await supportOrder(recall, recallToken));
  const returnJob = (await snapshot()).jobs.find(row => row.id === recalled);
  assert.equal(returnJob.status, 'returning');
  assert.ok(returnJob.recall_progress < 1);
  await forceDue(recalled);
  await tick();
  assert.equal((await account(sender)).troops.infantry, 12);

  await login(recipient);
  await supportOrder({ enabled: true, requested_at: (await request()).requested_at });
  await login(sender);
  await db.query("update world_private.journal set created_at=now()-interval '11 minutes' where owner_id=$1", [sender]);
  const departing = await dispatch({ ...reinforcements, requested_at: (await request()).requested_at });
  await forceDue(departing);
  await tick();
  await db.exec(await readFile(new URL('../supabase/world_supply_convoys.sql', import.meta.url), 'utf8'));
  assert.ok((await snapshot()).jobs.find(row => row.id === departing).stationed_at);
  await db.query('delete from world_private.alliance_members where user_id=$1', [recipient]);
  await tick();
  assert.equal((await snapshot()).jobs.find(row => row.id === departing).status, 'returning');
  await forceDue(departing);
  await tick();
  assert.equal((await account(sender)).troops.infantry, 12);
  const access = await one(`select has_function_privilege('anon','public.world_send_supply_convoy(jsonb,uuid)','execute') as anonymous,
    has_function_privilege('authenticated','world_private.process_military_due(integer)','execute') as resolver,
    has_function_privilege('authenticated','public.world_send_supply_convoy(jsonb,uuid)','execute') as command`);
  assert.deepEqual(access, { anonymous: false, resolver: false, command: true });
  console.log('PASS convoys, specialist training, speed-ups, cargo and troop conservation, raid support, station withdrawal, migration reapplication and recall');
  if (process.argv.includes('--campaign')) {
    const migrate = async file => db.exec(await readFile(new URL(`../supabase/${file}`, import.meta.url), 'utf8'));
    await migrate('world_campaign_logistics.sql');
    await migrate('world_campaign_logistics.sql');
    const campaign = async () => (await one('select public.world_campaign_snapshot() as data')).data;
    await login(sender);
    assert.equal((await campaign()).account.campaign_version, 2);
    await db.query(`update world_private.accounts set troops='{"infantry":1200,"armor":0,"artillery":0,"spy":0}',
      upkeep_troops=1200,supplies=200,returned_supply_reserve=0,supply_remainder=0,supply_clock=now()-interval '2 hours' where user_id=$1`, [sender]);
    await db.query(`insert into world_private.jobs(owner_id,kind,due_at,army,unit,count,from_x,from_y,to_x,to_y)
      values($1,'train',now()-interval '1 hour','{"infantry":100}','infantry',100,0,0,0,0)`, [sender]);
    await tick();
    let world = await campaign();
    assert.equal(world.account.supplies, 140);
    assert.equal(world.account.upkeep_per_hour, 156);
    assert.equal(world.account.business_supply_per_hour, 0);

    await db.exec('alter table public.game_saves add column if not exists save_revision bigint not null default 0');
    await migrate('business_authority.sql');
    await db.query(`insert into business_private.catalog(kind,asset_id,catalog_version,max_quantity,max_level,enabled)
      values ('property','test-lot',1,100,5,true),('fleet','test-ship',1,100,5,true)`);
    await db.query(`insert into business_private.accounts(owner_id,status,verified_at) values($1,'verified',now()),($2,'pending_review',null)`, [sender, recipient]);
    await db.query(`insert into business_private.holdings(owner_id,kind,asset_id,quantity,level,assigned_quantity)
      values($1,'property','test-lot',10,0,0),($1,'fleet','test-ship',20,0,10),($2,'property','test-lot',99,0,0)`, [sender, recipient]);
    assert.equal((await campaign()).account.business_supply_per_hour, 14);
    await db.query("update business_private.holdings set assigned_quantity=20 where owner_id=$1 and kind='fleet'", [sender]);
    assert.equal((await campaign()).account.business_supply_per_hour, 10);
    await db.query("update business_private.holdings set quantity=99 where owner_id=$1 and kind='property'", [sender]);
    assert.equal((await campaign()).account.business_supply_per_hour, 60);
    await login(recipient);
    assert.equal((await campaign()).account.business_supply_per_hour, 0);
    await login(sender);
    await db.query(`update world_private.accounts set supplies=450,logistics_roster='{"cargo_carrier":2,"logistics_crew":3}' where user_id=$1`, [sender]);
    await db.query(`update world_private.army_inventory set general_ranks='{"quartermaster":1,"vanguard":1,"pathfinder":2}' where owner_id=$1`, [sender]);
    const mines = (await db.query(`select id from world_private.silver_mines where world_id=1 and site_type='mine' and level=1 order by id limit 3`)).rows;
    const army = { infantry: 20, armor: 0, artillery: 0, spy: 0 };
    const mine = (site, general_id, support_escort = {}) =>
      command('world_army_command', 'mine', { mine_id: site.id, army, general_id, support_escort });
    await assert.rejects(() => mine(mines[0], 'unowned'), /Recruit this general/);
    await assert.rejects(() => mine(mines[0], 'pathfinder', { cargo_carrier: 3 }), /Not enough logistics/);
    await mine(mines[0], 'pathfinder', { cargo_carrier: 1 });
    await assert.rejects(() => mine(mines[1], 'pathfinder'), /already leading/);
    await mine(mines[1], 'vanguard');
    world = await campaign();
    assert.equal(world.account.logistics_roster.cargo_carrier, 1);
    const loaded = world.mining_missions.find(mission => mission.general_id === 'pathfinder');
    const foot = world.mining_missions.find(mission => mission.general_id === 'vanguard');
    assert.equal(loaded.silver_capacity, 9800);
    assert.equal(loaded.general_rank, 2);
    assert.equal(foot.silver_capacity, 3800);
    await db.query(`update world_private.mining_jobs set started_at=started_at-(returns_at-now())-interval '1 second',
      arrives_at=arrives_at-(returns_at-now())-interval '1 second',gathers_at=gathers_at-(returns_at-now())-interval '1 second',
      returns_at=now()-interval '1 second' where owner_id=$1 and status='active'`, [sender]);
    await tick();
    await tick();
    world = await campaign();
    assert.equal(world.account.logistics_roster.cargo_carrier, 2);
    assert.equal(world.mining_receipts.find(receipt => receipt.id === foot.id).silver, 3800);
    assert.equal(world.mining_receipts.find(receipt => receipt.id === loaded.id).silver_capacity, 9800);

    const stats = await one(`select world_private.campaign_casualties('{"infantry":100,"armor":100,"artillery":100}',0.15) as casualties,
      world_private.campaign_power('{"infantry":10,"armor":1}', 'plains', true) as defense`);
    assert.deepEqual(stats.casualties, { infantry: 15, armor: 10, artillery: 20, spy: 0 });
    assert.equal(Number(stats.defense), 63.8);

    await db.query(`update world_private.accounts set barracks_level=3,credits=18000,raids=true,shield_until='-infinity',
      troops='{"infantry":10,"armor":0,"artillery":0,"spy":2}',supplies=500 where user_id=$1`, [sender]);
    await db.query(`update world_private.accounts set raids=true,shield_until='-infinity',
      troops='{"infantry":50,"armor":0,"artillery":0,"spy":0,"warden":15}' where user_id=$1`, [stranger]);
    const recruit = async unit => (await command('world_army_command','train',{ unit, count: 20 })).world_army_command.job_id;
    const raiders = await recruit('raider');
    const wardens = await recruit('warden');
    assert.equal((await campaign()).jobs.find(job => job.id === wardens).unit, 'warden');
    const legacy = (await one('select public.world_army_snapshot() as data')).data;
    assert.equal(legacy.jobs.find(job => job.id === raiders).unit, null);
    await forceDue(raiders);
    await forceDue(wardens);
    await tick();
    assert.equal((await account(sender)).troops.raider, 20);
    assert.equal((await account(sender)).troops.warden, 20);
    await command('world_command','reserve',{ army: { infantry: 0, armor: 0, artillery: 0, spy: 0, warden: 13 } });
    await command('world_command','reserve',{ army: { infantry: 1, armor: 0, artillery: 0, spy: 0 } });
    assert.equal((await campaign()).account.defense_reserve.warden, 13);
    const attack = { target_code: 'BE-STRANGER', general_id: 'vanguard', army: { infantry: 0, armor: 0, artillery: 0, spy: 0, raider: 10, warden: 6 } };
    await assert.rejects(() => command('world_command','raid',{ ...attack, army: { ...attack.army, warden: 8 } }), /home reserve/);
    const combatJob = (await command('world_command','raid',attack)).world_command.job_id;
    const sent = (await campaign()).jobs.find(job => job.id === combatJob);
    assert.equal(sent.combat_version, 4);
    assert.equal(sent.general_id, 'vanguard');
    assert.equal(sent.paid_credits, 85);
    await forceDue(combatJob);
    await tick();
    await forceDue(combatJob);
    await tick();
    world = await campaign();
    const attackReport = world.reports.find(report => report.job_id === combatJob);
    assert.equal(attackReport.combat_version, 4);
    assert.ok(attackReport.wounded.raider > 0);
    assert.equal(world.account.troops.raider + world.account.wounded.raider + attackReport.killed.raider, 20);
    const treatment = (await command('world_command','heal',{ unit:'raider', count:1 })).world_command.job_id;
    await forceDue(treatment);
    await tick();
    assert.equal((await campaign()).account.troops.raider, world.account.troops.raider+1);

    await db.query("insert into world_private.alliance_members(user_id,alliance_id,role) select $1,id,'member' from world_private.alliances", [recipient]);
    await db.query("update world_private.journal set created_at=now()-interval '11 minutes' where owner_id=$1", [sender]);
    // The fixture runs hours of military activity back-to-back.
    await db.query("update world_private.commands set created_at=now()-interval '2 minutes' where owner_id=$1", [sender]);
    const convoy = await dispatch({ ...(await request()), general_id: 'pathfinder', supplies: 10,
      army: { infantry: 0, armor: 0, artillery: 0, spy: 0, raider: 2 } });
    const assigned = (await campaign()).jobs.find(job => job.id === convoy);
    assert.equal(assigned.general_id, 'pathfinder');
    assert.equal(assigned.army.raider, 2);
    assert.equal((await one('select travel_seconds from world_private.jobs where id=$1', [convoy])).travel_seconds, 42);
    await forceDue(convoy);
    await tick();
    await forceDue(convoy);
    await tick();
    assert.equal((await campaign()).account.troops.raider, world.account.troops.raider+1);
    const objective = (await one(`insert into world_private.objectives(world_id,round,kind,title,required_power,reward,ends_at)
      values(1,999999,'escort','Test escort',20,200,now()+interval '5 minutes') returning id`)).id;
    await command('world_operations_command','objective',{ id: objective,
      army: { infantry: 1, armor: 0, artillery: 0, spy: 0, raider: 2, warden: 2 } });
    assert.equal((await one('select power from world_private.objective_entries where objective_id=$1', [objective])).power, 28);
    console.log('PASS campaign migration, offline upkeep, verified production, independent generals, cargo, expanded training, reserve compatibility, combat and recovery');

    const expeditionArmy = { infantry: 3, armor: 0, artillery: 0, spy: 0 };
    const openSite = mines[2];
    const beforeRecall = await campaign();
    const expedition = (await command('world_army_command', 'mine', {
      mine_id: openSite.id, army: expeditionArmy, general_id: 'pathfinder', support_escort: { cargo_carrier: 1 },
    })).world_army_command.job_id;
    await migrate('world_campaign_activity.sql');
    await migrate('world_campaign_activity.sql');
    assert.equal((await campaign()).account.campaign_version, 3);
    const legacyFlight = (await one('select public.world_army_snapshot() as data')).data.mining_missions.find(row => row.id === expedition);
    for (const hidden of ['silver','drops','mission_outcome','casualties','delivered_wounded']) assert.equal(legacyFlight[hidden], undefined);
    assert.equal(legacyFlight.support_escort.cargo_carrier, 1);
    await db.query("update world_private.mining_jobs set started_at=now()-interval '20 seconds' where id=$1", [expedition]);
    const recallExpedition = async (requestId = randomUUID(), payload = null) =>
      (await one('select public.world_recall_expedition($1::jsonb,$2) as result',
        [JSON.stringify(payload ?? { job_id: expedition, requested_at: (await request()).requested_at }), requestId])).result;
    await login(recipient);
    await assert.rejects(() => recallExpedition(), /Only an outbound expedition/);
    await login(sender);
    const expeditionToken = randomUUID(), recallPayload = { job_id: expedition, requested_at: (await request()).requested_at };
    assert.deepEqual(await recallExpedition(expeditionToken,recallPayload), { job_id: expedition });
    assert.deepEqual(await recallExpedition(expeditionToken,recallPayload), { job_id: expedition });
    await assert.rejects(() => recallExpedition(), /Only an outbound expedition/);
    const leaving = await campaign();
    assert.equal(leaving.expedition_sites.find(site => site.id === openSite.id).busy_until, null);
    const turned = leaving.mining_missions.find(row => row.id === expedition);
    assert.ok(turned.recall_progress > 0 && turned.recall_progress < 1);
    assert.ok(Date.parse(turned.returns_at) < Date.parse(legacyFlight.returns_at));
    assert.equal(leaving.account.troops.infantry, beforeRecall.account.troops.infantry-3);
    assert.equal(leaving.account.logistics_roster.cargo_carrier, beforeRecall.account.logistics_roster.cargo_carrier-1);
    await login(recipient);
    const later = (await command('world_army_command','mine',{ mine_id: openSite.id,
      army: { ...expeditionArmy, infantry: 1 }, general_id:null })).world_army_command.job_id;
    assert.notEqual(later,expedition);

    await login(sender);
    await command('world_army_command','use_item',{ item_id:'speed_5m',job_id:expedition });
    await tick();
    await tick();
    world = await campaign();
    assert.equal(world.account.troops.infantry, beforeRecall.account.troops.infantry);
    assert.equal(world.account.logistics_roster.cargo_carrier, beforeRecall.account.logistics_roster.cargo_carrier);
    assert.equal(world.army_inventory.silver, beforeRecall.army_inventory.silver);
    assert.equal(world.generals.xp.pathfinder, beforeRecall.generals.xp.pathfinder);
    const receipt = world.mining_receipts.find(row => row.id === expedition);
    assert.equal(receipt.outcome,'recalled');
    assert.equal(receipt.cargo_units_returned,1);
    assert.equal(receipt.troops_returned,3);
    assert.equal(receipt.silver,0);
    assert.deepEqual(receipt.items,{});

    // A burst of routine training notices cannot evict a battle or consume more than one archive page.
    await db.query(`with jobs as (
      insert into world_private.jobs(owner_id,kind,status,due_at,from_x,from_y,to_x,to_y)
      select $1,'train','completed',now()-interval '5 minutes',0,0,0,0 from generate_series(1,32)
      returning id
    ) insert into world_private.reports(owner_id,job_id,created_at,data)
      select $1,id,now()-interval '2 minutes','{"kind":"train","title":"Training complete","outcome":"completed"}' from jobs`,[sender]);
    await db.query("update world_private.reports set created_at=now()-interval '6 minutes' where job_id=$1",[combatJob]);
    world = await campaign();
    assert.equal(world.reports.filter(report => ['train','heal','upgrade','transport','expedition'].includes(report.kind)).length,30);
    assert.ok(world.reports.some(report => report.job_id===combatJob&&report.kind==='raid'));
    const activity = world.reports.find(report => report.job_id===expedition);
    assert.equal(activity.kind,'expedition');
    assert.equal(activity.outcome,'recalled');
    assert.equal(activity.cargo_units_returned,1);
    await migrate('world_field_resupply.sql');
    await migrate('world_field_resupply.sql');
    assert.equal((await campaign()).field_resupply, true);
    await db.query(`update world_private.accounts set credits=5000,supplies=0,upkeep_troops=2000,
      supply_clock=now(),supply_remainder=0,regenerated_at=now() where user_id=$1`, [sender]);
    const resupplyPayload = JSON.stringify(await request());
    const resupplyToken = randomUUID();
    const resupply = (token = randomUUID(), payload = resupplyPayload) =>
      one('select public.world_field_resupply($1::jsonb,$2) as result', [payload, token]);
    assert.deepEqual((await resupply(resupplyToken)).result, { job_id: null });
    assert.deepEqual((await resupply(resupplyToken)).result, { job_id: null });
    await assert.rejects(() => resupply(resupplyToken, JSON.stringify({...JSON.parse(resupplyPayload), extra: true})), /Retry token/);
    const funded = await one('select credits,supplies from world_private.accounts where user_id=$1', [sender]);
    assert.deepEqual(funded, { credits: 4000, supplies: 50 });
    const ledger = await one("select count(*)::int as count from world_private.journal where owner_id=$1 and kind='field_resupply'", [sender]);
    assert.equal(ledger.count, 1);
    await assert.rejects(() => resupply(), /upkeep stalls/);
    const supplyTarget = (await campaign()).expedition_sites.find(site => !site.busy_until);
    assert.ok(supplyTarget);
    const deployedAfterResupply = (await command('world_army_command','mine',{
      mine_id: supplyTarget.id, army: { ...expeditionArmy, infantry: 1 }, general_id: null,
    })).world_army_command.job_id;
    assert.ok(deployedAfterResupply);
    const afterDispatch = await one('select supplies from world_private.accounts where user_id=$1', [sender]);
    assert.equal(afterDispatch.supplies, 50 - (5 + 5 * supplyTarget.level));
    await db.query('update world_private.accounts set supplies=0,credits=999 where user_id=$1', [sender]);
    await assert.rejects(() => resupply(), /Not enough war credits/);
    await db.query('update world_private.accounts set credits=5000,upkeep_troops=0 where user_id=$1', [sender]);
    await assert.rejects(() => resupply(), /upkeep stalls/);
    await db.query("select set_config('request.jwt.claim.sub','',false)");
    await assert.rejects(() => resupply(), /Invalid command/);
    await login(sender);
    const oldCount = (await one('select count(*)::int as count from world_private.silver_mines where world_id=1')).count;
    await migrate('world_campaign_dispatch.sql');
    await migrate('world_campaign_dispatch.sql');
    const nextCount = (await one('select count(*)::int as count from world_private.silver_mines where world_id=1')).count;
    assert.equal(nextCount - oldCount, 64);
    const newWorld = (await one('insert into world_private.worlds default values returning id')).id;
    assert.equal((await one('select count(*)::int as count from world_private.silver_mines where world_id=$1', [newWorld])).count, 64);
    const openCampaign = await campaign();
    assert.equal(openCampaign.open_campaign_dispatch, true);
    assert.equal(openCampaign.field_resupply, true);
    const freeSite = openCampaign.expedition_sites.find(site => site.level === 1 && !site.busy_until);
    const gatedSite = openCampaign.expedition_sites.find(site => site.level > 1 && !site.busy_until);
    await db.query(`update world_private.accounts set supplies=0, credits=5000, upkeep_troops=2000,
      shield_until=now()-interval '1 minute',raids=true,supply_clock=now(),supply_remainder=0,
      troops='{"infantry":60,"armor":0,"artillery":0,"spy":5}',defense_reserve='{}'
      where user_id=$1`, [sender]);
    await db.query(`update world_private.accounts set shield_until=now()-interval '1 minute',raids=true,duels=true,
      troops='{"infantry":800,"armor":0,"artillery":0,"spy":0}' where user_id=$1`, [stranger]);
    await db.query("update world_private.jobs set started_at=now()-interval '11 minutes' where owner_id=$1 and target_id=$2 and status='completed'", [sender,stranger]);
    const rival = { target_code: 'BE-STRANGER', army: { ...expeditionArmy, spy: 0 }, general_id: null };
    await assert.rejects(() => command('world_command','spy',{ ...rival, army: {infantry:0,armor:0,artillery:0,spy:1} }), /Not enough military supplies/);
    const duel = (await command('world_command','duel',rival)).world_command.job_id;
    assert.equal((await one('select paid_supplies from world_private.jobs where id=$1',[duel])).paid_supplies, 0);
    await db.query("update world_private.jobs set status='completed' where id=$1",[duel]);
    const raid = (await command('world_command','raid',rival)).world_command.job_id;
    const paid = await one('select paid_supplies,paid_credits from world_private.jobs where id=$1',[raid]);
    assert.equal(paid.paid_supplies, 0); assert.ok(paid.paid_credits > 0);
    const minePayload = { army: expeditionArmy, general_id: null };
    await assert.rejects(() => command('world_army_command','mine',{...minePayload,mine_id:gatedSite.id}), /Not enough military supplies/);
    assert.ok((await command('world_army_command','mine',{...minePayload,mine_id:freeSite.id})).world_army_command.job_id);
    assert.equal((await account(sender)).supplies, 0);
    assert.equal((await campaign()).field_loot, undefined);
    await migrate('world_field_loot.sql');
    await migrate('world_field_loot.sql');

    const looter = '00000000-0000-4000-8000-000000000004';
    await db.query("insert into public.profiles values($1,'Looter')", [looter]);
    await db.query("insert into public.social_handles values($1,'BE-LOOTER')", [looter]);
    await db.query(`insert into world_private.accounts(user_id,world_id,x,y,supplies,troops)
      values($1,1,2,2,500,'{"infantry":80,"armor":0,"artillery":0,"spy":0}')`, [looter]);
    await login(looter);
    const withLoot = await campaign();
    assert.equal(withLoot.open_campaign_dispatch, true);
    assert.equal(withLoot.free_field_dispatch, true);
    await db.query("update world_private.jobs set status='completed',started_at=now()-interval '11 minutes' where id=$1", [raid]);
    await login(sender);
    await db.query("update world_private.accounts set credits=0,supplies=0 where user_id=$1", [sender]);
    await assert.rejects(() => command('world_command','spy',{ ...rival, army:{ infantry:0,armor:0,artillery:0,spy:1 } }), /Not enough military supplies|Not enough military credits to mobilize/);
    const freeRaid = (await command('world_command','raid',rival)).world_command.job_id;
    assert.deepEqual(await one('select paid_credits,paid_supplies from world_private.jobs where id=$1', [freeRaid]),
      { paid_credits: 0, paid_supplies: 0 });
    assert.equal((await account(sender)).supplies, 0);
    assert.equal((await campaign()).account.credits, 0);
    await login(looter);
    await db.query("update world_private.accounts set supplies=0 where user_id=$1", [looter]);
    const paidSite = withLoot.expedition_sites.find(site => site.level > 1 && !site.busy_until);
    const freeExpedition = (await command('world_army_command','mine',{
      mine_id:paidSite.id, army:{ infantry:1,armor:0,artillery:0,spy:0 }, general_id:null,
    })).world_army_command.job_id;
    assert.ok(freeExpedition);
    assert.equal((await account(looter)).supplies, 0);
    assert.equal(withLoot.field_resupply, true);
    const camp = withLoot.expedition_sites.find(site => site.site_type === 'camp' && site.level === 1 && !site.busy_until);
    const campDrop = withLoot.field_loot.find(row => row.source === 'camp' && row.item === 'speed_1m');
    assert.equal(campDrop.chance, 100);
    assert.equal(campDrop.quantity + Math.floor(1 / campDrop.per_tier), 2);
    await db.query(`update world_private.army_inventory set items='{"speed_1m":9998}' where owner_id=$1`, [looter]);
    const expeditionPayload = { mine_id: camp.id, army: { infantry: 50, armor: 0, artillery: 0, spy: 0 }, general_id: null };
    const lootJob = (await command('world_army_command','mine',expeditionPayload)).world_army_command.job_id;
    const mining = () => one('select drops,delivered_items,mission_outcome from world_private.mining_jobs where id=$1', [lootJob]);
    const planned = await mining();
    assert.equal(planned.drops.speed_1m, 2);
    assert.equal(planned.mission_outcome, 'victory');
    assert.equal((await campaign()).army_inventory.items.speed_1m, 9998);
    assert.equal((await campaign()).mining_missions.find(mission => mission.id === lootJob).drops, undefined);
    await db.query(`update world_private.mining_jobs set started_at=now()-interval '5 minutes',arrives_at=now()-interval '4 minutes',
      gathers_at=now()-interval '3 minutes',returns_at=now()-interval '1 minute' where id=$1`, [lootJob]);
    await tick();
    await tick();
    const settled = await campaign();
    assert.equal(settled.mining_receipts.find(receipt => receipt.id === lootJob).items.speed_1m, 1);
    assert.equal(settled.reports.find(report => report.job_id === lootJob).items_delivered.speed_1m, 1);
    assert.equal(settled.army_inventory.items.speed_1m, 9999);
    assert.equal((await one(`select count(*)::int as count from world_private.army_item_journal
      where source_id=$1 and item_id='speed_1m'`, [lootJob])).count, 1);

    const trainJob = (await command('world_army_command','train',{ unit: 'infantry', count: 20 })).world_army_command.job_id;
    const trainingBefore = (await campaign()).jobs.find(job => job.id === trainJob);
    assert.ok(trainingBefore);
    await command('world_army_command','use_item',{ item_id: 'speed_1m', job_id: trainJob });
    const used = await campaign();
    assert.equal(used.army_inventory.items.speed_1m, 9998);
    const trainingAfter = used.jobs.find(job => job.id === trainJob);
    assert.ok(!trainingAfter || Date.parse(trainingAfter.due_at) < Date.parse(trainingBefore.due_at));

    const recalledLootJob = (await command('world_army_command','mine',expeditionPayload)).world_army_command.job_id;
    const recallStamp = (await request()).requested_at;
    await db.query('select public.world_recall_expedition($1::jsonb,$2)', [
      JSON.stringify({ job_id: recalledLootJob, requested_at: recallStamp }), randomUUID(),
    ]);
    assert.deepEqual((await one('select drops from world_private.mining_jobs where id=$1', [recalledLootJob])).drops, {});
    await db.query(`update world_private.mining_jobs set started_at=now()-interval '5 minutes',arrives_at=now()-interval '4 minutes',
      gathers_at=now()-interval '3 minutes',returns_at=now()-interval '1 minute' where id=$1`, [recalledLootJob]);
    await tick();
    assert.deepEqual((await campaign()).mining_receipts.find(receipt => receipt.id === recalledLootJob).items, {});

    // Resolve the return leg through the normal scheduler. The fixture creates
    // the already-resolved report directly so loot tests do not depend on combat luck.
    const raidReturn = async (outcome, kind = 'raid') => {
      const job = (await one(`insert into world_private.jobs(owner_id,target_id,kind,status,started_at,due_at,army,from_x,from_y,to_x,to_y)
        values($1,$2,$3,'returning',now()-interval '2 minutes',now()-interval '1 second',
        '{"infantry":1,"armor":0,"artillery":0,"spy":0}',2,2,10,0) returning id`, [looter, recipient, kind])).id;
      await db.query(`insert into world_private.reports(owner_id,job_id,data)
        values ($1,$2,jsonb_build_object('kind',$3::text,'outcome',$4::text,'perspective','attacker'))`,
      [looter, job, kind, outcome]);
      return job;
    };
    const lootLedger = async () => (await one('select count(*)::int as count from world_private.raid_field_loot where owner_id=$1', [looter])).count;
    const raidReport = async job => (await campaign()).reports.find(report => report.job_id === job);
    const defeat = await raidReturn('defeat');
    const challenge = await raidReturn('victory','duel');
    await tick();
    assert.equal((await raidReport(defeat)).field_loot_status, undefined);
    assert.equal((await raidReport(challenge)).field_loot_status, undefined);
    assert.equal(await lootLedger(), 0);

    let raidSeed;
    let expectedDrops;
    for (let index = 0; index < 20; index++) {
      const seed = index / 20;
      await db.query('select setseed($1)', [seed]);
      const { drops } = await one("select world_private.roll_field_loot('raid',1) as drops");
      if (Object.keys(drops).length) { raidSeed = seed; expectedDrops = drops; break; }
    }
    assert.ok(expectedDrops, 'expected a deterministic seed with raid loot');
    await db.query(`update world_private.army_inventory set items='{}' where owner_id=$1`, [looter]);
    const winner = await raidReturn('victory');
    await db.query('select setseed($1)', [raidSeed]);
    await tick();
    await tick();
    assert.deepEqual((await raidReport(winner)).items_delivered, expectedDrops);
    assert.deepEqual((await campaign()).army_inventory.items, expectedDrops);
    assert.equal(await lootLedger(), 1);
    const repeat = await raidReturn('victory');
    await tick();
    assert.equal((await raidReport(repeat)).field_loot_status, 'cooldown');
    assert.deepEqual((await campaign()).army_inventory.items, expectedDrops);

    await db.query("update world_private.raid_field_loot set rolled_at=now()-interval '25 hours' where owner_id=$1", [looter]);
    await db.query('update world_private.army_inventory set items=$2::jsonb where owner_id=$1',
      [looter, JSON.stringify(Object.fromEntries(Object.keys(expectedDrops).map(item => [item, 9999])))]);
    const full = await raidReturn('victory');
    await db.query('select setseed($1)', [raidSeed]);
    await tick();
    assert.equal((await raidReport(full)).field_loot_status, 'full');
    assert.deepEqual((await raidReport(full)).items_delivered, {});
    await db.exec('set role authenticated');
    await assert.rejects(() => db.query("select world_private.roll_field_loot('raid',1)"), /permission denied/);
    await db.exec('reset role');
    console.log('PASS free raids and advanced expeditions, field loot odds, returns, item use, cooldown, storage cap and permissions');
    console.log('PASS free combat and starter expedition dispatch, protected scout/advanced costs, and 64 more sites per world');
    console.log('PASS field resupply capability, safeguards, balances and idempotent retries');
    console.log('PASS active expedition privacy, recall ownership and retries, early site release, exact cargo return and separated report archives');
  }
} catch (error) {
  console.error(error.message, error.where ?? '');
  process.exitCode = 1;
} finally {
  await db.close();
}
