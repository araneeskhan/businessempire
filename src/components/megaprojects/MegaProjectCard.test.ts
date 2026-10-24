import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet } from 'react-native';
import { MegaProjectCard } from './MegaProjectCard';
import { MEGA_PROJECTS_CATALOG, type MegaProjectState } from '../../data/megaProjects';
import { D } from '../../lib/num';
import { resolveMaterial, themes } from '../../theme/skin';

const NOW = Date.UTC(2026, 9, 3, 12), def = MEGA_PROJECTS_CATALOG.deepwater_cargo_port;
let mockTheme = 'light';
let mockState = {
  megaProjects: {} as Record<string, MegaProjectState>, warehouseStock: { steel: 250, refined_fuel: 120 }, facilities: {},
  money: D(10_000_000), politicalCapital: 10, heat: 90, getWarehouseCapacity: () => 1000,
  startProjectStage: jest.fn().mockReturnValue({ success: true }), claimCompletedStage: jest.fn().mockReturnValue(true), resolveProtest: jest.fn().mockReturnValue(true),
};
const mockToast = { show: jest.fn() };
jest.mock('../../store/gameStore', () => ({ useGameStore: Object.assign((selector: (s: typeof mockState) => unknown) => selector(mockState), { getState: () => mockState }) }));
jest.mock('../../theme/skinTheme', () => ({ useSkinThemeName: () => mockTheme }));
jest.mock('../../context/ClockContext', () => ({ useScreenNow: () => Date.UTC(2026, 9, 3, 12) }));
jest.mock('../ui3d', () => {
  const React = require('react'), { View, Text, Pressable } = require('react-native');
  const { resolveMaterial, themes } = require('../../theme/skin');
  const button = (props: any) => React.createElement(Pressable, props, props.icon, props.children ?? React.createElement(Text, {}, props.label));
  return {
    Panel: (props: any) => React.createElement(View, { style: [{ backgroundColor: resolveMaterial(props.tone ?? themes[mockTheme].panel).face[0] }, props.style] },
      props.title && React.createElement(Text, {}, props.title), React.createElement(View, { style: props.bodyStyle }, props.children)),
    Btn3D: button, IconBtn3D: button, T3D: (props: any) => React.createElement(Text, props, props.children),
    Bar3D: (props: any) => React.createElement(View, props),
    Tabs3D: (props: any) => React.createElement(View, {}, props.tabs.map((tab: any) => React.createElement(Pressable,
      { key: tab.key, accessibilityLabel: tab.label, onPress: () => props.onChange(tab.key) }, React.createElement(Text, {}, tab.label)))),
  };
});
jest.mock('../ui', () => {
  const React = require('react'), { View } = require('react-native');
  return { useToast: () => mockToast, ConfirmDialog: (props: { visible: boolean }) => props.visible ? React.createElement(View, { ...props, testID: 'confirmation' }) : null };
});
jest.mock('lucide-react-native', () => {
  const icons: Record<string, () => null> = {};
  for (const name of ['Anchor', 'ArrowRight', 'Check', 'ChevronDown', 'ChevronUp', 'Clock3', 'Factory', 'Flag', 'Landmark', 'Megaphone', 'Package', 'Plane', 'ShieldAlert', 'TrainFront', 'Zap', 'Rocket']) icons[name] = () => null;
  return icons;
});
let renderer: ReactTestRenderer | undefined, quiet: jest.SpyInstance;
function textOf(node: unknown): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join(' ');
  return node && typeof node === 'object' ? textOf((node as { children?: unknown }).children) : '';
}
const text = () => textOf(renderer!.toJSON());
const button = (label: string) => renderer!.root.findAll(n => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
const render = async () => { await act(async () => { renderer = TestRenderer.create(React.createElement(MegaProjectCard, { def, status: 'Available', expanded: true, onToggle: jest.fn(), onOpenIndustry: jest.fn() })); }); };
beforeEach(() => {
  mockTheme = 'light'; mockState = { ...mockState, megaProjects: {}, warehouseStock: { steel: 250, refined_fuel: 120 }, money: D(10_000_000), politicalCapital: 10, heat: 90, getWarehouseCapacity: () => 1000 };
  jest.clearAllMocks(); quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(async () => { if (renderer) await act(async () => renderer!.unmount()); renderer = undefined; quiet.mockRestore(); });

it('requires an explicit contract confirmation and consumes through the existing action', async () => {
  await render(); expect(button('Award phase 1').props.disabled).toBe(false);
  await act(async () => button('Award phase 1').props.onPress()); expect(mockState.startProjectStage).not.toHaveBeenCalled();
  const dialog = renderer!.root.findAll(n => n.props.testID === 'confirmation')[0];
  await act(async () => dialog.props.onConfirm()); expect(mockState.startProjectStage).toHaveBeenCalledWith(def.id);
});
it('lets players preview later phases without awarding out of order', async () => {
  await render(); await act(async () => button('Phase 2').props.onPress());
  expect(text()).toContain('Automated Container Gantries'); expect(text()).toContain('Preview only');
  expect(button('Award phase 2')).toBeUndefined(); expect(mockState.startProjectStage).not.toHaveBeenCalled();
});
it('shows material and warehouse shortfalls and a useful factory plan', async () => {
  mockState.warehouseStock = { steel: 0, refined_fuel: 0 }; mockState.getWarehouseCapacity = () => 150;
  await render(); expect(button('Award phase 1').props.disabled).toBe(true); expect(text()).toContain('370');
  await act(async () => button('Production plan').props.onPress());
  expect(text()).toContain('Commission factory'); expect(text()).toContain('base batches'); expect(button('Heavy Industry')).toBeDefined();
  mockState.getWarehouseCapacity = () => 1000;
});
it('renders frozen construction and disables unaffordable blockade responses', async () => {
  mockState.money = D(0); mockState.megaProjects = { [def.id]: { id: def.id, status: 'constructing', currentStage: 0,
    stageStartedAt: NOW - 20 * 60_000, stageDurationMs: def.stages[0].durationMs, protestStatus: 'active', protestStartedAt: NOW - 6.5 * 60_000 } };
  await render(); expect(text()).toContain('Coastal Preservation Protest'); expect(text()).toContain('Resumes automatically');
  expect(button('Community settlement / $500K').props.disabled).toBe(true);
  expect(button('Political mediation / 15 capital').props.disabled).toBe(true); expect(button('Force access / +20 heat').props.disabled).toBe(true);
  expect(button('Commission phase')).toBeUndefined();
});
it.each(['light', 'dark'])('uses readable %s surfaces and phase-scaled benefits', async theme => {
  mockTheme = theme; mockState.megaProjects = { [def.id]: { id: def.id, status: 'unstarted', currentStage: 1 } };
  await render(); expect(text()).toContain('- 8.3%');
  const color = resolveMaterial(themes[theme as 'light' | 'dark'].panel).face[0];
  expect(renderer!.root.findAll(n => n.props.style && StyleSheet.flatten(n.props.style)?.backgroundColor === color).length).toBeGreaterThan(0);
  expect(mockState.startProjectStage).not.toHaveBeenCalled();
});
