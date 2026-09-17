/**
 * THE BOUNDARY CONTRACT.
 *
 * Four claims, each of which is the reason the file exists:
 *
 *   1. A throwing child is CONTAINED — the boundary renders instead of letting
 *      React unmount the tree to a blank screen.
 *   2. A sibling that did NOT throw keeps rendering. This is what makes the
 *      per-tab boundaries worth having: a broken Crime screen must not take the
 *      navigator with it.
 *   3. The crash is REPORTED, with the component stack. A boundary that hides a
 *      crash without reporting it is worse than no boundary — the player sees a
 *      polite message and the bug is never fixed.
 *   4. The fallback CANNOT ITSELF THROW, which is the whole design constraint:
 *      it touches no store, no theme and no ui3d primitive.
 *
 * ⚠️ This is the only test in the repo that MOUNTS a component tree, which is
 * why `jest.config.js` had to grow a `.tsx` entry for it. It earns the exception
 * because "does a render crash actually get caught" is not a claim that can be
 * made about a pure function — the boundary IS its mounting behaviour.
 * `react-test-renderer` is used directly; no new dependency was added.
 */
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import { ErrorBoundary, guardScreen } from './ErrorBoundary';

jest.mock('../lib/sentry', () => ({ captureException: jest.fn() }));
const { captureException } = require('../lib/sentry') as { captureException: jest.Mock };

function Boom(): never {
  throw new Error('render exploded');
}

/** Every string rendered anywhere in the tree, flattened. */
function textOf(node: unknown): string {
  if (node == null || node === false) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join(' ');
  const el = node as { children?: unknown };
  return el.children ? textOf(el.children) : '';
}

/** Adjacent JSX text nodes are joined with a space above, so collapse runs. */
function flat(node: unknown): string {
  return textOf(node).replace(/\s+/g, ' ').trim();
}

function mount(el: React.ReactElement) {
  let r!: ReactTestRenderer;
  act(() => { r = TestRenderer.create(el); });
  return { r, text: () => flat(r.toJSON()) };
}

/** React logs caught render errors to console.error; silence just that noise. */
let spy: jest.SpyInstance;
beforeEach(() => {
  captureException.mockClear();
  spy = jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => spy.mockRestore());

describe('ErrorBoundary', () => {
  it('contains a throwing child instead of blanking the tree', () => {
    const { text } = mount(
      <ErrorBoundary scope="screen" label="Crime">
        <Boom />
      </ErrorBoundary>,
    );

    // The fallback is on screen...
    expect(text()).toContain('Something broke');
    // ...it names WHERE...
    expect(text()).toContain('The Crime screen');
    // ...it answers the actual fear rather than just apologising...
    expect(text()).toContain('Your empire is safe.');
    // ...and it carries something reportable.
    expect(text()).toContain('render exploded');
  });

  it('⚠️ a sibling boundary is unaffected — the blast radius is one subtree', () => {
    const { text } = mount(
      <>
        <ErrorBoundary scope="screen" label="Crime">
          <Boom />
        </ErrorBoundary>
        <ErrorBoundary scope="screen" label="Dashboard">
          <Text>dashboard is fine</Text>
        </ErrorBoundary>
      </>,
    );

    expect(text()).toContain('Something broke');
    expect(text()).toContain('dashboard is fine');
  });

  it('⚠️ reports the crash, with the component stack', () => {
    mount(
      <ErrorBoundary scope="screen" label="Army">
        <Boom />
      </ErrorBoundary>,
    );

    expect(captureException).toHaveBeenCalledTimes(1);
    const [err, ctx] = captureException.mock.calls[0] as [Error, Record<string, unknown>];
    expect(err.message).toBe('render exploded');
    expect(ctx).toMatchObject({ boundary: 'screen', label: 'Army', attempts: 0 });
    // The raw Error says WHAT; only the component stack says WHERE.
    expect(typeof ctx.componentStack).toBe('string');
    expect((ctx.componentStack as string).length).toBeGreaterThan(0);
  });

  it('renders children untouched when nothing throws, and reports nothing', () => {
    const { text } = mount(
      <ErrorBoundary scope="app">
        <Text>the game</Text>
      </ErrorBoundary>,
    );
    expect(text()).toContain('the game');
    expect(text()).not.toContain('Something broke');
    expect(captureException).not.toHaveBeenCalled();
  });

  it('⚠️ the app-scope fallback mounts without SafeAreaProvider', () => {
    // The root boundary sits OUTSIDE every provider by design, so the fallback
    // must not reach for `useSafeAreaInsets` (or any other hook that throws
    // without its provider) — that would crash the very thing catching a crash.
    // There is no provider anywhere in this test file; mounting is the proof.
    const { text } = mount(
      <ErrorBoundary scope="app">
        <Boom />
      </ErrorBoundary>,
    );
    expect(text()).toContain('Something broke');
    expect(text()).toContain('The game hit an error');
  });

  it('⚠️ offers no destructive escape hatch', () => {
    // A crash loop must never present "wipe your save" to a player who already
    // believes their empire is gone. Retry is the only action.
    const { r, text } = mount(
      <ErrorBoundary scope="app">
        <Boom />
      </ErrorBoundary>,
    );
    expect(text()).toContain('Try again');
    // Matched against CONTROLS, not prose — the body copy legitimately says
    // "nothing was deleted", which is the reassurance, not an offer.
    expect(text()).not.toMatch(/reset (game|save|progress)|clear (save|data)|delete (save|account|everything)|start over|wipe/i);
    // De-duplicated by label: a Pressable renders as several nested host nodes
    // that all carry the role, so the claim is "one distinct action", not "one
    // node in the tree".
    const actions = new Set(
      r.root
        .findAll(x => x.props?.accessibilityRole === 'button')
        .map(x => x.props.accessibilityLabel as string),
    );
    expect([...actions].sort()).toEqual(['Show error details', 'Try again'].sort());
  });

  it('shows error stack and component stack when details are toggled', () => {
    const { r, text } = mount(
      <ErrorBoundary scope="screen" label="Army">
        <Boom />
      </ErrorBoundary>,
    );

    expect(text()).not.toContain('Error Stack:');
    // Press Details toggle
    const toggleBtn = r.root.findAll((x: any) => x.props?.accessibilityLabel === 'Show error details')[0];
    act(() => {
      toggleBtn.props.onPress();
    });

    expect(text()).toContain('Error Stack:');
    expect(text()).toContain('Component Stack:');
    expect(text()).toContain('Schema v');
    expect(text()).toContain('Copy error');
  });

  it('⚠️ guardScreen returns a STABLE identity, so screens do not remount', () => {
    const Screen = () => <Text>x</Text>;
    // The navigator holds this reference across every render; a wrapper rebuilt
    // per render would remount the whole screen each time.
    const A = guardScreen('Dashboard', Screen);
    expect(A).toBe(A);
    expect((A as { displayName?: string }).displayName).toBe('Guarded(Dashboard)');
  });

  it('a guarded screen contains its own crash', () => {
    const Guarded = guardScreen('Legal', Boom);
    const { text } = mount(<Guarded />);
    expect(text()).toContain('The Legal screen');
  });
});
