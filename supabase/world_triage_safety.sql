-- Safe for installations that already ran the army foundation update.
-- Missing casualty keys represent zero, never an available hospital bed.
begin;
do $$
begin
  if to_regprocedure('world_private.triage(jsonb,integer)') is null then
    raise exception 'Install the world military schema before the triage safety update';
  end if;
end;
$$;
create or replace function world_private.triage(casualties jsonb, free_beds integer)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  result jsonb := '{"infantry":0,"armor":0,"artillery":0,"spy":0}'::jsonb;
  unit text;
  admitted integer;
  remaining integer := greatest(0, coalesce(free_beds, 0));
  available integer;
begin
  foreach unit in array array['armor','artillery','infantry','spy'] loop
    available := greatest(0, coalesce((casualties->>unit)::integer, 0));
    admitted := least(remaining, floor(available * 0.7)::integer);
    result := jsonb_set(result, array[unit], to_jsonb(admitted));
    remaining := remaining - admitted;
  end loop;
  return result;
end;
$$;
commit;
