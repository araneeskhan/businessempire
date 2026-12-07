import React from 'react';
import Renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { AllianceDiscovery } from './AllianceDiscovery';

const mockRead = jest.fn(), mockCommand = jest.fn(), mockToast = jest.fn();
const mockAuth = { user: { id: 'player' } };
jest.mock('../../store/authStore', () => ({ useAuthStore: Object.assign((read: any) => read(mockAuth), { getState: () => mockAuth }) }));
jest.mock('../../lib/worldOperations', () => ({ readAllianceDirectory: (...args: any[]) => mockRead(...args), commandAllianceApplication: (...args: any[]) => mockCommand(...args) }));
jest.mock('../../lib/world', () => ({ worldRequestId: () => 'request-id' }));
jest.mock('../../i18n', () => ({ t: (s: string) => s, useLanguage: () => ({ code: 'en' }), localizedFont: () => ({}) }));
jest.mock('../../i18n/LocalizedText', () => ({ LocalizedMessage: ({ message, values }: any) => require('react').createElement(require('react-native').Text, {}, message.replace(/{{(\w+)}}/g, (_: string, key: string) => String(values[key]))) }));
jest.mock('../ui', () => ({ useToast: () => ({ show: mockToast }) }));
jest.mock('../ui/StatStrip', () => ({ StatStrip: ({ children }: any) => require('react').createElement(require('react-native').View, {}, children) }));
jest.mock('../army/armyShared', () => ({ Cell: ({ value, label }: any) => require('react').createElement(require('react-native').Text, {}, `${value} ${label}`) }));
jest.mock('../ui3d', () => {
  const React = require('react'), { View, Text, Pressable } = require('react-native');
  const text = (p: any) => React.createElement(Text, p, p.children);
  const Panel = Object.assign((p: any) => React.createElement(View, {}, p.children), { Row: (p: any) => React.createElement(View, {}, p.children) });
  return { Caption: text, ValueSm: text, Label: text, Panel, Input3D: () => null,
    IconBtn3D: (p: any) => React.createElement(Pressable, { onPress: p.onPress, accessibilityLabel: p.accessibilityLabel }), useInk: () => ({ good: '#123', muted: '#456', primary: '#789' }),
    Btn3D: (p: any) => React.createElement(Pressable, { ...p, accessibilityLabel: p.label }, React.createElement(Text, {}, p.label)) };
});
let renderer: ReactTestRenderer | undefined;
const button = (name: string) => renderer!.root.findAll(n => n.props.accessibilityLabel === name && typeof n.props.onPress === 'function')[0];
beforeEach(() => {
  jest.clearAllMocks(); mockAuth.user = { id: 'player' };
  mockRead.mockResolvedValue({ alliances: [{ id: 'alliance', name: 'Cedar', member_count: 3, power: 1200, applied: false }], requests: [] });
  mockCommand.mockResolvedValue({});
});
afterEach(async () => { if (renderer) await act(async () => renderer!.unmount()); renderer = undefined; });

it('lets a player apply to an alliance using its real server ID', async () => {
  const changed = jest.fn().mockResolvedValue(undefined);
  await act(async () => { renderer = Renderer.create(React.createElement(AllianceDiscovery, { member: false, offset: 0, onChanged: changed })); });
  expect(JSON.stringify(renderer!.toJSON())).toContain('Cedar');
  await act(async () => { button('Apply').props.onPress(); });
  expect(mockCommand).toHaveBeenCalledWith('apply', expect.objectContaining({ alliance_id: 'alliance', requested_at: expect.any(String) }), 'request-id');
  expect(changed).toHaveBeenCalled();
});
it('shows members the combined power of their own alliance', async () => {
  await act(async () => { renderer = Renderer.create(React.createElement(AllianceDiscovery, { member: true, allianceId: 'alliance', role: 'member', offset: 0, onChanged: async () => {} })); });
  const content = JSON.stringify(renderer!.toJSON());
  expect(content).toContain('1,200');
  expect(content).toContain('Alliance power');
  expect(button('Apply')).toBeUndefined();
});
it('lets officers review applicants without exposing review controls to members', async () => {
  mockRead.mockResolvedValue({ alliances: [], requests: [{ code: 'BE-BOB', name: 'Bob', created_at: '2026-10-28T00:00:00Z' }] });
  await act(async () => { renderer = Renderer.create(React.createElement(AllianceDiscovery, { member: true, role: 'officer', offset: 0, onChanged: async () => {} })); });
  await act(async () => { button('Accept').props.onPress(); });
  expect(mockCommand).toHaveBeenCalledWith('accept', expect.objectContaining({ code: 'BE-BOB' }), 'request-id');
  await act(async () => renderer!.update(React.createElement(AllianceDiscovery, { member: true, role: 'member', offset: 0, onChanged: async () => {} })));
  expect(button('Accept')).toBeUndefined();
});
it('reuses the same command receipt on a retry after a connection failure', async () => {
  mockCommand.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({});
  await act(async () => { renderer = Renderer.create(React.createElement(AllianceDiscovery, { member: false, offset: 0, onChanged: async () => {} })); });
  await act(async () => { button('Apply').props.onPress(); });
  await act(async () => { button('Apply').props.onPress(); });
  expect(mockCommand).toHaveBeenCalledTimes(2);
  expect(mockCommand.mock.calls[1]).toEqual(mockCommand.mock.calls[0]);
});
it('explains when the server lacks discovery without pretending that no alliances exist', async () => {
  mockRead.mockRejectedValue(new Error('The world server has not been installed yet.'));
  await act(async () => { renderer = Renderer.create(React.createElement(AllianceDiscovery, { member: false, offset: 0, onChanged: async () => {} })); });
  const text = JSON.stringify(renderer!.toJSON());
  expect(text).toContain('Alliance discovery is unavailable on this server.');
  expect(text).not.toContain('No alliances found.');
});
