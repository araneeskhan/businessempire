# Google Play Update Prompts

## Shipping and Future Releases

This feature must first ship in a new Android binary. It cannot add a modal to already-installed binaries that do not contain this code. The release version/build number has not been changed by this implementation.

After players install that first supporting release, later Play releases need no remote switch: the game checks Google Play using the installed Android versionCode and the version available to that specific player. Track access, country/device eligibility, and staged rollout availability stay under Play's control. Already-updated players do not get an update offer. Merely uploading a draft AAB is not enough; an eligible higher-version release must actually be available.

## Behavior

- Release Android builds only. Localhost, Expo Go, development builds, and older native binaries without the module quietly skip automatic checks.
- Check after entering the hydrated game, then on foreground return with a six-hour check throttle. Failed or timed-out checks never gate startup or gameplay.
- Prompts enter the existing game queue after important save/reward/tutorial prompts, and wait while other dialogs or ads occupy the screen.
- Update now requests Google's optional flexible-update consent. Players can keep playing during download. If flexible updates are not allowed but Play reports an update, the action opens the official listing instead.
- A downloaded update offers Save & restart. Device persistence must flush successfully before `completeUpdate()` is called. Failed writes do not trigger a restart; the player can retry or choose Later.
- Later and cancelled Play consent snooze that version for 24 hours. The snooze survives app restarts and does not suppress a different newer release.
- Play installation status is checked on startup/resume, so an already-downloaded update can recover its restart offer after process death. A new installed version no longer qualifies for the old offer.
- All prompt copy is supplied in the game's ten languages. Copy is intentionally generic: Play's native update API does not provide your release-note text. Edit `src/i18n/updateCatalog.ts` to change that messaging; do not label a raw versionCode as a marketing version name.

The feature does not reset a save, replace cloud progress, change game balance, require a Supabase migration, or automatically force-install an update.

## Implementation

`modules/empire-play-updates` is a local Expo module, auto-linked from Expo's standard `./modules` directory. It wraps the official `com.google.android.play:app-update:2.1.0` SDK and exports availability, installed/available version codes, installation status, flexible consent, and completion. It uses the task-based update flow and does not modify MainActivity or global activity-result handling. No extra Android permissions are added.

`src/lib/gameUpdates.ts` owns request deduplication, timeouts, reminder persistence, state transitions, and safe restart. `useGameUpdates` attaches lifecycle/listener cleanup. `GameUpdateModal` uses the existing themed, scrollable Modal3D and game buttons; App.tsx serializes it with other prompts.

## Testing on Google Play

1. Build/install a Play-signed release containing this module with a lower versionCode.
2. Publish an eligible higher-version release or use the documented internal app sharing procedure. Keep application ID and signing identity consistent.
3. Verify only the older version gets the offer. Test Later across restarts and a newer candidate version.
4. Accept flexible download, keep playing, then confirm Save & restart. Reopen and confirm that offer is gone.
5. Test cancellation, no network, low storage, background download, and killing/relaunching after download. A browser mock cannot verify these Play-managed operations.

Primary references: [Google Play update flow](https://developer.android.com/guide/playcore/in-app-updates/kotlin-java), [task-based native API](https://developer.android.com/reference/com/google/android/play/core/appupdate/AppUpdateManager), [internal sharing test procedure](https://developer.android.com/guide/playcore/in-app-updates/test).

## Verification (2026-10-24)

TypeScript, ESLint, and the full Jest suite passed (157 suites / 1,913 tests). Android production JavaScript/Hermes export and Expo native autolinking passed. `:empire-play-updates:compileReleaseKotlin` completed successfully, including compilation against Google's update SDK. This is not a signed AAB build or an end-to-end Google Play test; no Android device was attached. Use the Play testing steps above before production rollout.
