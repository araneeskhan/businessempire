import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import * as RN from 'react-native';
import { NavigationRouteContext } from '@react-navigation/native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { MonetizedTabBar } from '../navigation/MonetizedTabBar';
import { GameModal, useOverlayDismissal } from './GameModal';
import { useBannerPlacement } from '../hooks/useBannerPlacement';
import { BANNER_PLACEMENTS, BANNER_DOCK_HEIGHT, bannerFitsScreen, bannerForRoute, blockBanners, getBannerState, requestBanner } from '../lib/bannerPlacement';
import { setAdPresentation } from '../lib/adPresentation';

let mockLinked = true, mockBanner = 'banner-unit', mockTutorial = 100;
jest.mock('../navigation/TabBar3D', () => ({ TabBar3D: () => null, TAB_BAR_TOTAL_H: 70, TAB_BAR_MIN_BOTTOM_PADDING: 10 }));
jest.mock('../components/ui/CoachmarkOverlay', () => ({ TUTORIAL_DONE: 9 }));
jest.mock('../hooks/useTabBadges', () => ({ useTabBadges: () => ({ Empire: 0, Army: 0, Crime: 0, Legal: 0, Portfolio: 0, HQ: 0 }) }));
jest.mock('../store/gameStore', () => ({ useGameStore: (selector: any) => selector({ tutorialStep: mockTutorial }) }));
jest.mock('../lib/adsSdk', () => ({ loadAdsSdk: () => mockLinked ? {} : null }));
jest.mock('../lib/levelPlayConfig', () => ({ levelPlayConfig: () => ({ appKey: 'app', banner: mockBanner }) }));
jest.mock('./MediatedAdBanner', () => ({ MediatedAdBanner: ({ visible }: { visible: boolean }) => visible
  ? require('react').createElement(require('react-native').View, { testID: 'native-banner-owner' }) : null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 20, left: 0, right: 0 }) }));

const originalOS = RN.Platform.OS, originalState = RN.AppState.currentState;
let renderer: ReactTestRenderer | undefined;
const releases: (() => void)[] = [];
let appChanged: (state: RN.AppStateStatus) => void;
const keyboardEvents: Record<string, () => void> = {};
const dimensions = { width: 390, height: 844, scale: 1, fontScale: 1 };
const props = (routeKey = 'portfolio'): BottomTabBarProps => ({ state: { index: 0, routes: [{ key: routeKey, name: 'Portfolio' }] } } as unknown as BottomTabBarProps);
const ads = () => renderer!.root.findAll(node => node.props.testID === 'native-banner-owner' && node.type === RN.View);
const docks = () => renderer!.root.findAll(node => node.props.testID === 'game-banner-dock' && node.type === RN.View);
function request(route: string, placement: typeof BANNER_PLACEMENTS[number] = 'portfolioStats') {
  releases.push(requestBanner(Symbol(), route, placement));
}
async function render(route = 'portfolio') { await act(async () => { renderer = TestRenderer.create(React.createElement(MonetizedTabBar, props(route))); }); }
beforeEach(() => {
  RN.Platform.OS = 'android'; RN.AppState.currentState = 'active';
  mockLinked = true; mockBanner = 'banner-unit'; mockTutorial = 100;
  dimensions.width = 390; dimensions.height = 844;
  setAdPresentation('idle');
  jest.spyOn(require('react-native'), 'useWindowDimensions').mockImplementation(() => dimensions);
  jest.spyOn(RN.AppState, 'addEventListener').mockImplementation((_, listener) => { appChanged = listener; return { remove: jest.fn() }; });
  jest.spyOn(RN.Keyboard, 'addListener').mockImplementation((name, listener) => {
    keyboardEvents[name] = listener as () => void;
    return { remove: jest.fn() } as unknown as ReturnType<typeof RN.Keyboard.addListener>;
  });
});
afterEach(async () => {
  await act(async () => { renderer?.unmount(); }); renderer = undefined;
  releases.splice(0).forEach(release => release());
  setAdPresentation('idle'); RN.Platform.OS = originalOS; RN.AppState.currentState = originalState;
  jest.restoreAllMocks();
  expect(getBannerState().blockers.size).toBe(0);
  expect(getBannerState().requests).toHaveLength(0);
});

it('allocates exactly one banner for the focused route, ignoring retained screens', async () => {
  request('hq', 'hqResearch'); request('portfolio'); request('empire', 'warehouse');
  await render(); expect(ads()).toHaveLength(1);
  expect(docks()).toHaveLength(1);
  expect(docks()[0].props.style[0].height).toBe(BANNER_DOCK_HEIGHT);
  await act(async () => renderer!.update(React.createElement(MonetizedTabBar, props('crime'))));
  expect(ads()).toHaveLength(0); expect(docks()).toHaveLength(0);
  await act(async () => renderer!.update(React.createElement(MonetizedTabBar, props('hq'))));
  expect(ads()).toHaveLength(1);
});
it.each(BANNER_PLACEMENTS)('registers approved placement %s without multiplying native views', async placement => {
  request('portfolio', placement); await render(); expect(ads()).toHaveLength(1);
});
it('suspends the banner through nested dialogs and restores only after all close', async () => {
  request('portfolio'); await render();
  let closeA!: () => void, closeB!: () => void;
  await act(async () => { closeA = blockBanners(Symbol()); closeB = blockBanners(Symbol()); });
  expect(ads()).toHaveLength(0); expect(docks()).toHaveLength(1);
  await act(async () => closeA()); expect(ads()).toHaveLength(0);
  await act(async () => closeB()); expect(ads()).toHaveLength(1);
});
it('ignores in-tree confirmations retained on a different tab', async () => {
  request('portfolio');
  releases.push(blockBanners(Symbol(), 'hq'));
  await render(); expect(ads()).toHaveLength(1);
  let close!: () => void;
  await act(async () => { close = blockBanners(Symbol(), 'portfolio'); });
  expect(ads()).toHaveLength(0);
  await act(async () => close()); expect(ads()).toHaveLength(1);
});
it('blocks only visible native modals and cleans up on unmount', async () => {
  await act(async () => { renderer = TestRenderer.create(React.createElement(GameModal, { visible: false })); });
  expect(getBannerState().blockers.size).toBe(0);
  await act(async () => renderer!.update(React.createElement(GameModal, { visible: true })));
  expect(getBannerState().blockers.size).toBe(1);
  await act(async () => renderer!.update(React.createElement(GameModal, { visible: false })));
  expect(getBannerState().blockers.size).toBe(0);
});
it('routes native Back through the visible confirmation before dismissing its parent dialog', async () => {
  const closeDialog = jest.fn(), closeConfirmation = jest.fn();
  function Confirmation({ visible }: { visible: boolean }) {
    useOverlayDismissal(visible, closeConfirmation);
    return null;
  }
  const modal = (visible: boolean) => React.createElement(GameModal, { visible: true, onRequestClose: closeDialog },
    React.createElement(Confirmation, { visible }));
  await act(async () => { renderer = TestRenderer.create(modal(true)); });
  await act(async () => renderer!.root.findAll(node => node.type === RN.Modal)[0].props.onRequestClose());
  expect(closeConfirmation).toHaveBeenCalledTimes(1);
  expect(closeDialog).not.toHaveBeenCalled();
  await act(async () => renderer!.update(modal(false)));
  await act(async () => renderer!.root.findAll(node => node.type === RN.Modal)[0].props.onRequestClose());
  expect(closeDialog).toHaveBeenCalledTimes(1);
});

it('releases a section request on subsection changes and unmount', async () => {
  function Section({ warehouse }: { warehouse: boolean }) { useBannerPlacement(warehouse ? 'warehouse' : null); return null; }
  const tree = (warehouse: boolean) => React.createElement(NavigationRouteContext.Provider,
    { value: { key: 'empire', name: 'Empire' } }, React.createElement(Section, { warehouse }));
  await act(async () => { renderer = TestRenderer.create(tree(true)); });
  expect(bannerForRoute(getBannerState(), 'empire')).toBe('warehouse');
  await act(async () => renderer!.update(tree(false)));
  expect(bannerForRoute(getBannerState(), 'empire')).toBeNull();
  await act(async () => renderer!.update(tree(true)));
  await act(async () => renderer!.unmount()); renderer = undefined;
  expect(getBannerState().requests).toHaveLength(0);
});
it('hides ads during full-screen ads, backgrounding and keyboard input without moving the navigation rail', async () => {
  request('portfolio'); await render();
  const initialHeight = renderer!.root.findAll(node => node.type === RN.View)[0].props.style.height;
  for (const phase of ['loading', 'showing', 'confirming'] as const) {
    await act(async () => setAdPresentation(phase)); expect(ads()).toHaveLength(0);
  }
  await act(async () => setAdPresentation('idle')); expect(ads()).toHaveLength(1);
  await act(async () => appChanged('background')); expect(ads()).toHaveLength(0);
  await act(async () => appChanged('active')); expect(ads()).toHaveLength(1);
  await act(async () => keyboardEvents.keyboardDidShow()); expect(ads()).toHaveLength(0);
  expect(renderer!.root.findAll(node => node.type === RN.View)[0].props.style.height).toBe(initialHeight);
  await act(async () => keyboardEvents.keyboardDidHide()); expect(ads()).toHaveLength(1);
});
it.each(['web', 'unlinked', 'unconfigured', 'tutorial', 'narrow', 'short'] as const)('does not reserve empty ad space for %s', async reason => {
  request('portfolio');
  if (reason === 'web') RN.Platform.OS = 'web';
  if (reason === 'unlinked') mockLinked = false;
  if (reason === 'unconfigured') mockBanner = '';
  if (reason === 'tutorial') mockTutorial = 2;
  if (reason === 'narrow') dimensions.width = 320;
  if (reason === 'short') dimensions.height = 580;
  await render(); expect(ads()).toHaveLength(0); expect(docks()).toHaveLength(0);
});
it.each([[390, 844, true], [768, 1024, true], [1280, 800, true], [844, 390, false], [320, 568, false], [NaN, 800, false]])(
  'bounds banner space on a %s by %s viewport', (width, height, expected) => {
    expect(bannerFitsScreen(width as number, height as number)).toBe(expected);
  });
