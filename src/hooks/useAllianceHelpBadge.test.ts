import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { useAllianceHelpBadge } from './useAllianceHelpBadge';

const mockRead = jest.fn();
jest.mock('../lib/allianceHelp', () => ({ readAllianceHelp: () => mockRead() }));

let seen = -1;
function Probe({ on }: { on: boolean }) { seen = useAllianceHelpBadge(on); return null; }
const future = new Date(Date.now() + 600_000).toISOString();
const req = (over: object) => ({ job_id: 'j', kind: 'train', unit: null, count: null, upgrade_key: null, due_at: future,
  helps: 0, base_seconds: 600, help_seconds: 30, owner: 'A', mine: false, helped: false, ...over });

afterEach(() => { mockRead.mockReset(); seen = -1; });

it('counts only the requests you can still help with', async () => {
  mockRead.mockResolvedValue({ server_now: '', requests: [req({}), req({ job_id: 'k', mine: true }), req({ job_id: 'l', helped: true })] });
  let r: ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(React.createElement(Probe, { on: true })); });
  expect(seen).toBe(1);
  await act(async () => r!.unmount());
});

it('shows nothing for a guest and never calls the server', async () => {
  let r: ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(React.createElement(Probe, { on: false })); });
  expect(seen).toBe(0); expect(mockRead).not.toHaveBeenCalled();
  await act(async () => r!.unmount());
});

it('shows nothing when the read fails (no alliance, offline)', async () => {
  mockRead.mockRejectedValue(new Error('not in an alliance'));
  let r: ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(React.createElement(Probe, { on: true })); });
  expect(seen).toBe(0);
  await act(async () => r!.unmount());
});
