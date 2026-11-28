-- Asserts for gameplay_analytics.sql (funnel events). Run via scripts/test-world-sql.sh.
\set ON_ERROR_STOP 1
insert into auth.users(id,email,raw_user_meta_data) values ('22222222-2222-4222-8222-222222222222','f@x.io','{"username":"funnel"}');
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
select public.record_gameplay_events('[
  {"event":"tutorial_step","bucket":"step_3"},
  {"event":"tutorial_skipped","bucket":"step_2"},
  {"event":"hq_level_up","bucket":"hq_5"},
  {"event":"boss_order_go","bucket":"army"},
  {"event":"hq_locked_view","bucket":"black_market"},
  {"event":"hq_level_up","bucket":"hq_99"},
  {"event":"made_up_event","bucket":"army"}
]'::jsonb);
-- A player can never read the counts back.
do $t$ begin
  perform 1 from telemetry_private.daily_counts;
  assert false, 'authenticated must not read telemetry';
exception when insufficient_privilege then null; end $t$;
reset role;
do $t$
declare c int;
begin
  select count into c from telemetry_private.daily_counts where day=current_date and event='tutorial_step' and bucket='step_3';
  assert c=1, 'tutorial step counted';
  select count into c from telemetry_private.daily_counts where day=current_date and event='tutorial_skipped' and bucket='step_2';
  assert c=1, 'skip counted with the step it left';
  select count into c from telemetry_private.daily_counts where day=current_date and event='hq_level_up' and bucket='hq_5';
  assert c=1, 'hq level counted';
  select count into c from telemetry_private.daily_counts where day=current_date and event='hq_level_up' and bucket='general';
  assert c=1, 'unknown bucket falls back to general';
  select count into c from telemetry_private.daily_counts where day=current_date and event='boss_order_go' and bucket='army';
  assert c=1, 'order destination counted';
  select count into c from telemetry_private.daily_counts where day=current_date and event='hq_locked_view' and bucket='black_market';
  assert c=1, 'locked view counted';
  assert not exists(select 1 from telemetry_private.daily_counts where event='made_up_event'), 'unknown events dropped';
  raise notice 'gameplay_analytics: all assertions passed';
end $t$;
