# Google Play submission notes

Every claim below is derived from code in this repo, with the file named. When
the app changes, re-derive rather than trusting this file — a Data Safety form
that disagrees with what the binary does is the single most common cause of a
listing being pulled after it went live.

Run `npm run preflight` first. It fails while anything store-blocking is still
a placeholder, and `npm run build:android:production` runs it in `--ci` mode.

---

## The 12-tester rule

Applies to **personal** developer accounts registered after Nov 2023;
**organization accounts are exempt**. It is a *process* requirement, not a
quality review — 12 testers opted in continuously for 14 days, then apply for
production access. Nothing in this codebase affects whether you clear it.

Two things that actually cause failures here:

- Testers must **stay opted in** for the full 14 days. Someone who installs and
  then leaves the tester group resets that clock.
- The production-access application asks what you learned from testing. Answer
  it with specifics.

Confirm the current tester count in the Play Console — Google has changed it
before (it was 20).

---

## Data Safety form

### Collected and linked to the user

| Data | Where from | Purpose | Notes |
|---|---|---|---|
| Email address | Supabase auth (`src/store/authStore.ts`) | Account management | Optional — guest play needs no account |
| Username | `profiles` table, chosen at signup | Account management, **app functionality** | **Publicly visible** — see below |
| In-game progress | `SAVE_KEYS` in `src/hooks/useCloudSync.ts` → `game_saves.save_data` | App functionality | Only when signed in; guests are local-only |
| Net worth / total earned / prestige count | `game_saves` columns | App functionality | **Publicly visible** via leaderboard |
| Crash logs & diagnostics | Sentry (`src/lib/sentry.ts`) | Crash diagnostics | Only if `EXPO_PUBLIC_SENTRY_DSN` is set; gated on the in-app consent toggle |

### Declare as publicly visible

The `leaderboard` view (`supabase_setup.sql`) is granted to `anon` and exposes
**username, net worth, total earned, prestige count, shield expiry, last
updated** for the top 100 players. Username is a user-chosen display name, so
this must be declared as data that is shared/publicly visible. `save_data`,
email and `user_id` are **not** in the view.

### Not collected

No ads SDK, no analytics SDK, no attribution SDK. `src/lib/analytics.ts` is an
inert stub. Verified against `package.json`: the only third-party runtime
service is Sentry, plus Supabase as the backend.

### Encryption & deletion

- In transit: HTTPS to Supabase and Sentry.
- Deletion: in-app (Settings → Delete Account → `supabase/functions/delete-account`,
  service-role, with `on delete cascade` on `game_saves.user_id` and
  `profiles.id`). Guests get Settings → Erase Local Progress.
- **You must ALSO provide a web-accessible deletion URL in the Console.**
  In-app deletion alone does not satisfy the requirement.

---

## Content rating (IARC)

Answer these honestly. Under-declaring is what gets an app pulled later; a
Teen/Mature rating costs you nothing but reach.

**Present in the app:**

- **Crime as the core theme** — `src/screens/CrimeScreen.tsx`, `src/data/crimes.ts`.
  Committing crimes, heat/wanted levels, being busted, an infamy track.
- **Contraband trading** — `src/data/contraband.ts` explicitly includes
  `Narcotics Shipment`, `Black Market Meds`, `Weapons Cache`,
  `Black Label Spirits`, `Cigarette Crates`. That is drug, weapon, alcohol and
  tobacco reference, all four.
- **Bribery and corruption** — `src/data/corruptOfficials.ts`, bribing officials
  to reduce heat.
- **Money laundering** — `src/screens/LegalScreen.tsx`, front businesses,
  tax evasion, audits.
- **Violence** — `src/data/combat.ts`: troops, casualties, raids on other
  players' empires. Abstract and numeric, no depicted gore.
- **Simulated gambling** — two systems, both real:
  - Daily Spin (`src/data/dailySpin.ts`) is a weighted prize wheel
    (weights 30/25/15/15/7/5/2/1).
  - Hero recruitment (`src/data/heroes.ts`) is a randomized shard pull with
    rare/epic/legendary tiers.

  Both use **in-game currency only — there is no real-money purchase path**, so
  this is simulated gambling, not gambling. Declare it as such.

**Not present:** real-money gambling, user-generated content, user-to-user
messaging, location data, contacts.

---

## Loot boxes

Play requires paid randomized items to disclose their odds. **This app has no
in-app purchases** (verified: no billing library in `package.json`), so the
requirement does not currently bite.

It would apply the moment you sell anything that grants a randomized reward —
including selling currency that feeds the Daily Spin or hero pulls. The odds
already exist as data (`SPIN_SEGMENTS[].weight`, the hero rarity table), so
surfacing them in-app is a display change, not a design one.

---

## Store listing prerequisites outside this repo

- [ ] Hosted `https://` **privacy policy URL** for the Console field. The in-app
      text (`src/data/legalDocs.ts`) does not satisfy it — it is a Console form
      field. Publish the same text at a stable URL.
- [ ] **Account deletion web URL** (see above).
- [ ] `SUPPORT_EMAIL` (`src/data/legalDocs.ts`) must receive mail. Play requires
      a working contact address, and your Privacy Policy directs data-subject
      requests there.
- [ ] `GOVERNING_LAW` must name a real jurisdiction — preflight blocks on this.
- [ ] `EXPO_PUBLIC_SENTRY_DSN` set as an EAS secret, **or** remove the crash
      reporting claim from the Privacy Policy and the Data Safety form. The two
      must agree; preflight blocks on this.
- [ ] Target API level current for the submission window (Expo 54 / RN 0.81 is
      fine as of this writing).

---

## Backend security posture

`supabase_setup.sql` was reviewed:

- RLS is **enabled** on `game_saves` and `profiles`.
- `game_saves` select/insert/update are all scoped `auth.uid() = user_id`.
  Omitting `WITH CHECK` on the update policy is safe — Postgres falls back to
  the `USING` expression, so a row cannot be reassigned to another user.
- No user-level DELETE policy is needed: the delete-account edge function runs
  under the service-role key, and the FK cascade cleans up.
- `profiles` select is scoped to the owner. It was `using (true)`, which let
  anyone holding the anon key (it ships in the client by design) enumerate every
  account's auth UUID and username. Nothing needed that — the client never
  selects `profiles` directly, only the `leaderboard` view and the
  `SECURITY DEFINER` `is_username_taken` RPC, both of which bypass the policy.
- The `leaderboard` view pins `security_invoker = false` explicitly. That is
  load-bearing: it is what lets the public leaderboard read across users, and
  the tightened `profiles` policy now depends on it.

**Re-run `supabase_setup.sql` against your project** and confirm the leaderboard
still populates — that is the one behaviour the policy change could affect.
