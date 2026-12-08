import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

jest.mock('../../lib/analytics', () => ({ track: jest.fn(), initAnalytics: jest.fn(), trackAppOpen: jest.fn() }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('../ui', () => ({ useToast: () => ({ show: jest.fn() }) }));
jest.mock('../../lib/comms', () => ({ blockSocialPlayer: jest.fn(async () => ({})) }));
const mockRead = jest.fn(), mockSend = jest.fn(), mockReport = jest.fn();
jest.mock('../../lib/worldChat', () => ({
  readWorldChat: (...a: unknown[]) => mockRead(...a), sendWorldChat: (...a: unknown[]) => mockSend(...a), reportWorldChat: (...a: unknown[]) => mockReport(...a),
}));
jest.mock('../ui3d', () => {
  const React = require('react'), { View, Text, Pressable } = require('react-native');
  const text = ({ children }: any) => React.createElement(Text, {}, children);
  return { Caption: text, Label: text, useInk: () => ({ primary: '#000', muted: '#888' }),
    Well: ({ children }: any) => React.createElement(View, {}, children),
    IconBtn3D: ({ accessibilityLabel, onPress, disabled }: any) => React.createElement(Pressable, { accessibilityRole: 'button', accessibilityLabel, onPress, disabled }),
    Btn3D: ({ label, onPress, disabled }: any) => React.createElement(Pressable, { accessibilityRole: 'button', accessibilityLabel: label, onPress, disabled }, React.createElement(Text, {}, label)) };
});
import { WorldChatPanel } from './WorldChatPanel';
import { useGameStore } from '../../store/gameStore';

const m = (id: number, code: string, body: string, mine = false) => ({ id, body, created_at: '2026-11-30T10:00:00Z', sender: code, sender_code: code, mine });

beforeEach(() => {
  mockRead.mockReset(); mockSend.mockReset(); mockReport.mockReset();
  useGameStore.setState({ chatMutedCodes: [] } as never);
  mockRead.mockResolvedValue({ server_now: '', world_id: 1, messages: [m(1, 'AAA', 'hello'), m(2, 'BBB', 'spam spam')] });
});

const texts = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
const press = (r: ReactTestRenderer, label: string, i = 0) =>
  r.root.findAll(n => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[i].props.onPress();

it('loads messages, mutes a player locally, and sends a trimmed message once', async () => {
  let r!: ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(React.createElement(WorldChatPanel)); });
  expect(texts(r)).toContain('spam spam');
  await act(async () => r.root.findAll(n => n.props.accessibilityHint === 'Show message actions' && typeof n.props.onPress === 'function')[1].props.onPress());
  await act(async () => press(r, 'Mute'));
  expect(useGameStore.getState().chatMutedCodes).toEqual(['BBB']);
  expect(texts(r)).not.toContain('spam spam');

  mockSend.mockResolvedValue({ id: 3 });
  mockRead.mockResolvedValue({ server_now: '', world_id: 1, messages: [m(3, 'ME', 'hi all', true)] });
  const input = r.root.findAll(n => n.props.accessibilityLabel === 'World chat message' && typeof n.props.onChangeText === 'function')[0];
  await act(async () => input.props.onChangeText('  hi all  '));
  await act(async () => press(r, 'Send'));
  expect(mockSend).toHaveBeenCalledTimes(1);
  expect(mockSend.mock.calls[0][0]).toBe('hi all');
  expect(mockRead).toHaveBeenLastCalledWith(2);
  expect(texts(r)).toContain('hi all');
  await act(async () => r.unmount());
});
