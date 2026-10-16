# Business Empire: Underworld 1.0.9

## Release identity

- Version name: 1.0.9
- Android version code: 11
- Play Console release name: 1.0.9 (11) - Empire Evolution
- Package: com.businessempire.app
- Store: https://play.google.com/store/apps/details?id=com.businessempire.app

Build 11 is the next value after the repository's build 10. Check the highest
version code already uploaded to Play Console, including testing tracks. If 11
has already been used, choose a higher code and update the Expo fallback, EAS
production BUILD_NUMBER and local Android versionCode together.

## Build command (PowerShell)

```powershell
Set-Location 'F:\Projects\BusinessEmpire'
npm run build:android:production
```

The existing script runs the strict release preflight before invoking
`eas build -p android --profile production`. The production profile produces an
Android App Bundle, not an APK. Download the resulting .aab from the EAS build
page linked in the terminal. Building does not automatically publish to Play.

Keep the existing EAS Android upload keystore. Do not generate a replacement
key for this update. The local Android directory is excluded from EAS uploads
and regenerated from Expo config; do not use its debug-signed Gradle release
as a Play update. EAS currently requires a commit and may ask you to commit
pending work. Review that work before accepting; do not blindly commit secrets.

If the strict preflight fails, resolve its reported issue rather than skipping
the gate. Cloud build authentication, signing and environment checks still run
on the user's machine/account; an AAB has not been built by this version bump.

## Play Console release notes

Under 500 characters; English listing:

```text
Empire Evolution is here!
- Choose your game language during onboarding or in Settings.
- Improved language selection and expanded translations.
- Optional rewarded boosts for fuel, factory production, an extra daily spin and faster fleet refits.
- Banner placements on selected management screens.
- Improved ad handling, navigation and stability.
```

## Change details

### Language and onboarding

Language options cover English, Spanish, French, Brazilian Portuguese,
Simplified Chinese, Italian, Turkish, Arabic, Hindi and Urdu. Language selection
is available before empire identity setup and can be changed in Settings.
Localized UI and direction handling have been expanded. Some catalogs and
dynamic messages still fall back to English; this is not a fully translated
release in every language. Review each advertised locale before publication.

### Optional rewarded offers

- Emergency fuel: constrained by reserve capacity and fleet needs; three daily
  uses with a five-minute cooldown.
- Factory acceleration: one batch credit, preserving material and storage
  requirements; three daily uses with a five-minute cooldown.
- Extra daily spin: one rewarded ticket per day, separate from the free spin.
- Express refit: 30 seconds of refit credit, two daily uses with a five-minute
  cooldown and once per job.
- Rewards require the earned callback; canceling or failing an ad does not
  grant the reward. Availability and limits are checked by the existing system.

### Banners

One shared native banner host serves 11 eligible sections: transport overview
and regions; warehouse; Portfolio goals, statistics, ledger and achievements;
HQ economy, advisors, research and legacy. The host is hidden for overlays,
full-screen ads, background state, keyboard visibility and unsuitable layouts.
Live Android behavior and dashboard-side test-device settings require device QA.

### Stability

- Corrected invalid web direction styles while retaining native RTL behavior.
- Contained browser audio playback rejections and deferred music until a real
  user interaction.
- Contained native banner load/destroy failures and added lifecycle coverage.
- Recovered the hung development preview server without clearing saved progress.

### Verification completed before the version-only change

- TypeScript: passed.
- Jest: 109 suites, 1,581 tests passed.
- Production web export: passed.
- Read-only navigation through all seven main tabs, Settings, transport
  overview/regions, warehouse, Portfolio statistics and HQ research: no new
  runtime console errors observed during that pass.

This does not establish that every game path or Android device is crash-free.
The final reload check was interrupted; the release AAB and Android ad delivery
still require verification. Do not advertise unsupported completion claims.

## Google Flow screenshot kit

These prompts request static promotional compositions. Attach real screenshots
from this exact release and the actual app icon/logo. If Flow cannot preserve
the gameplay image exactly, generate the background separately and composite
the untouched screenshot afterward. Do not publish invented UI as a screenshot.

Suggested phone layout: 1080 x 1920, portrait 9:16, identical margins throughout
the set. Keep a dominant, readable real gameplay capture, with a short headline
above it. Avoid tiny collages, repetitive artwork and elaborate phone frames.
Generate the first five as a coherent set, then the language image as number 6.

### Shared art direction (prepend to every prompt)

```text
Create a static Google Play promotional screenshot for the Android game
Business Empire: Underworld. Use the attached actual gameplay screenshot as
the product evidence: preserve its UI, text, values, buttons, proportions and
gameplay exactly. Never redraw or invent its contents. Portrait 9:16 composition,
target 1080 x 1920. The real screenshot occupies most of the composition and is
large enough to inspect on a phone. Use a compact headline area, generous safe
margins and a restrained background inspired by the game's playful business
world: crisp illustrated buildings, teal accents, blue controls and gold
details. Follow the supplied game's visual identity, not a realistic 3D city
builder. Clear hierarchy, balanced contrast and polished editorial typography.
No fake review scores, download counts, awards, rankings, prices, discount
badges, Google endorsement, store badges or claims about features not shown.
No casino imagery, piles of real cash or promises of earning real money.
If exact lettering cannot be rendered reliably, leave a clean headline area
for text to be added afterward. Deliver a still image, not a video.
```

### 1. Start and grow your empire

Attach: Home dashboard plus the real game logo.

```text
Headline: "BUILD YOUR EMPIRE"
Supporting line: "Own. Upgrade. Reinvest."
Feature the supplied dashboard clearly as the central subject. Behind it,
illustrate a small shop progressing into a compact office district, visibly
secondary to the real game capture. Use daylight, clean architectural shapes
and a confident gold accent. Keep the game title readable in the header without
repeating it excessively. Do not depict a navigable 3D city or avatar gameplay.
```

### 2. Property ownership

Attach: Properties screen or property detail screen with readable upgrades.

```text
Headline: "TURN PROPERTY INTO PROGRESS"
Supporting line: "Buy businesses. Build recurring income."
Make the actual property screen the dominant feature. Use a few architectural
silhouettes that match the types visible in the capture, with subtle blueprint
lines as background texture. Visually connect a modest business to a developed
block without inventing gameplay. Keep purchase and upgrade controls legible.
```

### 3. Industry and transport

Attach: one strong actual warehouse or transport screen. Use a second capture
only if both remain readable; otherwise make two separate images.

```text
Headline: "KEEP YOUR EMPIRE MOVING"
Supporting line: "Manage fleets, materials and production."
Center the supplied actual logistics or production screen. Surround it with
restrained freight-inspired details: a cargo truck, warehouse geometry and a
small route line. Match the game's friendly illustrated style. The background
suggests the theme only; do not imply real-time vehicle driving or a factory
construction simulator. No invented inventory, trading interfaces or controls.
```

### 4. Markets and strategy

Attach: actual Stocks or Portfolio screen, not promotional artwork.

```text
Headline: "MAKE YOUR NEXT MOVE COUNT"
Supporting line: "Invest. Plan. Expand."
Make the supplied financial strategy screen easy to read. Use quiet graphic
accents inspired by charts and business documents without replacing real
in-game data. Balance blue with teal and small gold details. Communicate a
fictional business simulation, never a real investment product or guaranteed
profit opportunity. Do not invent multiplayer exchange features.
```

### 5. Underworld strategy

Attach: actual Crime overview or operations screen.

```text
Headline: "BALANCE AMBITION AND RISK"
Supporting line: "Build your crew. Manage the heat."
Keep the supplied crime interface dominant and unchanged. Use restrained
noir-inspired dossier textures, a city silhouette and a warm spotlight detail,
while preserving readability and the same layout system as the other images.
No weapons aimed at viewers, violence, drugs, gambling or realistic criminal
instructions. No invented action combat or cinematic playable scenes.
```

### 6. All language options in one image

Attach: a real screenshot of the language selector, preferably captured with
all options visible. Do not substitute flags for language names.

```text
Headline: "CHOOSE YOUR GAME LANGUAGE"
Supporting line: "Available during setup and in Settings."
Use the attached actual language-selection screen as the focal product image,
preserving the visible design and text exactly. In a clean supporting area,
arrange these ten language names with equal prominence in two balanced columns:
English
Español
Français
Português (Brasil)
简体中文
Italiano
Türkçe
العربية
हिन्दी
اردو
Use correct native scripts. Arabic and Urdu must have correctly joined letters
and right-to-left text direction; do not mirror or reverse them. Do not invent
flags, speech bubbles or a globe that dominates the gameplay capture. Keep all
labels readable, with no overlapping text and no miniature type. Use the same
teal, blue and gold art direction as the rest of the set. Do not claim "fully
translated", "100% localized", global player counts or universal availability.
If accurate typography is not possible, leave the label area blank so the
language names can be typeset manually. Deliver a static portrait image.
```

Use this multilingual marketing image only after checking that its language
selection behavior matches the shipping build. It does not justify claiming
complete translation coverage. For an international audience, localized store
listings and readable screenshots in each locale are stronger than cramming
ten translated headlines into every image.

### Localized headline variants

Use one headline per localized listing, not all ten on one gameplay image.
These are draft marketing translations; have native speakers review them.

| Locale | Build Your Empire | Choose Your Game Language |
| --- | --- | --- |
| English | Build your empire | Choose your game language |
| Spanish | Construye tu imperio | Elige el idioma del juego |
| French | Bâtissez votre empire | Choisissez la langue du jeu |
| Portuguese (Brazil) | Construa seu império | Escolha o idioma do jogo |
| Simplified Chinese | 打造你的商业帝国 | 选择游戏语言 |
| Italian | Costruisci il tuo impero | Scegli la lingua del gioco |
| Turkish | İmparatorluğunu kur | Oyun dilini seç |
| Arabic | ابنِ إمبراطوريتك | اختر لغة اللعبة |
| Hindi | अपना साम्राज्य बनाएं | खेल की भाषा चुनें |
| Urdu | اپنی سلطنت بنائیں | گیم کی زبان منتخب کریں |

## Before uploading

1. Confirm Play Console has not already used version code 11.
2. Build with the production EAS profile and existing upload credentials.
3. Test the release build on Android: cold launch, save recovery, navigation,
   Google sign-in callback, foreground/background, and reward cancellation.
4. Test banners and rewarded callbacks through approved test devices/settings;
   do not repeatedly watch or click live ads for QA.
5. Check the languages used in marketing, including Arabic/Urdu direction,
   long labels, dynamic messages and English fallbacks.
6. Capture genuine gameplay from the tested build for each store locale.
7. Review Play Console Data Safety and ads declarations against shipped behavior.
8. Upload to internal testing first, then promote after device verification.

## References

- Expo production Android builds: https://docs.expo.dev/tutorial/eas/android-production-build/
- Google Play preview assets: https://support.google.com/googleplay/android-developer/answer/9866151

Google Play screenshots must represent the actual app/game experience. Generated
illustrations are supporting artwork, not a replacement for gameplay captures.
