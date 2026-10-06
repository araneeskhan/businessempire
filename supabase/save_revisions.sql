-- Apply after supabase_setup.sql. Replaces blind client upserts with revision checks.
begin;
do $$ begin
  if to_regclass('public.game_saves') is null then raise exception 'Apply the complete supabase_setup.sql before save revisions'; end if;
end $$;
alter table public.game_saves add column if not exists save_revision bigint not null default 0;
create schema if not exists save_private;
revoke all on schema save_private from public, anon, authenticated;
create table if not exists save_private.snapshots (
  user_id uuid not null references auth.users(id) on delete cascade,
  revision bigint not null, save_data jsonb not null, created_at timestamptz not null default now(),
  primary key(user_id, revision)
);
alter table save_private.snapshots enable row level security;
revoke all on save_private.snapshots from public, anon, authenticated;

create or replace function public.commit_game_save(expected_revision bigint, payload jsonb,
  reported_worth numeric, reported_earned numeric, reported_prestige integer, reported_shield bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare who uuid := auth.uid(); current_save public.game_saves%rowtype; stamp timestamptz := now();
begin
  if who is null or expected_revision is null or expected_revision < 0 or payload is null
    or jsonb_typeof(payload) <> 'object' or pg_column_size(payload) > 4194304
    or reported_worth is null or reported_earned is null or reported_prestige is null
    or reported_worth < 0 or reported_worth > 1e300 or reported_earned < 0 or reported_earned > 1e300
    or reported_worth::text in ('NaN','Infinity','-Infinity') or reported_earned::text in ('NaN','Infinity','-Infinity')
    or reported_prestige < 0 or reported_prestige > 1000000 then raise exception 'Invalid save'; end if;
  perform pg_advisory_xact_lock(hashtextextended(who::text, 51281));
  select * into current_save from public.game_saves where user_id = who for update;
  if found and current_save.save_revision <> expected_revision then
    return jsonb_build_object('conflict', true, 'revision', current_save.save_revision,
      'updated_at', current_save.updated_at, 'save_data', current_save.save_data);
  end if;
  if current_save.user_id is null and expected_revision <> 0 then raise exception 'Save revision no longer exists'; end if;
  if current_save.user_id is not null then
    insert into save_private.snapshots(user_id,revision,save_data) values(who,current_save.save_revision,current_save.save_data) on conflict do nothing;
  end if;
  insert into public.game_saves(user_id,save_data,net_worth,total_earned,prestige_count,army_shield_until,updated_at,save_revision)
    values(who,payload,reported_worth,reported_earned,reported_prestige,reported_shield,stamp,expected_revision+1)
    on conflict(user_id) do update set save_data=excluded.save_data,net_worth=excluded.net_worth,
      total_earned=excluded.total_earned,prestige_count=excluded.prestige_count,army_shield_until=excluded.army_shield_until,
      updated_at=excluded.updated_at,save_revision=excluded.save_revision;
  delete from save_private.snapshots where user_id=who and revision < expected_revision-4;
  return jsonb_build_object('conflict',false,'revision',expected_revision+1,'updated_at',stamp);
end;
$$;
create or replace function public.game_save_history()
returns jsonb language sql security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(s) - 'user_id' order by revision desc), '[]'::jsonb)
  from (select revision,created_at,save_data from save_private.snapshots where user_id=auth.uid() order by revision desc limit 5) s;
$$;
revoke insert,update,delete on public.game_saves from public,anon,authenticated;
revoke all on function public.commit_game_save(bigint,jsonb,numeric,numeric,integer,bigint) from public,anon;
revoke all on function public.game_save_history() from public,anon;
grant execute on function public.commit_game_save(bigint,jsonb,numeric,numeric,integer,bigint) to authenticated;
grant execute on function public.game_save_history() to authenticated;
commit;
