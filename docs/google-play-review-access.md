# Google Play review access

## What the rejection means

The version-code-7 notice identifies missing reviewer access. It is not resolved
by making the account prompt dismissible alone: cloud sync, player discovery,
friends, messaging, and the verified World Army still require an account.

Google requires reusable, continuously valid, location-independent credentials
and English instructions that give reviewers access to all restricted features.
Do not declare the entire app unrestricted while these features require login.

Sources: [Prepare your app for review, App access](https://support.google.com/googleplay/android-developer/answer/9859455#app_access)
and [Requirements for providing sign-in details](https://support.google.com/googleplay/android-developer/answer/15748846).

## Prepare a normal review account

1. Create a dedicated email/password player account through the normal signup
   flow and finish email confirmation before submitting it. Alternatively, create
   a confirmed user in Supabase Authentication, with the same profile setup as
   normal players. Do not disable confirmation for all users.
2. Give the account an English player name and verify its profile and player ID
   appear normally. Sign-in uses the registered **email address**, not this name
   or the player ID.
3. Keep the account active without an expiry, region restriction, or dependence
   on a personal Google login. Review access must not depend on receiving an OTP
   or an email confirmation link each time.
4. Ensure the account can reach the features being reviewed, including any
   progression-gated features. Prepare legitimate demo progress if necessary;
   do not require reviewers to make purchases or grind to reach those features.
5. Try the credentials on the exact submitted Android build from a fresh install.
   Confirm sign-in, returning to the game, and access to restricted features.

Use a regular player account, not a Supabase administrator. Never put its password
in source code, SQL migrations, screenshots, or this document. Keep RLS and normal
server validation enabled; no review-only authentication bypass is needed.

## Enter details in Play Console

1. Open this app's [Sign-in details / App access](https://play.google.com/console/u/0/developers/8777002473676456096/app/4975200612429109577/app-content/testing-credentials).
2. Select the option indicating some functionality is restricted. Add an access
   instruction named `Business Empire email/password review account`.
3. Enter the **actual registered email** in the username/email field and the
   **actual password** in the password field. Do not submit placeholder values.
4. Add English navigation instructions matching the binary being submitted.
5. Save, then open [Publishing overview](https://play.google.com/console/u/0/developers/8777002473676456096/app/4975200612429109577/publishing)
   and send the changes for review.

Google's [publishing guide](https://support.google.com/googleplay/android-developer/answer/9859654)
describes sending saved changes for review. Saving credentials alone is not the
same as submitting the changes.

## English navigation instructions

The following text matches the updated source. Use it only after confirming the
same labels and routes are present in the submitted build:

```text
Use the email and password supplied in the access fields to sign in. The player
name and player ID are not login credentials. Do not create a new account and do
not use Google sign-in.

If introductory screens appear, complete the introduction to reach the game.
Dismiss any welcome or reward dialogs using their on-screen controls.

If the Link Account / Save to Cloud dialog is shown, tap Sign In. Otherwise,
open the Dashboard, tap the profile portrait at the top, select Account, and tap
Sign In. If an authentication screen is already open, select the Sign In tab.

Enter the provided email address and password, then tap Sign In. After login,
the game returns to the empire. Cloud and multiplayer features require this
signed-in account; Continue as Guest only opens local gameplay.
```

Only state that no OTP, email confirmation, payment, or other extra step is
required after verifying that this is true for the review account. Document any
remaining access steps explicitly, including how to reach progression-gated
content. Supply every additional resource needed for review in Play Console.

## Source fixes versus the rejected build

The updated source pins `Sign In` above the Link Account form and
`Continue as Guest` below it. Authentication keeps its submit action above the
keyboard and hides the guest/back action while typing. Opening or cancelling
sign-in preserves guest saves.
Late guest restoration cannot replace a completed login, and startup handles
failed storage/session reads.

These source changes do not modify the already-uploaded version-code-7 AAB. If
that build already has a working sign-in route, correcting the Console access
details may be sufficient for this rejection. If its route is missing or broken,
upload a new production AAB containing the fixes and update the instructions to
match it.

This project uses local Android versioning: `app.config.ts` reads `BUILD_NUMBER`
and defaults to `8`; the production profile in `eas.json` also sets `8`. The
user-facing release version is `1.0.6`. A new upload must use a code above
**every previously uploaded version code**, not just the rejected one. If `8`
has already been uploaded, increase both the production profile's `BUILD_NUMBER`
and the app config fallback before building.

The separately prepared review-account credentials are stored outside this
repository. Live login, profile setup, and access to restricted content have not
been confirmed. Verify those before submitting the credentials; do not assume
that an account-creation step grants access to every progression-gated feature.
No Android release has been built, uploaded, or submitted by these release
metadata changes. Google decides approval after review; providing access does
not guarantee that no other policy issues exist.
