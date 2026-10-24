# Native Graphics and Screen Loaders

The reported Empire Capital screen is its graphics failure fallback. The visible EXGL `pixelStorei` logs alone do not identify the exception that caused it. Previous code discarded that exception.

Changes:

- Development/unconfigured Sentry no longer wraps the root without initializing its SDK. Production reporting remains enabled when configured; exception/breadcrumb helpers also respect initialization and consent.
- Native town/district renderers share an Expo GL adapter. It skips only the raw-texture no-op requests for disabled browser premultiplication and no browser colour conversion, which the installed Expo GL implementation does not support. Flip-Y, alignment, and meaningful/non-default requests still reach GL. This is not a blanket console filter or an assertion that those log messages were fatal.
- A failed shadow render gets one attempt with shadows disabled and GL render-target/state reset. The first failure is reported even if recovery succeeds. A second failure stops the scene and keeps a usable navigation fallback; no infinite retry loop is added.
- Renderer initialization, rendering, and frame presentation report their real errors with a stage label rather than swallowing them. A lost-context exception during disposal cannot hide the initial native initialization error.
- Empire Capital automatically uses its existing destination list if graphics remain unavailable. It no longer leaves players staring at an empty scene; normal supported devices still use the 3D district.
- Removed ScreenTransition wrappers from Home and Empire Capital. No game screen now mounts that loading veil or waits for a first-frame readiness timeout. The normal app-launch splash and real operation/network status indicators are not removed.

Unit coverage checks the exact GL flags, one-time shadow recovery, fatal/presentation failures, disabled Sentry wrapping, and the absence of screen-loader call sites. These are targeted compatibility/recovery fixes, not proof that the exact phone/GPU failure has been reproduced. No Android device was attached for live verification; a fresh phone trace will now expose an error such as `[Graphics] district-native-init` or `scene-render-without-shadows` if it persists.

## Verification (2026-10-24)

- TypeScript and ESLint passed.
- Full Jest run passed: 157 suites, 1,913 tests.
- Android production JavaScript/Hermes export passed.
- Expo Android autolinking resolves the new local update module; its release Kotlin compilation passed with the installed Expo/RN toolchain.
- No signed AAB was built or published. No phone was attached, so the original GPU failure and Google Play-managed update flow still require device testing.
