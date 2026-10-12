# LevelPlay integration

Business Empire uses the official React Native LevelPlay SDK on Android.
The mediation SDK supplies ironSource Ads; the Expo config plugin adds the
Unity Ads adapter. No AdMob adapter or direct Unity Expo bridge is included.

## Public configuration

| Setting | Value |
| --- | --- |
| Android package | `com.businessempire.app` |
| LevelPlay App Key | `28a344a05` |
| Rewarded ad unit | `c1gnfhsikpiun9v1` |
| Interstitial ad unit | `86eqzyekpknw2ol1` |
| Banner ad unit | `8mzbtr69byg88etf` |
| React Native plugin | `unity-levelplay-mediation` 9.3.0 |
| Native LevelPlay SDK | 9.6.1 (from the plugin) |
| Unity Ads adapter / SDK | 5.14.0 / 4.21.0 |

The App Key and ad unit IDs are public client configuration. Stats API keys,
organization credentials and service-account secrets belong ONLY in dashboards
or secure server-side tooling. They are not used by the app.

In LevelPlay's Unity Ads bidding instances, the network Game ID is `800392384`
and network placements are `BP_Rewarded_Android`, `BP_Interstitial_Android` and
`BP_Banner_Android`. These are not LevelPlay ad unit IDs or placement names to
pass to `showAd()`. The app uses LevelPlay's default placement.

## Behavior and privacy

- One full-screen lock covers all reward and natural-break ad entry points.
- Only the SDK's rewarded callback authorizes a coin or boost grant. Duplicate
  callbacks are ignored. Interstitials never pay rewarded benefits.
- The reward callback can occur before or after close. The UI waits 1.5 seconds
  after an unconfirmed close, then unlocks without spending an allowance. The
  attempt's listener remains for up to two minutes for delayed confirmation.
  Confirmed rewards are applied once, only to the save that started the request.
  This is an in-memory client callback, not durable or server-verified proof.
- Initialization/loading/display-start failures time out after 20 seconds.
  Displayed ads are not timed out while watched or while visiting an advertiser.
  Backgrounded loading requests do not automatically open a full-screen ad.
- Level-up rewards are paid before interstitials, with one interstitial attempt
  at most per three minutes.
- The 320x50 shop banner is isolated from buttons, disappears during full-screen
  ads, and is destroyed when hidden, failed or backgrounded.
- Browsers and Expo Go use labelled simulation only in development. An unlinked
  release build reports unavailable; it never pays simulated ad rewards.
- Before initialization, GDPR consent is denied and the CCPA opt-out is set.
  The Unity adapter receives its documented non-behavioral signal through
  `UnityAds_coppa`. This is not a declaration that every user is a child. The app
  does not provide names, emails, empire details or balances to the SDK.
  Analytics consent remains separate. Restrictive flags do not eliminate SDK
  technical data collection or replace a privacy/legal review.

## Native builds and device checks

Adding a native SDK requires a NEW APK/AAB, not a Metro reload or OTA update.
From the repository directory:

```powershell
npm install
npx eas-cli build -p android --profile preview
```

Development/preview profiles enable the LevelPlay diagnostic suite through
`LEVELPLAY_TEST_SUITE=true`. Settings > Gold Coins > Ad diagnostics opens it.
This setting does NOT turn ordinary ad requests into test ads. Add your Android
device under LevelPlay > Setup > Test devices and follow the network's test
device controls before testing. Never click live ads to test the integration.

On a phone, check rewarded completion, early close, no fill/offline, leaving and
returning during playback, account switching, repeated button taps, a level-up
claim, and banner spacing/refresh. Confirm both configured networks appear in
the test suite and each ad unit's All Countries group includes the intended
bidders. Dashboard setup alone does not prove SDK delivery or guarantee fill.

After device verification:

```powershell
npx eas-cli build -p android --profile production
```

The production profile disables diagnostics. Before building, increase
`BUILD_NUMBER` in `eas.json` and the local fallback in `app.config.ts` if Play
already has version code 9. Preserve the existing upload signing key.

Complete accurate company/payment information in the dashboards. Publish the
regenerated privacy page to the existing policy host, and update Play's Ads,
Advertising ID and Data Safety declarations to match the actual SDKs. Generating
local legal pages does not publish them. Any later added ad network needs its
adapter, dashboard setup, privacy disclosure and a new device test.

No build is uploaded or app released by this migration. Server-to-server reward
verification is not implemented; add a secured, deduplicated backend callback
before relying on client rewards for ranked or real-money benefits.

## Local validation (October 11, 2026)

- 96 focused tests passed: SDK initialization/privacy, plugin idempotence,
  rewards and daily caps, delayed/deduplicated callbacks, account-safe boosts,
  banner sizing, backgrounding and cleanup.
- TypeScript passed. Web and Android production JavaScript exports passed.
- Expo Android prebuild passed; official LevelPlay autolinking is present and
  the retired direct Expo module is absent.
- Native LevelPlay Kotlin compilation and Android AAR compatibility checks
  passed. App Kotlin compilation and merged manifest generation passed.
- The merged debug manifest contains Advertising ID/network permissions, but
  no AdMob application metadata, microphone or fine-location permission.

These checks do not establish live ad fill, payout eligibility or correctness
on a physical device. No preview APK, production AAB, dashboard changes or
hosted privacy pages were uploaded by this migration. Device testing remains
required before release.

## Windows local build note

This machine's Command Prompt AutoRun prints a `doskey` command into Gradle
autolinking JSON. Local validation may need `/d` for Expo's ignored autolinking
dependency shell invocation. That machine-specific workaround is not shipped
to Linux EAS workers; keeping AutoRun silent resolves it at its source.

## References

- [Official React Native integration](https://docs.unity.com/en-us/grow/levelplay/sdk/react/plugin-integration)
- [Rewarded lifecycle](https://docs.unity.com/en-us/grow/levelplay/sdk/react/rewarded-ads-integration)
- [Privacy settings](https://docs.unity.com/en-us/grow/levelplay/sdk/react/regulation-advanced-settings)
- [Unity adapter changelog](https://github.com/ironsource-mobile/levelplay-android-adapters/blob/master/Adapters/UnityAds/CHANGELOG.md)
