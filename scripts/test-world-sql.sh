#!/usr/bin/env bash
# Spins up a throwaway local PostgreSQL 16, installs the whole Supabase schema in
# dependency order, then runs supabase/tests/*.test.sql. Never touches hosted Supabase.
# Usage: scripts/test-world-sql.sh   (needs initdb/pg_ctl/psql 16 on PATH)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; DATA="$(mktemp -d)"; PORT=${PORT:-54329}
export PATH="/usr/lib/postgresql/16/bin:$PATH"
initdb -D "$DATA" -A trust -U postgres >/dev/null
pg_ctl -D "$DATA" -o "-k /tmp -p $PORT" -l "$DATA/log" start >/dev/null; trap 'pg_ctl -D "$DATA" stop -m fast >/dev/null; rm -rf "$DATA"' EXIT
P="psql -h /tmp -p $PORT -U postgres -v ON_ERROR_STOP=1 -q"
$P -c "create database game" >/dev/null; P="$P -d game"
$P -f "$ROOT/supabase/tests/supabase_stubs.sql"
# Order verified on a clean database (Nov 2026).
for f in supabase_setup.sql supabase/comms.sql supabase/social_hub.sql supabase/player_identity.sql \
  supabase/world.sql supabase/world_operations.sql supabase/save_revisions.sql supabase/gameplay_analytics.sql \
  supabase/business_authority.sql supabase/alliance_projects.sql supabase/alliance_discovery.sql supabase/world_triage_safety.sql \
  supabase/world_public_map.sql supabase/world_march_recall_map.sql supabase/world_commerce.sql supabase/world_army_expansion.sql \
  supabase/business_grandfathering.sql supabase/business_economy.sql supabase/business_catalog.sql supabase/world_troop_compatibility.sql \
  supabase/world_expedition_update.sql supabase/world_expedition_speedups.sql supabase/world_expedition_combat.sql \
  supabase/world_expedition_choice.sql supabase/world_army_foundation_update.sql supabase/world_training_cancel.sql \
  supabase/world_supply_convoys.sql supabase/world_campaign_logistics.sql supabase/world_campaign_dispatch.sql \
  supabase/world_campaign_activity.sql supabase/world_field_resupply.sql supabase/world_field_loot.sql \
  supabase/world_business_funding.sql supabase/world_home_transfer.sql supabase/world_chat.sql supabase/world_alliance_help.sql supabase/world_chat_live.sql supabase/world_troops_only.sql; do
  $P -f "$ROOT/$f" >/dev/null 2>"$DATA/err" || { echo "FAILED installing $f"; cat "$DATA/err"; exit 1; }
done
echo "schema installed"
for t in "$ROOT"/supabase/tests/*.test.sql; do $P -f "$t" 2>&1 | grep -E "NOTICE:.*passed|ERROR" ; done
