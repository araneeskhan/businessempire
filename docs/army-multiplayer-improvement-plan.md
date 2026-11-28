# Army and multiplayer improvement plan

1. Preserve the existing server-authoritative army, command idempotency and saved progress; verify migrations and scheduler before release.
2. Make alliances discoverable with server-validated applications, officer review, capacity and block checks, while keeping invitations.
3. Make power, recruitment, battle and alliance contribution information clear and consistent with the server.
4. Improve social communication and notification delivery, with membership-scoped authorization, reconnect handling and moderation.
5. Add meaningful alliance progression and ally defense only with server-owned effects, troop conservation and tested leave/return behavior.
6. Complete the separately staged business economy before using property or fleet ownership to fund competitive supplies.
7. Test migrations in disposable PostgreSQL, client behavior, retries, concurrent actions, old saves and mobile devices. Roll out database and app changes together after staging verification.

Progress: alliance discovery, applications and a combined-power display are implemented locally in `alliance_discovery.sql` and the Alliance screen. Existing invitation flows remain available. The new migration must be deployed separately after `world_operations.sql`; the client handles a missing RPC. This document is a plan, not a claim that later modules or production deployment are complete.
