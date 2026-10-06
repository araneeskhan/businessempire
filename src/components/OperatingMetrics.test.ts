import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { OperatingMetrics } from './OperatingMetrics';
import type { TenantLease } from '../data/empireOperations';

const mockProperty = { id: 'apartment', count: 10, upgradeLevel: 0, hasManager: false, nextCost: 1000, upgradeCost: 1000, condition: 100 };
let mockState = { ownedProperties: { apartment: mockProperty }, livingDistricts: {}, tenantLeases: {} as Record<string, TenantLease>,
  legalDebt: 0, taxArrears: 0, loans: [], enterprises: [] };
jest.mock('../store/gameStore', () => ({ useGameStore: (selector: (s: typeof mockState) => unknown) => selector(mockState) }));
jest.mock('../context/ClockContext', () => ({ useScreenNow: () => 5000 }));
jest.mock('./ui3d', () => {
  const React = require('react'), { Text } = require('react-native');
  const copy = (props: any) => React.createElement(Text, {}, props.children);
  return { Caption: copy, Label: copy, ValueSm: copy, Bar3D: () => null };
});

let renderer: ReactTestRenderer | undefined;
function textOf(node: unknown): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  return node && typeof node === 'object' ? textOf((node as { children?: unknown }).children) : '';
}
beforeEach(() => { mockState = { ...mockState, tenantLeases: {}, livingDistricts: {} }; });
afterEach(async () => { if (renderer) await act(async () => renderer!.unmount()); renderer = undefined; });

it('renders owned property without a lease or district entry without crashing', async () => {
  await act(async () => { renderer = TestRenderer.create(React.createElement(OperatingMetrics)); });
  expect(textOf(renderer!.toJSON())).toContain('72% occupied / 0 active lease portfolios');
});
it('displays weighted occupancy and removes expired leases from the portfolio count', async () => {
  const lease: TenantLease = { segment: 'corporate', rent: 1, units: 5, occupancy: 1, service: 'full_service', signedAt: 1000, expiresAt: 10000 };
  mockState.tenantLeases = { apartment: lease };
  await act(async () => { renderer = TestRenderer.create(React.createElement(OperatingMetrics)); });
  expect(textOf(renderer!.toJSON())).toContain('86% occupied / 1 active lease portfolios');
  mockState.tenantLeases = { apartment: { ...lease, expiresAt: 5000 } };
  await act(async () => renderer!.update(React.createElement(OperatingMetrics, { key: 'expired' })));
  expect(textOf(renderer!.toJSON())).toContain('72% occupied / 0 active lease portfolios');
});
it('does not count leases for properties the player no longer owns', async () => {
  mockState.tenantLeases = { office: { segment: 'corporate', rent: 1, units: 5, occupancy: 1,
    service: 'full_service', signedAt: 1000, expiresAt: 10000 } };
  await act(async () => { renderer = TestRenderer.create(React.createElement(OperatingMetrics)); });
  expect(textOf(renderer!.toJSON())).toContain('72% occupied / 0 active lease portfolios');
});
