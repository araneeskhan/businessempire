# Expedition combat rollout

The client uses the server's `army_expansion_version` as a capability flag.
Apply migrations to a disposable copy of the existing world schema first, then
apply `supabase/world_army_foundation_update.sql` to the intended Supabase project.
This combines the expedition updates and troop-compatibility foundation in one transaction:

1. `supabase/world_expedition_choice.sql` (requires the installed army expansion).
2. `supabase/world_expedition_combat.sql`.
3. `supabase/world_expedition_speedups.sql`.
4. `supabase/world_troop_compatibility.sql`.
5. `supabase/world_training_cancel.sql`.

The combined migration checks the installed function definitions and can be rerun.
The compatibility step preserves unknown stored troop and reserve fields when a
legacy four-unit command runs. It does not enable or implement new troop types.
Version 5 keeps existing expeditions' original outcomes. New failed expeditions
lose 15% of each sent troop type, rounded up; the existing hospital triage admits
some casualties into available beds as wounded. Troops and casualties settle once on return.
Player raid opt-in, shields and protection of substantially weaker opponents remain.
New formations use the slowest troop's relative speed. Existing marches are unchanged.
Version 6 lets a speed-up shorten the current expedition phase; subsequent
phases keep their duration. PvP marches cannot be accelerated with these items.
Version 7 allows unfinished training to be cancelled, refunding at most 50%
of the batch's paid credits subject to treasury space. A completed batch is
never refunded; command retries cannot duplicate the refund.

Run `node scripts/test-expedition-combat.mjs` to test migrations against an isolated
in-memory PostgreSQL database. Reapplying older foundational migrations afterward
can replace newer functions; rerun both migrations in the order above if doing so.
