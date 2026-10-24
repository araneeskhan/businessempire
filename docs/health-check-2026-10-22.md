# Business Empire Health Check

Date: 2026-10-22. Release inspected: 1.0.9 / Android versionCode 11.

## Scope and Confidence

The read-only Phase 1 findings were delivered in chat before implementation. This document preserves that audit, the targeted fixes, and verification limits. Audit line numbers below describe the pre-fix source; the implementation references describe the resulting source.

Existing unrelated work was preserved. No game economy constants, balance tables, reward rates, release version, backend schema, or live accounts were intentionally changed. Fixing resume settlement and preventing cross-save field inheritance necessarily corrects previously wrong behavior.

This is not a claim that every possible bug has been eliminated. Automated tests, source inspection, and a web smoke test cannot prove an Android native ANR is resolved. There was no attached Android device, and no release APK/AAB was installed or published during this check.

## Phase 1: Audit Findings

### 1. Freezes and ANRs

| Reference before fix | Severity | Finding and reason | Outcome |
| --- | --- | --- | --- |
| `src/store/gameStore.ts:267`; `src/store/throttledStorage.ts:32` | freeze | Zustand JSON serialization happened before the disk-write throttle. Every store mutation could stringify the entire save, including many mutations in one game tick. Delaying disk writes did not eliminate this JS work. | Fixed: coalesce snapshots before serialization. |
| `src/components/ui3d/Bar3D.tsx:57` | freeze | Default bars allocated Reanimated shared values and native animated styles and retargeted animations as tick-driven values changed. Repeated bars increased native UI-prop update pressure, including retained screens. | Fixed: default bars are static RN views; animation is explicit opt-in. |
| `src/components/ui/Shimmer.tsx:22`; `src/components/LevelUpModal.tsx:133` | freeze | Infinite repeat animations lacked complete cancellation/activity handling. Hidden/background effects could continue submitting updates. | Fixed: cancellation, activity and reduced-motion gating. |
| `src/components/town/TownScene.tsx:37` | freeze | A native GL context arriving after blur/background could start an off-screen render loop. | Fixed: late callbacks consult current scene activity. |
| `App.tsx:269,354` | freeze | A rejected font load never opened the font launch gate, leaving the startup screen indefinitely. Found in the final startup pass. | Fixed: font errors allow fallback-font startup. |

**Sentry interpretation:** `NativeProxy.synchronouslyUpdateUIProps` with `JavaOnlyArray.pushMap` / `ArrayList.grow` is consistent with native UI update/batch pressure. It does not by itself identify the triggering component. The confirmed animation fan-out and serialization issues were addressed; neither is claimed as a proven explanation for that exact recorded ANR without a reproduction trace.

**Reanimated inventory reviewed:** `FloatingNumbersContext`, `LivingCityScene`, `EmpireCity`, `LevelUpModal`, `TabBar3D`, `ConfirmDialog`, `CoachmarkOverlay`, `IconBtn3D`, `Btn3D`, `Surface3D`, `Bar3D`, `Modal3D`, `ScreenTransition`, and `Shimmer`. Infinite Reanimated repeats occur in Living City traffic, the level-up sunburst, and shimmer. Living City already gated its loop by focus/foreground/reduced motion. Press/enter/exit animations are event-driven rather than a reason to remove all animation. Finite shared-value cleanup was strengthened for buttons, floating numbers, and coin pop effects. No speculative Reanimated feature flags were enabled.

### 2. Crashes and Number Safety

| Reference before fix | Severity | Finding and reason | Outcome |
| --- | --- | --- | --- |
| `src/store/saveMigration.ts:949` | crash | Empty first-install storage could pass undefined into the normalization path and then `hasOwnProperty.call`. | Fixed: absent save normalizes safely against initial defaults. |
| `src/store/saveMigration.ts:878-895` | crash | Container-only checks accepted malformed nested properties, fleet entries, stock histories, training/healing rows, and other core entities. Tick/render code assumed valid fields. | Fixed for core entities: fail closed before starting the game rather than accepting a ticking crash or silently deleting entities. |
| `src/lib/num.ts:31,66` | wrong behavior | Number projections could return NaN/Infinity, and invalid Decimal payloads could enter save restoration. These values contaminate prices, sorting, rendering, and subsequent calculations. | Fixed: bounded finite number projections and finite Decimal validation; valid scientific-notation balances beyond JS number range remain Decimal values. |
| `src/store/saveMigration.ts:963` (final pass) | wrong behavior | Explicitly null/invalid wallets could be replaced with starter cash. Missing a wallet and corrupting a wallet are different cases. | Fixed: explicit corrupt wallets require recovery; genuine missing fields still use defaults. |

Nested validation is not a complete runtime schema for every historical optional field. Unsupported/corrupt core data is quarantined, not magically reconstructed. No blanket wallet cap was added to Decimal game balances.

### 3. Async Errors

| Reference before fix | Severity | Finding and reason | Outcome |
| --- | --- | --- | --- |
| `src/store/throttledStorage.ts:49` | wrong behavior | A storage write rejection could escape a fire-and-forget Zustand persistence call. A failed disk operation should remain pending for retry rather than create an unhandled rejection. | Fixed: persistence catches/logs write errors, retains the pending snapshot, and flush still exposes errors to callers. |
| `src/hooks/useCloudSync.ts:243` | wrong behavior | Leaderboard rank fetch could reject without a local catch. | Fixed: invalid input and request failure return unavailable rank. |
| `src/components/ErrorBoundary.tsx:129` | minor | Clipboard feedback timeout could outlive the error-boundary component or overlap a new copy attempt. | Fixed: timer stored, replaced, and cancelled on unmount. |
| `App.tsx` onboarding completion | wrong behavior | An onboarding-storage failure could reject from a UI callback without actionable feedback. | Fixed: catch and notify; do not advance an unsaved setup. |
| `src/components/CommsModal.tsx` message refresh | wrong behavior | An old message refresh could update threads after a newer request while awaiting the read acknowledgement. | Fixed: recheck generation before the final update. |
| `src/components/LocalSaveFailure.tsx` retry | minor | Successful rehydration unmounts the recovery view before its async cleanup can run. | Fixed: guard retry feedback state after unmount. |

### 4. State, Timers, and Offline Progress

| Reference before fix | Severity | Finding and reason | Outcome |
| --- | --- | --- | --- |
| `src/hooks/useOfflineEarnings.ts:23` | wrong behavior | Offline settlement only ran once at mount. Returning from background in the same process could bypass the intended offline path. | Fixed: settle on a real foreground return and after loading a different save. |
| `src/hooks/useGameLoop.ts:117,240` | wrong behavior | The loop assumed foreground initially; consecutive inactive/background notifications could both record a departure tick and move the offline boundary. | Fixed: use actual AppState, stop once per departure, guard duplicate intervals. |
| `src/context/ClockContext.tsx:39` | wrong behavior | The first subscriber after an idle period could see stale time; subscribed clocks continued in the app background. | Fixed: refresh on subscribe/resume, stop background timer, remove final subscriber's AppState listener. |

The offline income cap, efficiency, and gameplay tick cadence are unchanged. Settlement uses a last-tick boundary to prevent duplicate return credit, and ignores negative elapsed time. Device-local progress is not a secure anti-clock-cheat authority; server-authoritative systems must continue validating their own timestamps.

### 5. React Issues

| Reference | Severity | Finding and reason | Outcome |
| --- | --- | --- | --- |
| `src/components/CommsModal.tsx`; `src/components/ProfilePanels.tsx`; `src/hooks/useCloudSync.ts` | wrong behavior | Effects depended on mutable object identity or omitted request callbacks, risking stale data or unnecessary resubscriptions. | Fixed: stable callback dependencies and primitive account IDs. |
| `src/screens/ArmyScreen.tsx`; `src/screens/PortfolioScreen.tsx` | wrong behavior | Combat preview memo inputs and challenge refresh dependencies did not fully describe values being read. | Fixed: include actual modifiers/stable actions. |
| `src/components/AchievementToast.tsx`; `src/components/MarketEventBanner.tsx`; `src/components/ui/AppBottomSheet.tsx`; `src/components/OfflineEarningsModal.tsx`; `src/components/ds/*` | minor | Incomplete animation dependencies and cleanup made closure/lifecycle behavior fragile. | Fixed: explicit dependencies and applicable stop/cleanup. |
| `src/screens/CrimeScreen.tsx` consumable action | minor | A store action named `useConsumable` looked like a conditionally called React hook to lint. It is not a hook. | Fixed: local alias `consumeItem`, no behavior change. |

Reviewed sampled selectors and structural scene signatures retain narrow, explained dependency-rule suppressions. Adding every per-tick object as a scene-construction dependency would recreate 3D scenes unnecessarily. Test fixture hooks have a scoped lint exception; production hook-order checking remains enabled.

### 6. Navigation and UI

| Reference before fix | Severity | Finding and reason | Outcome |
| --- | --- | --- | --- |
| `src/components/ui/ConfirmDialog.tsx:104` | wrong behavior | In-tree confirmation overlay had no Android hardware Back interception; Back could navigate the page behind a destructive confirmation. | Fixed: visible dialog consumes Back and cancels; listener removed on cleanup. |

Desktop web navigation and representative dialogs were smoke-tested without intentionally buying, selling, upgrading, healing, claiming rewards, resetting, or changing theme/language. Existing game ticks and background online hooks continued normally. Small physical Android keyboard layouts, every dialog, every language, and OS Back behavior were not exhaustively exercised on hardware.

### 7. Performance and Memory

| Reference before fix | Severity | Finding and reason | Outcome |
| --- | --- | --- | --- |
| `src/components/town/townEngine.ts:89` | freeze | Scene teardown omitted its directional-light shadow render target, allowing GPU allocations to survive repeated scene switches. | Fixed: dispose the shadow target as part of engine teardown. |
| `src/lib/audio.ts` SFX/music lifecycle | freeze | Native SFX were not bounded against bursts/stalled completion; failed playback or listener removal could leak native players. | Fixed: bounded simultaneous effects, timeout release, idempotent cleanup, independent release attempt, and background cleanup. |
| `src/components/ui/Skeleton.tsx` | freeze | RN Animated repeat loop did not fully follow activity/reduced-motion state. | Fixed: gate and stop the loop. |
| `App.tsx:10`; `src/components/ui/GameIcon.tsx:3` | minor | Barrel imports packaged unused Google font weights and icon families. Confirmed in Android export asset list. | Fixed: import only the existing used weights/family. |

The property list already uses FlashList; it was not replaced. Catalog-sized lists and scene meshes were inspected without inventing a measured long-session memory profile. The fixes above reduce known retention/update risks; physical-device heap/GPU measurements remain outstanding.

### 8. Build and Configuration

| Reference | Severity | Finding and reason | Outcome |
| --- | --- | --- | --- |
| `package.json` / missing ESLint config | minor | No repeatable lint command/config existed for hook-order, dependencies, or structural JS errors. | Fixed: lint/typecheck scripts and compatible tooling added. |
| `app.config.ts:144`; `android/app/src/main/AndroidManifest.xml:11-15` | minor | Legacy external storage permissions were unnecessary for app-private persistence. | Fixed: block/remove READ/WRITE_EXTERNAL_STORAGE; no save location change. |
| `package.json` expo-asset | wrong behavior | Online Expo metadata expected `~12.0.14`; installed version was 12.0.13. | Fixed: compatible patch, then online compatibility check passed. |
| `package-lock.json` | wrong behavior | Dependency audit exposed vulnerable transitive packages, including a critical shell-quote advisory. | Compatible shell-quote, XML parser, and undici updates applied. Broader SDK/tooling advisories remain; not falsely reported as resolved. |
| local Node 23.7.0 | minor | Current tooling dependency advertises supported Node 20/22/24 ranges, not Node 23. | Recorded; no global runtime replacement performed. Use a supported LTS for release tooling. |

Version compatibility inspected: Expo 54.0.37, React 19.1.0, RN 0.81.5, Reanimated 4.1.7 within `~4.1.1`, Worklets 0.5.1; Hermes and the new architecture are enabled. Expo's default Babel pipeline handled the production Android export; no duplicate custom Reanimated plugin was added. Native Gradle dependency resolution and device installation were not validated by JS export.

Web development logs contained no captured errors during the smoke pass, but did report legacy `shadow*`, `textShadow*`, and `pointerEvents` compatibility warnings, RN Animated native-driver fallback on web, native push-listener support on web, and a reduced-motion notice. These are recorded, not hidden with console filters. Native-valid styling was not globally rewritten as part of a targeted crash fix.

Final fresh npm audit results differ from npm install's abbreviated summary: **212 dependency entries** in the full graph (0 critical, 105 high, 12 moderate, 95 low); `--omit=dev` reported **178 entries** (0 critical, 74 high, 12 moderate, 92 low). Entries include transitive/metavulnerability propagation and do not mean that many unique exploitable mobile CVEs. They also are not proof of safety. Remaining paths include RN build/codegen/Jest/glob/ws dependencies and node-forge. Some have no compatible fix advertised for this SDK graph. No `npm audit fix --force`, Expo downgrade, or unreviewed major framework migration was performed.

### 9. Save and Data Safety

| Reference before fix | Severity | Finding and reason | Outcome |
| --- | --- | --- | --- |
| `src/store/gameStore.ts:259` | wrong behavior | Migration catch returned `{}`, enabling failed migration to become a fresh empire and overwrite progress. | Fixed: stop hydration, retain original bytes, show non-destructive retry UI. |
| `src/store/throttledStorage.ts` JSON read | wrong behavior | Invalid JSON/envelope needed a recoverable failure, not a silent fresh save. | Fixed: validate saved envelope and quarantine unreadable data. |
| `src/store/authStore.ts:39` | wrong behavior | Raw AsyncStorage deletion bypassed pending throttled writes; an old snapshot could reappear after sign-out/erase. | Fixed: deletion goes through the queue, cancels pending snapshot/timer, and waits for in-flight write. Failed deletion restores the original live snapshot. |
| `src/hooks/useCloudSync.ts:89`; `src/components/SaveRecoveryPanel.tsx` | wrong behavior | Fields omitted by an older cloud save inherited the current device empire rather than fresh defaults, mixing unrelated progress. | Fixed: restore against a fresh save baseline while retaining current runtime actions. |
| `src/store/saveMigration.ts:49` | wrong behavior | A save from a newer schema must not be downgraded and persisted by this older app. | Fixed: reject future versions and preserve the original. |

Save failures are intentionally not repaired by erasing balances/entities. A blocked save may need a valid backup or support recovery. Game startup and cloud sync stay gated until hydration succeeds. Cloud comparison/backup protections remain in place. These local fixes do not make a multi-device economy transactionally authoritative; backend revision/ownership validation is still required.

## Phase 2: Small Changes in Priority Order

### A. ANR / Freeze Mitigation

- `throttledStorage.ts:36,117` and `gameStore.ts:268`: retain the latest snapshot and serialize when the existing write window flushes, rather than on every mutation. The save cadence is unchanged.
- `Bar3D.tsx:47,129`: ordinary progress updates no longer create Reanimated mappers. Explicit animated bars still respect activity/reduced motion and cancel.
- `useAnimationActivity.ts:19`, shimmer, sunburst, button/floating/coin effects: cancel or avoid off-screen work.
- `useTownLifecycle.ts`, native/web TownScene: background/blur and late context readiness use a shared current activity ref.

### B. Crashes

- `saveMigration.ts:954` and `saveValidation.ts:6`: tolerate absent initial payloads, fill missing primitive defaults, and reject malformed core nested records before ticks/rendering.
- `num.ts`: finite number boundary conversion and valid Decimal restoration, preserving very large valid Decimal balances.

### C. Data / Save Safety

- `gameStore.ts:197,281` / `LocalSaveFailure.tsx`: a hydration error is separate from persisted game state and does not mount the ticking game with starter values.
- `authStore.ts` / throttled deletion: prevent queued-write resurrection and restore live state on failed cleanup.
- Cloud load/recovery: fresh defaults for missing fields; settle a loaded save's offline boundary.
- Explicit corrupt wallets and future schema versions fail closed rather than overwrite.

### D. Async / State

- `useOfflineEarnings.ts:19,145`: reusable idempotent settlement on mount, foreground return, and loaded-save recovery. No reward formula changes.
- `useGameLoop.ts:117,223`: use actual foreground state and process one departure boundary.
- Clock store pauses background work and refreshes first/resumed subscribers.
- Catch rank/onboarding failures; fix message refresh race, dependency inputs, and unmount timers.

### E. Remaining Targeted Corrections

- Android confirmation Back handling; shadow disposal; native sound bounds/release tests; skeleton activity handling.
- Font startup fallback and narrower asset imports without visual redesign.
- Unneeded storage permission blocking; Expo asset patch; repeatable lint/typecheck; compatible security patches.

## Phase 3: Verification

- `npm run typecheck`: passed.
- `npm run lint`: passed with no emitted errors/warnings. Narrow intentional dependency exceptions are documented at their call sites, not a global hook-rule disable.
- Full Jest suite: **153 suites / 1,889 tests passed**, after the final safety and asset-import changes.
- `npx expo install --check`: online check passed, dependencies up to date.
- `npm run preflight`: passed. Manual Play Console/legal-contact items in that existing check remain manual, not verified here.
- Android production JS/Hermes export: passed. Narrow imports reduced the export from 189 to 161 assets and from 4,357 to 4,299 modules; reported Hermes bundle size fell from 15.4 MB to 15.1 MB. This verifies bundling/assets, not native Gradle compilation, device stability, ad monetization, or a Play rollout.
- `git diff --check`: checked for introduced whitespace errors.
- Web smoke pass: dashboard, Empire Capital, real estate scene/selection/detail, Crime, Legal, Army and hospital preview, Portfolio, HQ, Town square, profile, and world map. Final reload reached the dashboard with no captured console errors; development compatibility warnings are listed above. No intentional economy transactions or settings changes.

New regression coverage includes lazy-save coalescing, write retry/removal, invalid disk bytes, real hydration quarantine, initial/malformed/future saves, invalid wallets, finite number conversion, foreign/very large Decimals, background settlement/idempotency, default progress-bar mapper budget, native SFX cleanup/bounds/failures, and cloud defaults not inheriting local properties. Existing tests cover prestige, tax, ads, commerce, combat, property work, transport, industry, navigation, and selectors.

## Remaining Release Gates

1. Install a release-mode build on the affected low-end Android 14 device. Repeat rapid district/modal navigation, progress-heavy screens, repeated foreground/background cycles, and a long idle session. Capture CPU, JS/UI frame timing, Java/native heap, GPU memory, and a system trace around any ANR. Compare Sentry ANR rates after a staged rollout.
2. Exercise Android hardware Back, keyboard/compact viewports, restore/low-storage flows, and process death during saving on device. Unit mocks cannot prove OS behavior.
3. Plan a supported Expo/RN/toolchain upgrade for unresolved advisories with its own native regression run. Do not force major upgrades into a crash hotfix without compatibility review.
4. No AAB was built/published and no release version was incremented. The existing Google Play release is unaffected until a separately built release is uploaded.

Useful primary reference for the ANR investigation: [Reanimated performance guide](https://docs.swmansion.com/react-native-reanimated/docs/guides/performance/). The mitigations here are based on source findings, not a claim that this guide proves the recorded ANR's cause.
