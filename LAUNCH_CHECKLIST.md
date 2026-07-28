# Business Empire — Google Play Launch Checklist

> **Status key:** ✅ Done · ⏳ In progress · ❌ Blocked · 🔲 Not started

---

## 1. Pre-build prerequisites

| # | Task | Status | Notes |
|---|------|--------|-------|
| 1.1 | Run `npm install` after adding `expo-build-properties` | 🔲 | `npx expo install expo-build-properties expo-constants` |
| 1.2 | Run `eas init` to populate `extra.eas.projectId` in `app.config.ts` | 🔲 | Writes UUID to config; required for EAS cloud builds |
| 1.3 | Set EAS secret: `SENTRY_DSN` | 🔲 | `eas secret:create --name SENTRY_DSN --value <dsn>` |
| 1.4 | Set EAS secret: `SENTRY_ORG` + `SENTRY_PROJECT` | 🔲 | Required for source-map upload in production builds |
| 1.5 | Set EAS secret: `SUPABASE_SERVICE_ROLE_KEY` is **not** needed here — it lives in Supabase Edge Function env only, never in the client build | ✅ | Confirmed: key never leaves the server |
| 1.6 | Replace Sentry DSN placeholder in `src/lib/sentry.ts` with real DSN | 🔲 | Or inject via `Constants.expoConfig.extra.sentryDsn` |
| 1.7 | Replace TODO URLs in `SettingsScreen.tsx`: `PRIVACY_URL`, `TERMS_URL`, `SUPPORT_EMAIL` | 🔲 | Required before submission |
| 1.8 | `google-service-account.json` — create a Play service account with **Releases** permission and place it in repo root (gitignored) | 🔲 | Required for `eas submit` |

---

## 2. Android SDK & permissions audit

### SDK versions (set in `app.config.ts` via `expo-build-properties`)

| Setting | Value | Justification |
|---------|-------|---------------|
| `compileSdkVersion` | **35** | Highest stable SDK Expo 54 + RN 0.81 officially supports. Android 36 is a developer preview as of mid-2025; Expo 54 does not ship tested Gradle config for it. Upgrade when Expo 55 targets 36. |
| `targetSdkVersion` | **35** | Play Store requires ≥34 for all new apps (2024 policy). 35 satisfies the requirement; Play will not warn or block. |
| `minSdkVersion` | **24** | Android 7.0 (2016). Covers ~98% of active devices per Play Console distribution data. Below 24: no Java 8 default methods; below 21: no ART optimizations. Raising to 26+ would exclude the ~5% still on Android 7–7.1 for no gameplay benefit. |
| iOS `deploymentTarget` | **16.0** | iOS 16 covers 97%+ of active iPhones as of 2025. |

### Permissions granted in `app.config.ts` `android.permissions`

| Permission | Auto-injected by | Justified | Reason |
|-----------|-----------------|-----------|--------|
| `INTERNET` | React Native core | ✅ | Supabase API calls, Sentry error reporting |
| `VIBRATE` | `expo-haptics` | ✅ | Haptic feedback throughout the game UI |

### Permissions explicitly **suppressed**

By setting `android.permissions` to an explicit allowlist, these auto-injections are blocked:

| Permission | Would be injected by | Why suppressed |
|-----------|---------------------|----------------|
| `RECORD_AUDIO` | `expo-av` | `expo-av` is installed for future background music (playback only); the `RECORD_AUDIO` permission is only needed for microphone recording, which this app never uses. The explicit allowlist prevents this injection. |
| `READ_EXTERNAL_STORAGE` | `expo-av` (older SDK), `@sentry/react-native` (legacy stacktrace path) | No file-system access needed; Play flags READ_EXTERNAL_STORAGE as sensitive on API 33+. |
| `WRITE_EXTERNAL_STORAGE` | `expo-av` on some versions | Same as above. |
| `POST_NOTIFICATIONS` | (none currently) | No push notifications implemented. Add explicitly if/when push is built. |
| `ACCESS_FINE_LOCATION` | (none currently) | No location features in this app. |
| `USE_BIOMETRIC` / `USE_FINGERPRINT` | (none currently) | No biometric auth. |

> **Verify after every `expo prebuild`:** Run `grep -A200 'uses-permission' android/app/src/main/AndroidManifest.xml` and confirm only `INTERNET` and `VIBRATE` appear.

---

## 3. Store listing assets

All dimensions are for Google Play. Prepare in an image editor; do not commit originals to the repo.

| Asset | Size | Notes |
|-------|------|-------|
| App icon | 512×512 px PNG, ≤1 MB, no alpha | Play rounds the corners itself; provide square |
| Feature graphic | 1024×500 px JPG/PNG | Shown at the top of the store listing |
| Phone screenshots | 2 minimum, up to 8 · 9:16 or 16:9 · min 320px shortest side | Show key screens: Dashboard, Empire, Crime tab |
| Tablet screenshots | Optional but recommended | 7-inch and 10-inch breakpoints |
| Adaptive icon foreground | 108dp safe zone (432×432 px at 4×) | Inner 66dp (264 px) is guaranteed visible |
| Adaptive icon background | 108dp solid color or image | Currently `#07070E` in `app.config.ts` |

### Recommended screenshots to capture

1. Dashboard — income per second, properties grid, daily bonus
2. Empire screen — sector cards
3. Crime tab — crime list with infamy/stats
4. Settings screen — dark themed, shows version
5. HQ screen — research tree or prestige panel
6. Properties detail / sub-businesses

---

## 4. Privacy Policy & Data Safety form

### Privacy Policy URL
- **Must be live** before submitting to Play.
- Minimum required content: what data you collect, how it's used, how users can delete it, contact email.
- Reference the account-deletion page URL in the form (see IMPLEMENTATION.md § Account Deletion).
- Suggested host: GitHub Pages, Notion public page, or a simple static site.

### Data Safety form answers

| Question | Answer | Detail |
|----------|--------|--------|
| Does app collect data? | **Yes** | |
| Data types collected | **Email address** | Collected at sign-up via Supabase Auth |
| | **App activity** | Gameplay progress (levels, earnings, properties) stored in `game_saves` |
| Is data shared with third parties? | **Yes — crash analytics** | Sentry receives anonymized crash reports. No PII sent if `analyticsConsent = false`. |
| Is data encrypted in transit? | **Yes** | All Supabase calls use TLS; Sentry uses HTTPS |
| Can users request deletion? | **Yes** | In-app: Settings → Account → Delete Account. Web form URL: [TODO: your deletion page URL] |
| Is data collected for children? | **No** | App is rated Teen/Mature (crime theme) |

### Account deletion link
Required field in Data Safety form. Host a page at a stable URL and enter it in the form.
Template text is in `IMPLEMENTATION.md` § Account Deletion → Data Safety page template.

---

## 5. Content rating questionnaire

Play's IARC questionnaire will ask about violence, crime, and gambling. Honest answers:

| Category | Answer | Notes |
|----------|--------|-------|
| Violence | **Mild/None** | No graphic violence; crime is abstracted (stats + text outcomes) |
| Simulated crime | **Yes** | The game has a "Crime" tab: pickpocketing, robbery, money laundering. This is thematic/simulated, not instructional. |
| Gambling/simulated gambling | **Yes** | Auctions, stock market, ventures involve RNG-based financial outcomes. These are simulated; no real money wagered. Declare under "Simulated Gambling." |
| Sexual content | **None** | |
| Drug/alcohol references | **Mild** | "Contraband" system references narcotics as an abstract category. |
| Language | **Mild** | No strong language in UI copy. |

**Expected rating: Teen (T) in ESRB · 12+ in PEGI · Teen in Google Play content rating**

The crime theme will not block listing, but the simulated gambling declaration will trigger a "Simulated Gambling" content label on the store page. This is normal for idle/tycoon games.

---

## 6. Build & release commands

### Install dependencies (one-time after cloning or after adding packages)
```bash
npm install
# or: npx expo install   (respects Expo SDK peer constraints)
```

### Local development
```bash
npx expo start
```

### Preview APK (internal testing, sideload)
```bash
BUILD_NUMBER=<n> eas build -p android --profile preview
# Downloads an APK — share via link or QR code
```

### Production AAB (Google Play submission)
```bash
# Ensure BUILD_NUMBER is higher than the last submitted versionCode
BUILD_NUMBER=<n> eas build -p android --profile production
# Outputs a signed .aab artifact
```

### Submit to Play (Internal Testing track)
```bash
eas submit -p android --latest
# Uses google-service-account.json and eas.json submit config
# Sends to Internal Testing track; promote to Production manually in Play Console
```

### Promote to Production
In Play Console: **Release → Production → Promote from Internal Testing**
- Set rollout % (recommend 10% → 50% → 100% over 48h)
- Monitor ANR/crash rate in Android Vitals before expanding

---

## 7. Internal testing track steps

1. Build preview APK: `BUILD_NUMBER=1 eas build -p android --profile preview`
2. Download APK from EAS dashboard and install on test device(s)
3. Smoke test:
   - [ ] App launches, onboarding shows on first run
   - [ ] Sign up / sign in / guest mode all work
   - [ ] OAuth (Google) redirect returns to app
   - [ ] Game loop runs: income ticks every second
   - [ ] Properties purchasable; crime tab locks at Lv 1 and unlocks at Lv 10
   - [ ] Cloud save: sign in on second device, verify progress syncs
   - [ ] Offline earnings: kill app 10 min, reopen, see offline modal
   - [ ] Settings toggles: haptics off → button presses silent; dark mode always on
   - [ ] Delete Account: throwaway account → two-confirm dialog → both game_saves row and auth.users entry deleted in Supabase dashboard
   - [ ] Settings version string shows `1.0.0` (or `1.0.0 (BUILD_NUMBER)` if BUILD_NUMBER > 1)
4. Build production AAB: `BUILD_NUMBER=2 eas build -p android --profile production`
5. Upload to Play Console → Internal Testing
6. Share track link with testers → collect feedback
7. Fix critical issues → increment BUILD_NUMBER → repeat

---

## 8. Pre-submission final checks

- [ ] `android.permissions` in `app.config.ts` matches the "Permissions granted" table above
- [ ] No `console.log` calls leak PII (email, user ID) in production — Sentry `debug: __DEV__` already gates this
- [ ] `SENTRY_DSN` is a real project DSN, not the placeholder
- [ ] Privacy Policy URL is live and linked from store listing
- [ ] Data Safety form submitted and approved (can take 2–7 days)
- [ ] All TODO comments in `SettingsScreen.tsx` (PRIVACY_URL, TERMS_URL, SUPPORT_EMAIL) replaced
- [ ] Feature graphic and all required screenshots uploaded
- [ ] Content rating questionnaire completed (IARC)
- [ ] `eas.projectId` populated in `app.config.ts`
- [ ] `google-service-account.json` present and gitignored
- [ ] versionCode (`BUILD_NUMBER`) is higher than any previously submitted build
