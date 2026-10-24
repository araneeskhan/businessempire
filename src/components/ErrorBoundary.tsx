/**
 * ⚠️ THE FALLBACK MAY NOT USE THE DESIGN SYSTEM.
 *
 * An error boundary only helps if the fallback itself cannot throw. Rendering
 * it with `ui3d` primitives would mean a crash *inside the kit* — a bad
 * `Material`, a `SurfaceContext` read, a `useSyncExternalStore` snapshot — takes
 * the boundary down with the screen, React unmounts the whole tree anyway, and
 * the player is back to the blank screen this file exists to prevent.
 *
 * So everything below is plain `View` / `Text` / `Pressable` with LITERAL hex,
 * on the SYSTEM font, reading no store and no theme. The colours are copies of
 * `theme/tokens.ts` values rather than imports: drift here is cosmetic, a
 * dependency here is fatal. Same reasoning `LoadingScreen` uses for rendering
 * before `useFonts` resolves.
 *
 * ⚠️ THERE IS DELIBERATELY NO "RESET GAME" BUTTON.
 *
 * The obvious escape hatch for a crash loop is to offer to wipe the save. That
 * is the one control that must never sit in front of a panicking player: it is
 * irreversible, it is the single worst outcome the crash could have, and a
 * player who believes their empire is already gone will press it. This boundary
 * never writes to storage. The save on disk is untouched by definition, and the
 * copy says so — because "my empire is gone" is the actual fear, and answering
 * it is most of the job.
 *
 * Two scopes:
 *   `screen` — wraps one tab. The navigator survives, so a broken Crime screen
 *              costs the Crime screen and nothing else; the player switches tab
 *              and keeps playing.
 *   `app`    — wraps everything, including the providers. Last line of defence.
 */
import { Component, type ComponentType, type ErrorInfo, type ReactNode } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, Clipboard } from 'react-native';
import { captureException } from '../lib/sentry';
import { SAVE_VERSION } from '../store/saveMigration';
import { LocalizedText as GameLocalizedText } from "../i18n/LocalizedText";
import { LocalizedText as GameLocalizedText2, LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";



/** Retries before we stop suggesting the problem is transient. */
const PERSISTENT_AFTER = 2;

type Props = {
  children: ReactNode;
  /** 'screen' keeps the navigator alive; 'app' is the root net. */
  scope: 'screen' | 'app';
  /** Named in the copy and attached to the Sentry report. */
  label?: string;
  /** When this value changes, a caught error is cleared (e.g. re-focusing a tab). */
  resetKey?: unknown;
};

type State = {
  error: Error | null;
  info: ErrorInfo | null;
  attempts: number;
  showDetails: boolean;
  copied: boolean;
};

export class ErrorBoundary extends Component<Props, State> {
  private copyTimer: ReturnType<typeof setTimeout> | null = null;
  componentWillUnmount() { if (this.copyTimer) clearTimeout(this.copyTimer); }
  state: State = {
    error: null,
    info: null,
    attempts: 0,
    showDetails: false,
    copied: false,
  };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    this.setState({ info });
    // `captureException` already gates on analytics consent, so this is safe to
    // call unconditionally. The component stack is the only part of a React
    // render crash that says WHERE, and it is absent from the raw Error.
    captureException(error, {
      boundary: this.props.scope,
      label: this.props.label ?? '(root)',
      attempts: this.state.attempts,
      componentStack: info?.componentStack ?? '(none)',
    });
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) {
      this.setState({ error: null, info: null, attempts: 0, showDetails: false, copied: false });
    }
  }

  private retry = () => {
    // Clearing the error remounts the subtree from scratch — the children were
    // unmounted when the error was caught, so there is no stale state to carry.
    this.setState(st => ({ error: null, info: null, attempts: st.attempts + 1, showDetails: false, copied: false }));
  };

  private copyError = () => {
    const { error, info } = this.state;
    if (!error) return;
    let storedVersion: number | string = 'unknown';
    try {
      const g = globalThis as any;
      const s = g.__GAME_STORE__?.getState?.();
      if (s && typeof s.saveVersion === 'number') storedVersion = s.saveVersion;
    } catch {
      // Safe fallback
    }

    const payload = [
      `Error: ${error.name}: ${error.message || '(no message)'}`,
      `Scope: ${this.props.scope} (${this.props.label ?? 'root'})`,
      `SAVE_VERSION: ${SAVE_VERSION} | Stored saveVersion: ${storedVersion}`,
      `\nStack:\n${error.stack ?? '(no stack)'}`,
      `\nComponent Stack:\n${info?.componentStack ?? '(no component stack)'}`,
    ].join('\n');

    try {
      Clipboard.setString(payload);
      this.setState({ copied: true });
      if (this.copyTimer) clearTimeout(this.copyTimer);
      this.copyTimer = setTimeout(() => this.setState({ copied: false }), 2500);
    } catch {
      // Ignore clipboard write failure
    }
  };

  render() {
    const { error, info, attempts, showDetails, copied } = this.state;
    if (!error) return this.props.children;

    const persistent = attempts >= PERSISTENT_AFTER;
    const isScreen = this.props.scope === 'screen';
    const where = this.props.label ? 'The ' + this.props.label + ' screen' : 'The game';

    let storedVersion: number | string = 'unknown';
    try {
      const g = globalThis as any;
      const s = g.__GAME_STORE__?.getState?.();
      if (s && typeof s.saveVersion === 'number') storedVersion = s.saveVersion;
    } catch {
      // Safe fallback
    }

    return (
      <View style={[s.root, isScreen && s.rootInset]}>
        <View style={s.card}>
          <View style={s.mark}>
            <Text style={s.markGlyph}>!</Text>
          </View>

          <GameLocalizedText localize style={s.title}>
            {persistent ? 'That screen keeps failing' : 'Something broke'}
          </GameLocalizedText>

          <Text style={s.body}>
            {where} hit an error and stopped drawing.{' '}
            <GameLocalizedText localize style={s.bodyStrong}>Your empire is safe.</GameLocalizedText> Nothing was
            deleted and nothing was saved over — this screen never writes to your
            save file.
          </Text>

          {persistent ? (
            <GameLocalizedText localize style={s.body}>
              {isScreen
                ? 'Switch to another tab to keep playing, and send the details below so it can be fixed.'
                : 'Close the app fully and open it again. Your progress is on the device and will load as normal.'}
            </GameLocalizedText>
          ) : null}

          <ScrollView style={s.detailBox} contentContainerStyle={s.detailInner}>
            <Text selectable style={s.detailText}>
              {error.name}: {error.message || '(no message)'}
            </Text>
            {showDetails && (
              <>
                <GameLocalizedText2 localize style={s.versionTag}><GameLocalizedMessage message={"Schema v{{v1}} • Save v{{v2}}"} values={{v1: (SAVE_VERSION), v2: (storedVersion)}} /></GameLocalizedText2>
                {error.stack ? (
                  <>
                    <GameLocalizedText localize style={s.stackHeader}>Error Stack:</GameLocalizedText>
                    <Text selectable style={s.detailStack}>{error.stack}</Text>
                  </>
                ) : null}
                {info?.componentStack ? (
                  <>
                    <GameLocalizedText localize style={s.stackHeader}>Component Stack:</GameLocalizedText>
                    <Text selectable style={s.detailStack}>{info.componentStack}</Text>
                  </>
                ) : null}
              </>
            )}
          </ScrollView>

          <View style={s.actionRow}>
            <Pressable
              onPress={() => this.setState(st => ({ showDetails: !st.showDetails }))}
              accessibilityRole="button"
              accessibilityLabel={showDetails ? 'Hide error details' : 'Show error details'}
              style={({ pressed }) => [s.secondaryBtn, pressed && s.secondaryBtnPressed]}
            >
              <GameLocalizedText localize style={s.secondaryBtnText}>
                {showDetails ? 'Hide details' : 'Details'}
              </GameLocalizedText>
            </Pressable>

            {showDetails && (
              <Pressable
                onPress={this.copyError}
                accessibilityRole="button"
                accessibilityLabel="Copy error details"
                style={({ pressed }) => [s.secondaryBtn, pressed && s.secondaryBtnPressed]}
              >
                <GameLocalizedText localize style={s.secondaryBtnText}>{copied ? 'Copied!' : 'Copy error'}</GameLocalizedText>
              </Pressable>
            )}
          </View>

          <Pressable
            onPress={this.retry}
            accessibilityRole="button"
            accessibilityLabel="Try again"
            style={({ pressed }) => [s.btn, pressed && s.btnPressed]}
          >
            <GameLocalizedText localize style={s.btnText}>Try again</GameLocalizedText>
          </Pressable>

          {attempts > 0 ? (
            <Text style={s.attempts}>
              {attempts === 1 ? 'Retried once' : 'Retried ' + attempts + ' times'}
            </Text>
          ) : null}
        </View>
      </View>
    );
  }
}

/**
 * Wrap a navigator screen so its crash costs only that tab.
 *
 * Called at MODULE scope so the returned component keeps a stable identity —
 * building it inside a render would remount the screen on every parent render.
 */
export function guardScreen<P extends object>(
  label: string,
  Screen: ComponentType<P>,
): ComponentType<P> {
  const Guarded = (props: P) => (
    <ErrorBoundary scope="screen" label={label}>
      <Screen {...props} />
    </ErrorBoundary>
  );
  Guarded.displayName = 'Guarded(' + label + ')';
  return Guarded;
}

/* ── Literal palette: copies of theme/tokens.ts, deliberately not imported ──
   A calm dark card, independent of the light/dark skin. It cannot clash,
   because it covers whatever it replaces — and the theme store is one of the
   things that could have thrown. */
const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#07070E',
    justifyContent: 'center',
    padding: 20,
    // No SafeAreaView: the root boundary sits OUTSIDE SafeAreaProvider, and
    // `useSafeAreaInsets` throws without one — which would crash the fallback.
    paddingTop: 64,
  },
  rootInset: { backgroundColor: 'rgba(7,7,14,0.92)' },
  card: {
    backgroundColor: '#14141F',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#2C2C3E',
    padding: 22,
    gap: 14,
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
  },
  mark: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(239,68,68,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  markGlyph: { color: '#EF4444', fontSize: 24, fontWeight: '800', lineHeight: 28 },
  title: { color: '#F1F5F9', fontSize: 21, fontWeight: '800', letterSpacing: -0.3 },
  body: { color: '#94A3B8', fontSize: 14.5, lineHeight: 21 },
  bodyStrong: { color: '#10B981', fontWeight: '700' },
  detailBox: {
    maxHeight: 140,
    backgroundColor: '#07070E',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2C2C3E',
  },
  detailInner: { padding: 11, gap: 8 },
  detailText: { color: '#CBD5E1', fontSize: 12, lineHeight: 17 },
  detailStack: { color: '#64748B', fontSize: 10.5, lineHeight: 15 },
  versionTag: { color: '#38BDF8', fontSize: 11, fontWeight: '700', letterSpacing: 0.2 },
  stackHeader: { color: '#94A3B8', fontSize: 11, fontWeight: '700', marginTop: 4 },
  actionRow: { flexDirection: 'row', gap: 10 },
  secondaryBtn: {
    flex: 1,
    backgroundColor: '#1C1C2E',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#3B3B54',
  },
  secondaryBtnPressed: { backgroundColor: '#2C2C44', opacity: 0.8 },
  secondaryBtnText: { color: '#CBD5E1', fontSize: 13, fontWeight: '700' },
  btn: {
    backgroundColor: '#7C3AED',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#A78BFA',
  },
  btnPressed: { backgroundColor: '#6D31D9', opacity: 0.9 },
  btnText: { color: '#FFFFFF', fontSize: 15.5, fontWeight: '800', letterSpacing: 0.2 },
  attempts: { color: '#64748B', fontSize: 11.5, textAlign: 'center' },
});

/**
 * Install global unhandled error and promise rejection handlers.
 * Catches non-render crashes in background tasks, timers, or event handlers.
 */
export function installGlobalErrorHandlers(): void {
  const g = globalThis as any;
  if (g.ErrorUtils && typeof g.ErrorUtils.setGlobalHandler === 'function') {
    const originalHandler = g.ErrorUtils.getGlobalHandler?.();
    g.ErrorUtils.setGlobalHandler((error: any, isFatal?: boolean) => {
      captureException(error, { isFatal, source: 'ErrorUtils' });
      originalHandler?.(error, isFatal);
    });
  }

  // Promise rejections
  if (typeof g.addEventListener === 'function') {
    g.addEventListener('unhandledrejection', (event: any) => {
      const error = event?.reason ?? new Error('Unhandled Promise Rejection');
      captureException(error, { source: 'unhandledrejection' });
    });
  } else if (typeof process !== 'undefined' && typeof process.on === 'function') {
    process.on('unhandledRejection', (reason: any) => {
      const error = reason instanceof Error ? reason : new Error(String(reason));
      captureException(error, { source: 'unhandledRejection' });
    });
  }
}

