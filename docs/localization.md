# Localization

## Available Languages

English, Spanish, French, Brazilian Portuguese, Simplified Chinese, Italian,
Turkish, Arabic, Hindi and Urdu. English is the first-launch default. Choose
a language from onboarding, authentication or Settings > Language. Preferences
apply immediately without restarting or remounting the game navigator.

Catalogs ship inside the app and work offline. Nothing is sent to a translation
service. The preference has its own AsyncStorage key (`business-empire-language`)
and is deliberately absent from game saves, cloud payloads and save migrations.
Reinstalling the app removes this device preference; restoring an empire does
not overwrite it. A storage failure leaves the previous language active and
offers an error/retry rather than claiming it was saved.

## Current Coverage

The presentation pass connects more than 1,800 authored text locations, including
shared controls, dashboard venues/rewards/operations, catalog-backed cards,
Headquarters summaries, onboarding, authentication, Settings, tutorials, reward
formatters, progress labels and operational reports. The expanded source inventory
also includes dialogue, label maps, local formatter functions and store-generated
messages. Unknown messages still fall back to English.

Missing catalog entries are completed with a development-only offline translation
pass, preserving earlier authored translations. Machine-generated wording is not
fluent-speaker approval. Review game terminology, dialogue, legal wording and the
remaining source-equal entries before a multilingual production release. Proper
names, brands, abbreviations and cognates may legitimately match English; other
source-equal messages are unresolved translation work, not successful localization.
Catalog coverage also does not prove every computed renderer is connected. Native
store/product text is outside the in-app catalogs.

## Adding Copy

`src/i18n/catalog.ts` and `dashboardCatalog.ts` store complete rows in the order defined by
`src/i18n/languages.ts`. Every row includes all ten locales. Keep interpolation
variables identical in every column. Tests reject empty translations, duplicate
English keys and inconsistent placeholders.

For UI text, use `<Caption localize>Settings</Caption>` or
`t('Level {{level}}', { level })`. Buttons, tabs, modal and screen titles opt in
at the shared component boundary. A small quantity formatter handles numeric
`Buy`, `Sell` and `Max` button labels. Do not translate source data objects or
persist translated strings as IDs. Do not pass player-authored names, messages,
email addresses, passwords, URLs, account IDs or currency values through `t()`.
T3D defaults to literal output for this reason.

`node scripts/localize-game.cjs --dry-run` audits rendering boundaries without
writing files. Its `--write` mode uses the TypeScript checker to opt in literals,
known templates and reviewed catalog definition types. Player, chat and profile
types are excluded. Review every generated diff; mixed rich text and unknown
dynamic expressions need explicit integration rather than blanket translation.
Complete scalar JSX sentences can be converted to `LocalizedMessage`; null,
undefined and boolean children stay empty. Values are opaque by default. Only
explicit `translateValues` slots proven to contain authored game definitions may
be translated. File-scoped reviewed helper props do not authorize similarly named
variables in other components.

`node scripts/check-translations.cjs --strict` checks the frozen source inventory
plus all common/supplemental rows against the same merged catalogs used at runtime.
`node scripts/audit-localization.cjs
--check` separately reports copy absent from the inventory, including button
subtitles, screen eyebrows and narrative fields omitted by the original scanner.
The checker measures structural coverage and exact placeholders, not fluency.
It reports source-equal values separately. A zero-missing result is not linguistic
signoff, and no checker silently fills missing entries with English.

## Offline Catalog Tooling

`scripts/translate-offline.py` uses separately installed CTranslate2 4.6.2,
SentencePiece 0.2.1 and pysbd 0.3.4 with official Argos model packages. These are
development tools, not app dependencies. Download models from the official Argos
package index separately; the script itself has no network calls. It reads only
the source/catalog files, never accounts, credentials or player saves.

Provide `--models`, `--python-modules` and `--output` directories. Generation is
staged by default. `--retry-unchanged` checks model failures on capitalized copy.
`--apply` merges valid new entries without replacing existing translations and
uses atomic file replacement. Every staged locale has a review report listing
unchanged text and rejected placeholders. Preserve these reports for linguistic
review; do not treat their output as a finished editorial review.

## Layout And Typography

Arabic and Urdu use local RTL view direction and navigator direction, not a
global I18nManager restart. Non-Latin scripts use system fonts rather than the
Latin game display fonts. Inputs retain literal values; email and password
fields remain LTR. Onboarding page geometry and map coordinates remain LTR.
The bottom navigation selection rail uses the visual index in RTL layouts.

Settings already occupies a native modal, so its language selector is an
in-place drill-down. Onboarding has a dedicated language step after the four
intro slides and before empire name/avatar; Skip cannot bypass it. Authentication
uses a dialog. All three share the compact themed selector with native-language
names, a live preview, accessible radio states, keyboard focus and save/retry
feedback. Native-language names make switching back possible without knowing
the selected language. Light and dark backgrounds publish matching text colors.

Before a production release, verify Arabic/Urdu shaping, Android system-font
fallback, keyboard behavior, screen readers, small screens and all navigation
routes on a physical Android device. Browser screenshots do not replace native
QA. Number/currency formatting and simulation timing are unchanged in this pass.

## Verification

Run `npx tsc --noEmit` and `npx jest --runInBand`. The localization suite checks
catalog integrity, language persistence, unavailable storage, concurrent picks,
startup races, English fallback, user-data isolation, live text updates and
literal email handling in RTL.
