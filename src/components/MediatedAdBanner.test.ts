import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { AppState, Platform, type AppStateStatus } from 'react-native';
import { MediatedAdBanner } from './MediatedAdBanner';

const mockInitialize = jest.fn(async () => {});
const mockLoad = jest.fn(), mockDestroy = jest.fn();
let mockLinked = true;
jest.mock('../lib/adsSdk', () => {
  const React = require('react'), { View } = require('react-native');
  const Banner = React.forwardRef((props: any, ref: any) => {
    React.useImperativeHandle(ref, () => ({ loadAd: mockLoad, destroy: mockDestroy }));
    return React.createElement(View, { ...props, testID: 'levelplay-banner' });
  });
  return {
    initializeAdsSdk: () => mockInitialize(),
    loadAdsSdk: () => mockLinked ? { LevelPlayBannerAdView: Banner, LevelPlayAdSize: { BANNER: 'BANNER' } } : null,
  };
});
jest.mock('../lib/levelPlayConfig', () => ({ levelPlayConfig: () => ({
  appKey: '28a344a05', banner: '8mzbtr69byg88etf',
}) }));
jest.mock('./ui3d', () => ({ Caption: ({ children }: any) =>
  require('react').createElement(require('react-native').Text, {}, children) }));

const originalOS = Platform.OS, originalState = AppState.currentState;
let renderer: ReactTestRenderer | undefined, mockAppStateListener: ((state: AppStateStatus) => void) | undefined;
beforeEach(() => {
  Platform.OS = 'android'; AppState.currentState = 'active'; mockLinked = true; jest.clearAllMocks();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, callback) => {
    mockAppStateListener = callback;
    return { remove: jest.fn() };
  });
});
afterEach(async () => {
  if (renderer) await act(async () => renderer!.unmount());
  renderer = undefined; Platform.OS = originalOS; AppState.currentState = originalState; jest.restoreAllMocks();
});
async function render(visible: boolean) {
  await act(async () => { renderer = TestRenderer.create(React.createElement(MediatedAdBanner, { visible })); });
}
async function layout(width: number) {
  const container = renderer!.root.findAll(node => typeof node.props.onLayout === 'function')[0];
  await act(async () => container.props.onLayout({ nativeEvent: { layout: { width } } }));
}
function banner() { return renderer!.root.findAll(node => node.props.testID === 'levelplay-banner')[0]; }
it('does not initialize for hidden, web or unlinked screens', async () => {
  await render(false); expect(renderer!.toJSON()).toBeNull();
  await act(async () => renderer!.unmount()); Platform.OS = 'web'; await render(true);
  expect(renderer!.toJSON()).toBeNull();
  await act(async () => renderer!.unmount()); Platform.OS = 'android'; mockLinked = false; await render(true);
  expect(renderer!.toJSON()).toBeNull(); expect(mockInitialize).not.toHaveBeenCalled();
});
it('reserves 320x50, loads once on layout and destroys when the shop hides', async () => {
  await render(true); await layout(300); expect(mockInitialize).not.toHaveBeenCalled();
  await layout(340); expect(mockInitialize).toHaveBeenCalledTimes(1);
  expect(banner().props.adUnitId).toBe('8mzbtr69byg88etf');
  expect(banner().props.placementName).toBeNull();
  expect(banner().props.style).toMatchObject({ width: 320, height: 50 });
  await act(async () => { banner().props.onLayout(); banner().props.onLayout(); });
  expect(mockLoad).toHaveBeenCalledTimes(1);
  await act(async () => renderer!.update(React.createElement(MediatedAdBanner, { visible: false })));
  expect(renderer!.toJSON()).toBeNull(); expect(mockDestroy).toHaveBeenCalledTimes(1);
});
it('destroys failed banner inventory without interrupting gameplay', async () => {
  await render(true); await layout(340);
  await act(async () => banner().props.listener.onAdLoadFailed());
  expect(renderer!.root.findAll(node => node.props.testID === 'levelplay-banner')).toHaveLength(0);
  expect(mockDestroy).toHaveBeenCalledTimes(1);
});
it('destroys a banner in the background and recreates it on return', async () => {
  await render(true); await layout(340);
  await act(async () => mockAppStateListener?.('background'));
  expect(renderer!.toJSON()).toBeNull(); expect(mockDestroy).toHaveBeenCalledTimes(1);
  await act(async () => mockAppStateListener?.('active'));
  expect(banner()).toBeDefined();
});
it('reuses the existing ad view on ordinary rerenders instead of manually refreshing it', async () => {
  await render(true); await layout(340);
  await act(async () => banner().props.onLayout());
  await act(async () => renderer!.update(React.createElement(MediatedAdBanner, { visible: true, compact: true })));
  expect(mockInitialize).toHaveBeenCalledTimes(1);
  expect(mockLoad).toHaveBeenCalledTimes(1);
  expect(mockDestroy).not.toHaveBeenCalled();
});
it('contains native load errors and destroys the failed view', async () => {
  await render(true); await layout(340);
  mockLoad.mockImplementationOnce(() => { throw new Error('native view detached'); });
  await act(async () => banner().props.onLayout());
  expect(banner()).toBeUndefined(); expect(mockDestroy).toHaveBeenCalledTimes(1);
});
it('does not let a native destroy error interrupt closing the banner', async () => {
  await render(true); await layout(340);
  mockDestroy.mockImplementationOnce(() => { throw new Error('already destroyed'); });
  await act(async () => renderer!.update(React.createElement(MediatedAdBanner, { visible: false })));
  expect(renderer!.toJSON()).toBeNull();
});
