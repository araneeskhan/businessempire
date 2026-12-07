import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

const NOW = Date.parse('2026-12-01T12:00:00Z');
jest.mock('../../lib/analytics', () => ({ track: jest.fn(), initAnalytics: jest.fn(), trackAppOpen: jest.fn() }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('../../context/ClockContext', () => ({ useScreenNow: () => Date.parse('2026-12-01T12:00:00Z') }));
const mockShow = jest.fn();
jest.mock('../ui', () => ({ useToast: () => ({ show: mockShow }) }));
const mockRead = jest.fn(), mockAsk = jest.fn(), mockGive = jest.fn();
jest.mock('../../lib/allianceHelp', () => ({
  readAllianceHelp: (...a: unknown[]) => mockRead(...a), askAllianceHelp: (...a: unknown[]) => mockAsk(...a), giveAllianceHelp: (...a: unknown[]) => mockGive(...a),
}));
jest.mock('../ui3d', () => {
  const React = require('react'), { Text, View, Pressable } = require('react-native');
  const text = ({ children }: any) => React.createElement(Text, {}, children);
  const Panel = Object.assign(({ children }: any) => React.createElement(View, {}, children), { Row: ({ children }: any) => React.createElement(View, {}, children) });
  return { Caption: text, Label: text, ValueSm: text, Panel, Bar3D: () => null,
    Btn3D: ({ label, onPress, disabled }: any) => React.createElement(Pressable, { accessibilityRole: 'button', accessibilityLabel: label, onPress, disabled }, React.createElement(Text, {}, label)) };
});
import { AllianceHelpPanel } from './AllianceHelpPanel';
import type { WorldJob } from '../../data/world';

const at = (s: number) => new Date(NOW + s * 1000).toISOString();
const request = (over: object) => ({ job_id: 'r1', kind: 'train', unit: 'infantry', count: 20, upgrade_key: null, due_at: at(600),
  helps: 2, base_seconds: 3600, help_seconds: 72, owner: 'iris', mine: false, helped: false, ...over });
const myJob = { id: 'j1', kind: 'heal', status: 'outbound', started_at: at(-60), due_at: at(240), unit: 'infantry', count: 4 } as WorldJob;

const texts = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
const buttons = (r: ReactTestRenderer) => r.root.findAll(n => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function');

beforeEach(() => { mockRead.mockReset(); mockAsk.mockReset(); mockGive.mockReset(); mockShow.mockReset(); });

it('asks for help on a running job and helps a member once', async () => {
  mockRead.mockResolvedValue({ server_now: '', requests: [request({}), request({ job_id: 'r2', owner: 'jade', helped: true })] });
  let r!: ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(React.createElement(AllianceHelpPanel, { jobs: [myJob], inAlliance: true, offset: 0, refreshWorld: async () => {} })); });
  expect(texts(r)).toContain('iris');
  const [help, helped, ask] = buttons(r);
  expect(help.props.accessibilityLabel).toMatch(/1m 12s|72/);
  expect(helped.props.disabled).toBe(true);
  expect(ask.props.accessibilityLabel).toBe('Ask');

  mockGive.mockResolvedValue({ job_id: 'r1', helps: 3, helped: true, seconds: 72 });
  await act(async () => help.props.onPress());
  expect(mockGive).toHaveBeenCalledWith('r1');

  mockAsk.mockResolvedValue({ job_id: 'j1', helps: 0, asked: true });
  mockRead.mockResolvedValue({ server_now: '', requests: [request({ job_id: 'j1', kind: 'heal', count: 4, mine: true, helps: 0 })] });
  await act(async () => buttons(r).find(b => b.props.accessibilityLabel === 'Ask')!.props.onPress());
  expect(mockAsk).toHaveBeenCalledWith('j1');
  // once asked, the job moves to "Your requests" and is no longer offered
  expect(buttons(r).some(b => b.props.accessibilityLabel === 'Ask')).toBe(false);
  await act(async () => r.unmount());
});

it('outside an alliance it never calls the server', async () => {
  let r!: ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(React.createElement(AllianceHelpPanel, { jobs: [myJob], inAlliance: false, offset: 0, refreshWorld: async () => {} })); });
  expect(mockRead).not.toHaveBeenCalled();
  expect(buttons(r)).toHaveLength(0);
  await act(async () => r.unmount());
});
