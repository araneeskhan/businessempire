-- Read-only check: which game migrations are installed on THIS Supabase project.
-- Paste into the Supabase SQL editor and run. It changes nothing.
-- Any row with installed = false: apply that file (and every file after it in
-- the list, in this order) from the supabase/ folder.
with checks(step, file, installed) as (values
  (1,  'supabase_setup.sql',               to_regclass('public.game_saves') is not null),
  (2,  'comms.sql',                        to_regprocedure('public.list_social_threads()') is not null),
  (3,  'social_hub.sql',                   to_regclass('public.social_friends') is not null),
  (4,  'player_identity.sql',              exists(select 1 from pg_proc where proname = 'ensure_player_identity')),
  (5,  'world.sql',                        to_regclass('world_private.accounts') is not null),
  (6,  'world_operations.sql',             to_regclass('world_private.alliances') is not null),
  (7,  'save_revisions.sql',               exists(select 1 from pg_proc where proname = 'commit_game_save')),
  (8,  'gameplay_analytics.sql',           exists(select 1 from pg_proc where proname = 'record_gameplay_events')),
  (9,  'business_authority.sql',           exists(select 1 from pg_proc where proname = 'business_authority_snapshot')),
  (10, 'alliance_projects.sql',            to_regclass('world_private.alliance_projects') is not null),
  (11, 'alliance_discovery.sql',           to_regclass('world_private.alliance_applications') is not null),
  (12, 'world_triage_safety.sql',          exists(select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'world_private' and proname = 'triage')),
  (13, 'world_public_map.sql',             exists(select 1 from pg_proc where proname = 'world_enroll_self')),
  (14, 'world_march_recall_map.sql',       exists(select 1 from pg_proc where proname = 'record_recall_progress')),
  (15, 'world_commerce.sql',               to_regclass('world_private.commerce_goods') is not null),
  (16, 'world_army_expansion.sql',         to_regclass('world_private.silver_mines') is not null),
  (17, 'business_grandfathering.sql',      exists(select 1 from pg_proc where proname = 'business_grandfather_cloud')),
  (18, 'business_economy.sql',             exists(select 1 from pg_proc where proname = 'business_economy_snapshot')),
  (19, 'world_supply_convoys.sql',         exists(select 1 from pg_proc where proname = 'support_count')),
  (20, 'world_campaign_logistics.sql',     exists(select 1 from pg_proc where proname = 'verified_business_supply')),
  (21, 'world_campaign_dispatch.sql',      exists(select 1 from pg_proc where proname = 'seed_campaign_sites')),
  (22, 'world_campaign_activity.sql',      exists(select 1 from pg_proc where proname = 'world_recall_expedition')),
  (23, 'world_field_resupply.sql',         exists(select 1 from pg_proc where proname = 'world_field_resupply')),
  (24, 'world_field_loot.sql',             to_regclass('world_private.raid_field_loot') is not null),
  (25, 'world_business_funding.sql',       exists(select 1 from pg_proc where proname = 'world_business_funding')),
  (26, 'world_home_transfer.sql',          to_regclass('world_private.home_transfers') is not null),
  (27, 'world_chat.sql',                   to_regclass('world_private.world_chat') is not null),
  (28, 'world_alliance_help.sql',          to_regclass('world_private.alliance_help_requests') is not null),
  (29, 'world_chat_live.sql',              exists(select 1 from pg_proc where proname = 'my_chat_topics')),
  (30, 'world_troops_only.sql',            exists(select 1 from pg_proc where proname = 'world_operations_snapshot'
                                             and pg_get_functiondef(oid) like '%free_objectives%'))
)
select step, file, installed from checks order by step;
