-- Minimal Supabase surface so the migrations run on a plain local PostgreSQL 16.
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema extensions; create schema storage;
create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb,
  created_at timestamptz default now(), is_anonymous boolean default false);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
create function auth.role() returns text language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.role', true),''),'authenticated') $$;
create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
grant usage on schema auth to anon, authenticated;
-- Supabase Realtime (broadcast from the database): enough of realtime.messages,
-- realtime.topic() and realtime.send() for world_chat_live.sql and its RLS policy.
create schema realtime;
create table realtime.messages(id bigint generated always as identity primary key, topic text not null, extension text not null,
  payload jsonb, event text, private boolean default false, inserted_at timestamptz default now());
create function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic', true),'') $$;
create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as $$
  insert into realtime.messages(topic, extension, payload, event, private) values (topic, 'broadcast', payload, event, private) $$;
grant usage on schema realtime to authenticated;
grant select on realtime.messages to authenticated;
