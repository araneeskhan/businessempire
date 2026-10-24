# Business Empire 1.0.10 (12)

## Release Notes

- Improved 3D compatibility, rendering recovery, and navigation fallback.
- Removed blocking screen-transition loaders and intrusive dialog scrollbars.
- Refined button focus styling for pointer and keyboard use.
- Building taps open destinations or full management details directly, without the extra preview-and-Open step.
- Added optional Google Play update prompts for future releases.
- Enabled the Android notification permission flow for game reminders after startup dialogs, while preserving player opt-outs.
- Fixed reminder channel routing and contained notification permission errors.

## Notifications

Game reminders are enabled by default for new saves. Existing disabled preferences remain disabled. Android permission is still required: the game asks once when permission is undecided, after other startup prompts. Denied permission is not repeatedly requested; players can enable it explicitly in Settings. Alerts are scheduled on-device when the app is backgrounded, not delivered by a remote server.

Remote push broadcasts are NOT enabled by this release. This checkout has no Firebase `google-services.json`, FCM credential configuration, device-token registration, or push delivery backend. Do not advertise remote announcements or real-time attack alerts as working. Completing that feature requires a Firebase Android app for `com.businessempire.app`, its public client configuration, private FCM v1 credentials stored in EAS/server infrastructure (never in the app), and an authenticated token registry and sender. See https://docs.expo.dev/push-notifications/fcm-credentials/.

## Production AAB (PowerShell)

```powershell
cd F:\Projects\BusinessEmpire
node scripts/preflight.mjs --ci
npx eas-cli build --platform android --profile production
```

Only run the build after preflight succeeds. The production profile generates an AAB with version 1.0.10 / versionCode 12 and LevelPlay test mode disabled. EAS may ask you to log in and commit intended changes because `requireCommit` is enabled. Review the changes before committing. Reuse the existing Android signing credentials; do not generate a replacement upload key for this update.

Download the finished AAB using the link printed by EAS, then upload it to the existing Google Play application. No build or publication is triggered by preparing this release. Build 12 must be higher than every versionCode already uploaded to Play; the repository cannot prove Play's latest uploaded code.

## Verification

- Expo resolves version 1.0.10 / versionCode 12, POST_NOTIFICATIONS, and ad test-suite mode disabled.
- npm package/lockfile, EAS production build number, and native Android metadata agree.
- TypeScript, changed-file ESLint, and strict release preflight passed.
- Final full regression run: 158 suites / 1,932 tests passed.
- Notification permission/channel coverage: 10 tests passed. Direct building navigation: 36 tests passed across five suites, including every hub district, fleet, factory, warehouse, and project entry.
- No AAB was built, no release was submitted, and no phone notification or remote-push delivery was tested.
