-- Run after world_army_expansion.sql. Keep this transactional: clients enable
-- underpowered dispatch only when the snapshot advertises version 4.
begin;
do $migration$
declare
  command_def text;
  snapshot_def text;
  settlement_def text;
  gate text := 'if power<required_power then raise exception ''More troop power is needed for this mine''; end if;';
  dispatch text := 'update world_private.accounts set troops=world_private.army_add(troops,army,-1),supplies=supplies-cost where user_id=who;';
  version_marker text := '{"army_expansion_version":2}';
  old_outcome text := 'if power<required_power then reward:=0; drops:=''{}''::jsonb; end if;';
  new_outcome text := 'if power<required_power and random()>=greatest(0.05,least(0.95,power::numeric/required_power)) then reward:=0; drops:=''{}''::jsonb; end if;';
begin
  select pg_get_functiondef('public.world_army_command(text,jsonb,uuid)'::regprocedure) into command_def;
  select pg_get_functiondef('public.world_army_snapshot()'::regprocedure) into snapshot_def;
  -- A newer installed combat version already includes this migration; do not
  -- try to downgrade it when a player or operator reruns the setup scripts.
  if position('{"army_expansion_version":4}' in snapshot_def) > 0
     or position('{"army_expansion_version":5}' in snapshot_def) > 0
     or position('{"army_expansion_version":6}' in snapshot_def) > 0
     or position('{"army_expansion_version":7}' in snapshot_def) > 0 then
    return;
  end if;
  if position('{"army_expansion_version":3}' in snapshot_def) > 0 then
    version_marker := '{"army_expansion_version":3}';
    if position(old_outcome in command_def) = 0 then
      raise exception 'Unsupported version 3 expedition command';
    end if;
    command_def := replace(command_def, old_outcome, new_outcome);
  elsif position(gate in command_def) > 0 and position(dispatch in command_def) > 0 then
    command_def := replace(command_def, gate, '-- Underpowered formations may be dispatched at the player''s choice.');
    command_def := replace(command_def, dispatch, new_outcome || E'\n    ' || dispatch);
  else
    raise exception 'Unsupported army schema: apply world_army_expansion.sql first and review later changes';
  end if;
  if position(version_marker in snapshot_def) = 0 then
    raise exception 'Unsupported army snapshot version';
  end if;
  select pg_get_functiondef('world_private.settle_mining(integer)'::regprocedure) into settlement_def;
  if position('if settled_mine.general_id is not null then' in settlement_def) = 0 then
    raise exception 'Unsupported expedition settlement function';
  end if;
  -- No combat experience is awarded for an unsuccessful expedition.
  settlement_def := replace(settlement_def, 'if settled_mine.general_id is not null then',
    'if settled_mine.general_id is not null and settled_mine.silver>0 then');
  snapshot_def := replace(snapshot_def, version_marker, '{"army_expansion_version":4}');
  execute command_def;
  execute settlement_def;
  execute snapshot_def;
end;
$migration$;
commit;
