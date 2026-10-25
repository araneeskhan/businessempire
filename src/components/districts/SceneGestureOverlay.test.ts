import React from 'react';
import Renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { PanResponder, Pressable, type GestureResponderEvent, type PanResponderCallbacks, type PanResponderGestureState } from 'react-native';
import { SceneGestureOverlay, SceneLabel } from './SceneGestureOverlay';

const touch = (...points: number[][]) => ({ nativeEvent: { touches: points.map(([pageX, pageY]) => ({ pageX, pageY })) } }) as GestureResponderEvent;
const movement = (dx: number, dy = 0) => ({ dx, dy }) as PanResponderGestureState;
let tree: ReactTestRenderer, handlers: PanResponderCallbacks;
const pan = jest.fn(), zoom = jest.fn(), open = jest.fn();
// The memoized native Pressable is below SceneLabel; call its guarded handler.
const press = () => tree.root.findAll(node => node.props.testID === 'building' && typeof node.props.onPress === 'function').at(-1)!.props.onPress({});

beforeEach(async () => {
  jest.clearAllMocks();
  const create = jest.spyOn(PanResponder, 'create');
  await act(async () => { tree = Renderer.create(React.createElement(SceneGestureOverlay,
    { testID: 'labels', onPan: pan, onZoom: zoom }, React.createElement(SceneLabel, { testID: 'building', onPress: open }))); });
  handlers = create.mock.calls[0][0];
});
afterEach(async () => { await act(async () => tree.unmount()); jest.restoreAllMocks(); });

it('lets short taps reach buildings and only captures movement beyond touch slop', () => {
  const event = touch([100, 100]);
  expect(handlers.onStartShouldSetPanResponderCapture!(event, movement(0))).toBe(false);
  expect(handlers.onMoveShouldSetPanResponderCapture!(event, movement(3, 3))).toBe(false);
  expect(handlers.onMoveShouldSetPanResponderCapture!(event, movement(7))).toBe(true);
  press();
  expect(open).toHaveBeenCalledTimes(1); expect(pan).not.toHaveBeenCalled();
  expect(tree.root.findAll(node => node.props.testID === 'labels')[1].props.pointerEvents).toBe('box-none');
});

it('pans from label touches and never opens a building on drag release', () => {
  handlers.onStartShouldSetPanResponderCapture!(touch([93, 100]), movement(0));
  handlers.onPanResponderGrant!(touch([100, 100]), movement(0));
  handlers.onPanResponderMove!(touch([130, 120]), movement(37, 20));
  handlers.onPanResponderMove!(touch([140, 115]), movement(47, 15));
  expect(pan.mock.calls).toEqual([[7, 0], [30, 20], [10, -5]]);
  handlers.onPanResponderRelease!(touch(), movement(47, 15));
  press();
  expect(open).not.toHaveBeenCalled(); expect(zoom).not.toHaveBeenCalled();
  handlers.onStartShouldSetPanResponderCapture!(touch([140, 115]), movement(0));
  press();
  expect(open).toHaveBeenCalledTimes(1);
});

it('keeps the initial travel of a quick swipe even when no further move arrives', () => {
  handlers.onStartShouldSetPanResponderCapture!(touch([100, 100]), movement(0));
  handlers.onPanResponderGrant!(touch([140, 120]), movement(0));
  handlers.onPanResponderRelease!(touch(), movement(40, 20));
  press();
  expect(pan).toHaveBeenCalledTimes(1); expect(pan).toHaveBeenCalledWith(40, 20);
  expect(open).not.toHaveBeenCalled();
});

it('zooms and pans with two fingers, rebasing when the finger count changes', () => {
  expect(handlers.onStartShouldSetPanResponderCapture!(touch([100, 100], [200, 100]), movement(0))).toBe(true);
  handlers.onPanResponderGrant!(touch([100, 100], [200, 100]), movement(0));
  handlers.onPanResponderMove!(touch([90, 110], [230, 110]), movement(0));
  expect(zoom).toHaveBeenLastCalledWith(.32); expect(pan).toHaveBeenLastCalledWith(10, 10);
  pan.mockClear(); zoom.mockClear();
  handlers.onPanResponderMove!(touch([90, 110]), movement(0));
  expect(pan).not.toHaveBeenCalled(); expect(zoom).not.toHaveBeenCalled();
  handlers.onPanResponderMove!(touch([105, 115]), movement(0));
  expect(pan).toHaveBeenLastCalledWith(15, 5);
  handlers.onPanResponderMove!(touch([105, 115], [300, 115]), movement(0));
  expect(pan).toHaveBeenCalledTimes(1); expect(zoom).not.toHaveBeenCalled();
});

it('drops cancelled gestures and keeps callbacks fresh without recreating the responder', async () => {
  const nextPan = jest.fn();
  await act(async () => tree.update(React.createElement(SceneGestureOverlay,
    { testID: 'labels', onPan: nextPan, onZoom: zoom }, React.createElement(Pressable, { onPress: open }))));
  expect(PanResponder.create).toHaveBeenCalledTimes(1);
  handlers.onPanResponderGrant!(touch([10, 10]), movement(0));
  handlers.onPanResponderMove!(touch([30, 20]), movement(20, 10));
  expect(nextPan).toHaveBeenLastCalledWith(20, 10); expect(pan).not.toHaveBeenCalled();
  handlers.onPanResponderTerminate!(touch(), movement(0));
  handlers.onPanResponderMove!(touch(), movement(0));
  expect(nextPan).toHaveBeenCalledTimes(1); expect(open).not.toHaveBeenCalled();
});
