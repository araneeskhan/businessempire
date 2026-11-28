-- Apply after supabase_setup.sql. Stores aggregate counts, never payloads or financial amounts.
-- Re-runnable: re-apply this file whenever the allow-lists change (Nov 2026: funnel events
-- tutorial_step / tutorial_skipped / hq_level_up / boss_order_go / hq_locked_view).
-- The client copy lives in src/data/telemetry.ts; telemetry.test.ts keeps the two equal.
begin;
create schema if not exists telemetry_private;
revoke all on schema telemetry_private from public,anon,authenticated;
create table if not exists telemetry_private.daily_counts (
  day date not null, event text not null, bucket text not null, count bigint not null default 0, primary key(day,event,bucket)
);
create table if not exists telemetry_private.budgets (
  user_id uuid primary key references auth.users(id) on delete cascade, window_at timestamptz not null default now(), count integer not null default 0
);
alter table telemetry_private.daily_counts enable row level security;
alter table telemetry_private.budgets enable row level security;
revoke all on telemetry_private.daily_counts,telemetry_private.budgets from public,anon,authenticated;
create or replace function public.record_gameplay_events(batch jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); item jsonb; event_name text; dimension text; budget telemetry_private.budgets%rowtype;
begin
  if who is null or batch is null or jsonb_typeof(batch)<>'array' or jsonb_array_length(batch)>20 or pg_column_size(batch)>4096 then raise exception 'Invalid telemetry batch'; end if;
  insert into telemetry_private.budgets(user_id) values(who) on conflict do nothing;
  select * into budget from telemetry_private.budgets where user_id=who for update;
  if budget.window_at<now()-interval '1 hour' then budget.count:=0; budget.window_at:=now(); end if;
  if budget.count+jsonb_array_length(batch)>200 then return; end if;
  for item in select value from jsonb_array_elements(batch) loop
    event_name:=item->>'event'; dimension:=item->>'bucket';
    if event_name is null or event_name not in ('app_open','onboarding_complete','first_property_bought','first_prestige','level_up','crime_tab_unlocked','purchase_attempt_failed','session_end','lease_signed','delivery_dispatched','story_resolved',
      'tutorial_step','tutorial_skipped','hq_level_up','boss_order_go','hq_locked_view') then continue; end if;
    if dimension is null or dimension not in ('families','startups','retail','corporate','road','rail','sea','air','supplier','tenant','smuggling','litigation',
      'step_0','step_1','step_2','step_3','step_4','step_5','step_6','step_7','step_8','step_9','step_10','step_11',
      'hq_2','hq_3','hq_4','hq_5','hq_6','hq_7','hq_8','hq_9','hq_10','hq_11','hq_12',
      'dashboard','empire','portfolio','hq','crime','army','legal','ventures','black_market','auctions') then dimension:='general'; end if;
    insert into telemetry_private.daily_counts(day,event,bucket,count) values(current_date,event_name,dimension,1)
      on conflict(day,event,bucket) do update set count=telemetry_private.daily_counts.count+1;
  end loop;
  update telemetry_private.budgets set count=budget.count+jsonb_array_length(batch),window_at=budget.window_at where user_id=who;
end;
$$;
revoke all on function public.record_gameplay_events(jsonb) from public,anon;
grant execute on function public.record_gameplay_events(jsonb) to authenticated;
commit;
