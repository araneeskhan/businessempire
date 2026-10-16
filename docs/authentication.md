# Account authentication

## Callback contract

- Android: `businessempire://auth/callback`.
- Web preview: the active browser origin followed by `/auth/callback` (currently `http://localhost:8081/auth/callback`).
- Password recovery adds `?type=recovery` so recovery routing is established before the session listener runs.
- Supabase uses PKCE for new flows. Previously issued implicit-token links remain supported.
- Both signup forms use `registerPlayer`, including `emailRedirectTo`; confirmation resends use the same callback.
- Google uses a same-tab redirect on web and `openAuthSessionAsync` on Android. The callback consumer deduplicates browser/listener delivery of one-time codes.
- Failed/cancelled authentication never signs out or wipes the local game save. Existing cloud-save conflict handling still applies after sign-in.

## Supabase URL configuration

On October 15, 2026, the owner approved correcting the connected project's fallback from `http://localhost:3000` to `businessempire://auth/callback` and saving these exact allowed URLs:

```text
businessempire://auth/callback
businessempire://auth/callback?type=recovery
http://localhost:8081/auth/callback
http://localhost:8081/auth/callback?type=recovery
```

The dashboard rejected a legacy triple-slash URL as invalid; it was not saved. Current code generates the accepted double-slash native callback. Do not replace this list with a broad wildcard. A different preview origin/port must be explicitly allowed before testing it.

The public auth settings reported Google and email enabled, signup enabled, and email confirmation required. The public Google authorization endpoint reached Google's sign-in page. Those checks do not establish successful account consent, email delivery, code exchange, or Android app return.

## Verification

Run TypeScript and Jest. Auth-specific tests are in `authFlow.test.ts`, `authLink.test.ts`, `authRedirect.test.ts`, `authStore.test.ts`, and `Authentication.test.ts`.

Before release, complete a real Google sign-in on an Android build and on the allowed web preview. Also verify a new email signup, newest confirmation link, confirmation resend, invalid password, cancellation, and password recovery. Confirmation/recovery links using PKCE must return to the device and app/browser that initiated the request. Never paste passwords, codes, or token-bearing callback URLs into bug reports.

Code changes require a new Android build to reach Google Play installations; dashboard redirect corrections take effect server-side.
