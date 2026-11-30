-- Apply after world_operations.sql (needs alliances, members and World jobs).
--
-- Phase D, step 2: ALLIANCE HELP. A member asks the alliance to help with one of
-- their own running World jobs (training, healing or construction). Each other
-- member may tap Help once on that request; every help takes time off the job.
--
-- Rules (asserted in supabase/tests/world_alliance_help.test.sql):
--  · Only the job's owner can ask, only while it is running, and only once per job.
--  · Only a CURRENT member of the owner's CURRENT alliance can help, never the owner,
--    and only once per request. A player who leaves takes their requests with them.
--  · Each help removes the larger of 30 seconds or 2% of the job's length when it was
--    asked, never past "now". A request takes at most 10 helps, so help can shorten a
--    job by at most 20% (or 5 minutes for a short job). Nothing else changes: no
--    credits, no troops, no reward for the helper. Help buys TIME, never resources.
--  · Clients never touch the tables; only these functions.
begin;

create table if not exists world_private.alliance_help_requests (
  job_id uuid primary key references world_private.jobs(id) on delete cascade,
  owner_id uuid not null references world_private.accounts(user_id) on delete cascade,
  alliance_id uuid not null references world_private.alliances(id) on delete cascade,
  base_seconds integer not null check (base_seconds > 0),
  helps integer not null default 0 check (helps between 0 and 10),
  created_at timestamptz not null default now()
);
create index if not exists alliance_help_open on world_private.alliance_help_requests(alliance_id, created_at desc);

create table if not exists world_private.alliance_helps (
  job_id uuid not null references world_private.alliance_help_requests(job_id) on delete cascade,
  helper_id uuid not null references world_private.accounts(user_id) on delete cascade,
  seconds integer not null,
  created_at timestamptz not null default now(),
  primary key (job_id, helper_id)
);

alter table world_private.alliance_help_requests enable row level security;
alter table world_private.alliance_helps enable row level security;
revoke all on world_private.alliance_help_requests, world_private.alliance_helps from public, anon, authenticated;

-- One help's worth of time for a job that was `base_seconds` long when asked.
create or replace function world_private.help_seconds(base_seconds integer)
returns integer language sql immutable set search_path='' as $$
  select greatest(30, ceil(greatest(base_seconds,0) * 0.02))::integer;
$$;

create or replace function public.alliance_help_ask(job_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid := auth.uid();
  j world_private.jobs;
  m world_private.alliance_members;
  existing world_private.alliance_help_requests;
begin
  if who is null then raise exception 'Sign in first'; end if;
  select * into m from world_private.alliance_members where user_id=who;
  if not found then raise exception 'Join an alliance to ask for help'; end if;
  select * into j from world_private.jobs where id=alliance_help_ask.job_id for update;
  if not found or j.owner_id<>who then raise exception 'Choose one of your own jobs'; end if;
  if j.kind not in ('train','heal','upgrade') or j.status<>'outbound' or j.due_at<=now() then
    raise exception 'Only running training, healing or construction can get help';
  end if;
  select * into existing from world_private.alliance_help_requests r where r.job_id=j.id;
  if found then return jsonb_build_object('job_id', j.id, 'helps', existing.helps, 'asked', false); end if;
  insert into world_private.alliance_help_requests(job_id, owner_id, alliance_id, base_seconds)
    values (j.id, who, m.alliance_id, greatest(1, ceil(extract(epoch from j.due_at - j.started_at))::integer));
  return jsonb_build_object('job_id', j.id, 'helps', 0, 'asked', true);
end;
$$;

create or replace function public.alliance_help_give(job_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid := auth.uid();
  r world_private.alliance_help_requests;
  j world_private.jobs;
  mine world_private.alliance_members;
  theirs world_private.alliance_members;
  cut integer;
begin
  if who is null then raise exception 'Sign in first'; end if;
  select * into mine from world_private.alliance_members where user_id=who;
  if not found then raise exception 'Join an alliance to help'; end if;
  select * into r from world_private.alliance_help_requests q where q.job_id=alliance_help_give.job_id for update;
  if not found then raise exception 'This request has closed'; end if;
  if r.owner_id=who then raise exception 'You cannot help your own job'; end if;
  select * into theirs from world_private.alliance_members where user_id=r.owner_id;
  if not found or theirs.alliance_id<>mine.alliance_id or r.alliance_id<>mine.alliance_id then
    raise exception 'This request has closed';
  end if;
  if exists (select 1 from world_private.alliance_helps h where h.job_id=r.job_id and h.helper_id=who) then
    return jsonb_build_object('job_id', r.job_id, 'helps', r.helps, 'helped', false);
  end if;
  if r.helps >= 10 then raise exception 'This request already has all the help it can take'; end if;
  select * into j from world_private.jobs where id=r.job_id for update;
  if not found or j.status<>'outbound' or j.due_at<=now() then raise exception 'This request has closed'; end if;
  cut := least(world_private.help_seconds(r.base_seconds), greatest(0, ceil(extract(epoch from j.due_at - now()))::integer));
  update world_private.jobs set due_at=greatest(now(), due_at - make_interval(secs=>cut)) where id=j.id;
  update world_private.alliance_help_requests q set helps=q.helps+1 where q.job_id=r.job_id;
  insert into world_private.alliance_helps(job_id, helper_id, seconds) values (r.job_id, who, cut);
  return jsonb_build_object('job_id', r.job_id, 'helps', r.helps + 1, 'helped', true, 'seconds', cut);
end;
$$;

-- Open requests in the caller's alliance (their own and everyone else's).
create or replace function public.alliance_help_list()
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid := auth.uid();
  m world_private.alliance_members;
  feed jsonb;
begin
  if who is null then raise exception 'Sign in first'; end if;
  select * into m from world_private.alliance_members where user_id=who;
  if not found then return jsonb_build_object('server_now', now(), 'requests', '[]'::jsonb); end if;
  select coalesce(jsonb_agg(x order by x.due_at), '[]'::jsonb) into feed from (
    select r.job_id, j.kind, j.unit, j.count, j.upgrade_key, j.due_at, r.helps, r.base_seconds,
      world_private.help_seconds(r.base_seconds) as help_seconds,
      coalesce(p.username, 'Player') as owner, (r.owner_id=who) as mine,
      exists (select 1 from world_private.alliance_helps h where h.job_id=r.job_id and h.helper_id=who) as helped
    from world_private.alliance_help_requests r
    join world_private.jobs j on j.id=r.job_id
    join world_private.alliance_members om on om.user_id=r.owner_id and om.alliance_id=m.alliance_id
    left join public.profiles p on p.id=r.owner_id
    where r.alliance_id=m.alliance_id and j.status='outbound' and j.due_at>now()
    order by j.due_at limit 50
  ) x;
  return jsonb_build_object('server_now', now(), 'requests', feed);
end;
$$;

revoke all on function world_private.help_seconds(integer) from public, anon, authenticated;
revoke all on function public.alliance_help_ask(uuid), public.alliance_help_give(uuid), public.alliance_help_list() from public, anon, authenticated;
grant execute on function public.alliance_help_ask(uuid), public.alliance_help_give(uuid), public.alliance_help_list() to authenticated;

commit;
