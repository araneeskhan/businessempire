-- Apply after world_campaign_logistics.sql (and the alliance updates). Re-runnable.
-- Owner decision (Dec 2026): sending troops costs troops only. Raids, duels and
-- expeditions were already free (world_campaign_dispatch.sql, world_field_loot.sql);
-- this removes the last supply charge, on alliance objective reinforcements, and
-- advertises free_objectives:true so the client stops quoting a cost.
begin;

do $troops_only$
declare
  definition text;
  old_cost constant text := 'supply_cost:=greatest(5,ceil(total*(1-0.05*a.logistics_level))::integer);';
  new_cost constant text := 'supply_cost:=0; -- troops_only_objective';
  old_return constant text := '''objectives'',objectives)';
  new_return constant text := '''objectives'',objectives,''free_objectives'',true)';
begin
  definition:=pg_get_functiondef('public.world_operations_command(text,jsonb,uuid)'::regprocedure);
  if position('troops_only_objective' in definition)=0 then
    if position(old_cost in definition)=0 then raise exception 'Unsupported objective pricing'; end if;
    execute replace(definition,old_cost,new_cost);
  end if;
  definition:=pg_get_functiondef('public.world_operations_snapshot()'::regprocedure);
  if position('free_objectives' in definition)=0 then
    if position(old_return in definition)=0 then raise exception 'Unsupported operations snapshot'; end if;
    execute replace(definition,old_return,new_return);
  end if;
end;
$troops_only$;

commit;
