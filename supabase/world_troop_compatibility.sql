-- Compatibility foundation only: this does not enable new troop types.
-- Preserve extra fields on a stored stack when a legacy four-type command
-- adds or removes troops. Unknown keys supplied by a command are not granted.
begin;
do $$
begin
  if to_regprocedure('world_private.army_add(jsonb,jsonb,integer)') is null then
    raise exception 'Install the current world military schema first';
  end if;
end;
$$;
create or replace function world_private.army_add(a jsonb, b jsonb, sign integer default 1)
returns jsonb language sql immutable set search_path = '' as $$
  select (coalesce(a,'{}'::jsonb) - array['infantry','armor','artillery','spy']) ||
    jsonb_object_agg(k, coalesce((a->>k)::integer,0) + sign*coalesce((b->>k)::integer,0))
  from unnest(array['infantry','armor','artillery','spy']) as units(k);
$$;
-- Legacy reserve requests specify only the original four units. Keep any
-- future reserve keys rather than replacing the whole server-owned object.
do $migration$
declare
  definition text;
  old_line text := 'update world_private.accounts set defense_reserve=army where user_id=who;';
  new_line text := 'update world_private.accounts set defense_reserve=(coalesce(defense_reserve,''{}''::jsonb)-array[''infantry'',''armor'',''artillery'',''spy''])||army where user_id=who;';
begin
  if to_regprocedure('world_private.world_command(text,jsonb,uuid)') is null then
    raise exception 'Install the army expansion before troop compatibility';
  end if;
  select pg_get_functiondef('world_private.world_command(text,jsonb,uuid)'::regprocedure) into definition;
  if position(new_line in definition)>0 then return; end if;
  if position(old_line in definition)=0 then raise exception 'Unsupported reserve command; no changes were applied'; end if;
  execute replace(definition,old_line,new_line);
end;
$migration$;
commit;
