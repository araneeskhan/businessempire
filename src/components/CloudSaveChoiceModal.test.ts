import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { CloudSaveChoiceModal, savePreview } from './CloudSaveChoiceModal';

const mockResolve = jest.fn();
const mockSync: any = { conflict: { userId: 'a', revision: 1, updatedAt: '2026-10-18T10:00:00Z', save: { money: '900', ownedProperties: { tower: { count: 3 } } } }, choiceOpen: true };
jest.mock('../hooks/useCloudSync', () => ({
  useSyncStore: Object.assign((read: any) => read(mockSync), { setState: (v: any) => Object.assign(mockSync, v) }),
  resolveCloudConflict: (...args: any[]) => mockResolve(...args),
}));
jest.mock('../store/authStore', () => ({ useAuthStore: (read: any) => read({ user: { id: 'a' } }) }));
jest.mock('../store/gameStore', () => ({ useGameStore: (read: any) => read({ money: 500, ownedProperties: { shop: { count: 1 } } }) }));
jest.mock('./ui3d', () => {
  const React = require('react'), { View, Text, Pressable } = require('react-native');
  const copy = (props: any) => React.createElement(Text, props, props.children);
  return { Surface3D: View, Caption: copy, ValueSm: copy,
    Modal3D: ({ visible, children, footer }: any) => visible ? React.createElement(View, { testID: 'save-modal' }, children, footer) : null,
    Btn3D: (props: any) => React.createElement(Pressable, { ...props, accessibilityLabel: props.label }, React.createElement(Text, {}, props.label)) };
});
let renderer: ReactTestRenderer;
const button = (label: string) => renderer.root.findAll(n => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
beforeEach(() => { jest.clearAllMocks(); mockSync.choiceOpen = true; mockSync.conflict.revision = 1; mockResolve.mockResolvedValue(true); jest.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(async () => { if (renderer) await act(async () => renderer.unmount()); jest.restoreAllMocks(); });
it('does not preselect or load progress; deferring preserves the conflict', async () => {
  await act(async () => { renderer = TestRenderer.create(React.createElement(CloudSaveChoiceModal, { visible: true })); });
  expect(button('Choose a save').props.disabled).toBe(true);
  expect(mockResolve).not.toHaveBeenCalled();
  await act(async () => button('Decide later').props.onPress());
  expect(mockSync.choiceOpen).toBe(false); expect(mockSync.conflict).not.toBeNull();
});
it('shows replacement direction, confirms explicitly, and resets a stale selection', async () => {
  await act(async () => { renderer = TestRenderer.create(React.createElement(CloudSaveChoiceModal, { visible: true })); });
  await act(async () => button('Cloud copy').props.onPress());
  expect(JSON.stringify(renderer.toJSON())).toContain('Cloud progress will replace the game on this device.');
  expect(mockResolve).not.toHaveBeenCalled();
  await act(async () => button('Load cloud progress').props.onPress());
  expect(mockResolve).toHaveBeenCalledWith('cloud');
  mockSync.conflict.revision = 2;
  await act(async () => renderer.update(React.createElement(CloudSaveChoiceModal, { visible: true })));
  expect(button('Choose a save').props.disabled).toBe(true);
});
it('shows recognizable empire details for each copy', async () => {
  mockSync.conflict.save.empireNamee = 'Harbor Empire';
  mockSync.conflict.save.xp = 200;
  mockSync.conflict.save.prestigeCount = 2;
  await act(async () => { renderer = TestRenderer.create(React.createElement(CloudSaveChoiceModal, { visible: true })); });
  const content = JSON.stringify(renderer.toJSON());
  expect(content).toContain('Harbor Empire');
  expect(content).toContain('Level');
  expect(content).toContain('Properties');
  expect(content).toContain('Prestige');
  expect(mockResolve).not.toHaveBeenCalled();
});
it('counts only valid owned-property quantities in a save preview', () => {
  expect(savePreview({ money: '900', ownedProperties: { a: { count: 3 }, b: { count: -5 }, c: null, d: { count: 'oops' } } })).toEqual({ cash: '$900', properties: 3 });
  expect(savePreview({ money: null, ownedProperties: null })).toEqual({ cash: '$0.00', properties: 0 });
});
