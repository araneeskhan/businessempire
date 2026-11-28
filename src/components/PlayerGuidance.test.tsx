import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { View, Text, StyleSheet } from 'react-native';
import { AdvancedOptions } from './AdvancedOptions';
import { GuideViewSwitch } from './GuideViewSwitch';
import { NextStepCard } from './NextStepCard';
import { ProgressiveTabs } from './ProgressiveTabs';
import { D } from '../lib/num';
import { GUIDANCE_TRANSLATIONS } from '../i18n/guidanceCatalog';
import { LANGUAGES } from '../i18n/languages';
import { setLanguage, t } from '../i18n';

const mockSetMode = jest.fn();
let mockGuided = true;
const mockState = { money: D(5000), xp: 0, prestigeCount: 0, ownedProperties: {}, ownedFleets: {}, facilities: {},
  activeContracts: [], stockHoldings: {}, enterprises: [], pendingPropertyPurchases: {}, propertyUpgrades: {}, propertyRefurbishments: {} };
jest.mock('../hooks/useGuidedView', () => ({ useGuidedView: () => ({ guided: mockGuided, setMode: mockSetMode }) }));
jest.mock('../store/gameStore', () => ({ useGameStore: (select: any) => select(mockState) }));
jest.mock('../store/slices/propertiesSlice', () => ({ getActivePropertyDiscount: () => 0, propertyUpgradeDiscount: () => 0 }));
jest.mock('./PropertyWorkProgress', () => ({ PropertyWorkProgress: () => null }));
jest.mock('./PropertyDetailModal', () => {
  const React = require('react'), { View } = require('react-native');
  return { PropertyDetailModal: (props: any) => React.createElement(View, { testID: 'review', ...props }) };
});
jest.mock('./ui3d', () => {
  const React = require('react'), { View, Text, Pressable } = require('react-native');
  const { t } = require('../i18n');
  const type = (props: any) => React.createElement(Text, {}, typeof props.children === 'string' && props.localize ? t(props.children) : props.children);
  return { Panel: ({ children }: any) => React.createElement(View, {}, children),
    T3D: type, Caption: type, Label: type, useInk: () => ({ primary: '#123', good: '#080', muted: '#777' }),
    Btn3D: (p: any) => React.createElement(Pressable, { accessibilityLabel: p.label, onPress: p.onPress }, React.createElement(Text, {}, p.label)),
    Tabs3D: (p: any) => React.createElement(View, {}, p.tabs.map((tab: any) => React.createElement(Pressable,
      { key: tab.key, accessibilityLabel: tab.label, accessibilityState: { selected: p.active === tab.key }, onPress: () => p.onChange(tab.key) }))) };
});

let renderer: ReactTestRenderer | undefined;
const button = (name: string) => renderer!.root.findAll(n => n.props.accessibilityLabel === name && typeof n.props.onPress === 'function')[0];
beforeEach(async () => { mockGuided = true; mockSetMode.mockClear(); await setLanguage('en'); });
afterEach(async () => { if (renderer) await act(async () => renderer!.unmount()); renderer = undefined; });

it('hides advanced controls until opened and exposes expansion for accessibility', async () => {
  await act(async () => { renderer = TestRenderer.create(<AdvancedOptions><Text>Advanced child</Text></AdvancedOptions>); });
  expect(renderer!.root.findAll(n => n.props.children === 'Advanced child')).toHaveLength(0);
  expect(button('More options').props.accessibilityState.expanded).toBe(false);
  await act(async () => button('More options').props.onPress());
  expect(renderer!.root.findAll(n => n.props.children === 'Advanced child').length).toBeGreaterThan(0);
  expect(button('More options').props.accessibilityState.expanded).toBe(true);
  await act(async () => button('More options').props.onPress());
  expect(button('More options').props.accessibilityState.expanded).toBe(false);
});

it('keeps a tutorial-targeted advanced section mounted', async () => {
  await act(async () => { renderer = TestRenderer.create(<AdvancedOptions forceOpen><Text>Coachmark target</Text></AdvancedOptions>); });
  expect(button('More options').props.accessibilityState.expanded).toBe(true);
  await act(async () => button('More options').props.onPress());
  expect(button('More options').props.accessibilityState.expanded).toBe(true);
});

it('keeps compact disclosure targets touch-friendly and exposes the summary', async () => {
  await act(async () => { renderer = TestRenderer.create(<AdvancedOptions compact summary="Managers, repairs, tenants and income details"><Text>Details</Text></AdvancedOptions>); });
  const trigger = button('More options');
  expect(trigger.props.accessibilityHint).toBe('Managers, repairs, tenants and income details');
  expect(StyleSheet.flatten(trigger.props.style({ pressed: false })).minHeight).toBeGreaterThanOrEqual(44);
  expect(StyleSheet.flatten(trigger.props.style({ pressed: true })).opacity).toBeLessThan(1);
});

it.each(LANGUAGES.map(l => l.code))('preserves readable progress semantics in the compact %s checklist', async language => {
  await setLanguage(language);
  await act(async () => { renderer = TestRenderer.create(<NextStepCard onExplore={jest.fn()} />); });
  for (const label of ['Own a business', 'Upgrade once', 'Own three properties']) {
    const steps = renderer!.root.findAll(n => n.props.accessibilityLabel === `${t(label)}: ${t('In progress')}`);
    expect(steps.length).toBeGreaterThan(0);
    expect(steps.some(n => StyleSheet.flatten(n.props.style)?.minWidth === 0)).toBe(true);
  }
  expect(mockState.money.toNumber()).toBe(5000);
});

it('explains refurbishment without suggesting that current income has stopped', async () => {
  Object.assign(mockState.propertyRefurbishments, { apartment: { propertyId: 'apartment', completesAt: 2000 } });
  try {
    await act(async () => { renderer = TestRenderer.create(<NextStepCard onExplore={jest.fn()} />); });
    const display = JSON.stringify(renderer!.toJSON());
    expect(display).toContain('Your property is being refurbished');
    expect(display).toContain('Current income continues while your property is repaired.');
  } finally { delete (mockState.propertyRefurbishments as Record<string, unknown>).apartment; }
});

it('provides a reversible full-view choice without purchasing anything', async () => {
  await act(async () => { renderer = TestRenderer.create(<GuideViewSwitch />); });
  expect(button('Guided').props.accessibilityState.selected).toBe(true);
  await act(async () => button('All systems').props.onPress());
  expect(mockSetMode).toHaveBeenCalledWith('full');
  await act(async () => button('Guided').props.onPress());
  expect(mockSetMode).toHaveBeenCalledWith('guided');
});

it('keeps urgent tabs visible and lets the player open less-used sections', async () => {
  const onChange = jest.fn();
  await act(async () => { renderer = TestRenderer.create(<ProgressiveTabs primary={['overview']} active="overview" onChange={onChange}
    tabs={[{ key: 'overview', label: 'Overview' }, { key: 'alerts', label: 'Alerts', badge: 2 }, { key: 'advanced', label: 'Advanced' }]} />); });
  expect(button('Alerts')).toBeDefined();
  expect(button('Advanced')).toBeUndefined();
  await act(async () => button('More sections').props.onPress());
  await act(async () => button('Advanced').props.onPress());
  expect(onChange).toHaveBeenCalledWith('advanced');
});

it('reveals a deep-linked advanced tab, but the disclosure can still be closed', async () => {
  await act(async () => { renderer = TestRenderer.create(<ProgressiveTabs primary={['overview']} active="advanced" onChange={jest.fn()}
    tabs={[{ key: 'overview', label: 'Overview' }, { key: 'advanced', label: 'Advanced' }]} />); });
  expect(button('Advanced').props.accessibilityState.selected).toBe(true);
  await act(async () => button('More sections').props.onPress());
  expect(button('Advanced')).toBeUndefined();
});

it('reviews the recommended property before any spending action', async () => {
  await act(async () => { renderer = TestRenderer.create(<NextStepCard onExplore={jest.fn()} />); });
  expect(renderer!.root.findAll(n => n.props.testID === 'review')).toHaveLength(0);
  await act(async () => button('Review this choice').props.onPress());
  expect(renderer!.root.findAll(n => n.props.testID === 'review')[0].props.propertyId).toBe('apartment');
  expect(mockState.money.toNumber()).toBe(5000);
  await act(async () => renderer!.root.findAll(n => n.props.testID === 'review')[0].props.onClose());
  expect(renderer!.root.findAll(n => n.props.testID === 'review')).toHaveLength(0);
});

it.each(LANGUAGES.map(l => l.code))('has complete guidance translations and interpolation for %s', async language => {
  await setLanguage(language);
  const index = LANGUAGES.findIndex(l => l.code === language);
  for (const row of GUIDANCE_TRANSLATIONS) {
    expect(row).toHaveLength(10);
    expect(row[index].trim()).not.toBe('');
    const keys = (text: string) => [...text.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]).sort();
    expect(keys(row[index])).toEqual(keys(row[0]));
    const values = Object.fromEntries(keys(row[0]).map(key => [key, '123']));
    expect(t(row[0], values)).not.toContain('{{');
    if (language !== 'en') expect(t(row[0], values)).not.toBe(row[0].replace(/\{\{\w+\}\}/g, '123'));
  }
});
