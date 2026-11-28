import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { ScrollView } from 'react-native';
import { LivingCityDesk as LivingCityContent,LivingCityContent as LivingCityHub } from '../screens/LivingCityScreen';
import type { GameState } from '../store/types';
import { D } from '../lib/num';
import { freshCityLife } from '../data/cityLife';
import type { CommerceSnapshot } from '../data/commerce';

const mockNow = Date.UTC(2026, 9, 13, 12), mockToast = { show: jest.fn() }, mockNavigate = jest.fn();
let mockState: GameState;
let mockGuided = false;
jest.mock('../hooks/useGuidedView', () => ({ useGuidedView: () => ({ guided: mockGuided }) }));
jest.mock('./districts/FacilityDistrict',()=>({useFacilityBack:jest.fn()}));
jest.mock('./districts/CivicDistricts',()=>{const React=require('react'),{View}=require('react-native');return{LivingCityDistrict:(props:any)=>React.createElement(View,{...props,testID:'living-city-hub'})};});
jest.mock('./town/DistrictScreen',()=>{const React=require('react'),{View}=require('react-native');return{DistrictScreen:(props:any)=>React.createElement(View,{...props,testID:'living-city-desk-shell'},props.children)};});
let mockCommerceData: CommerceSnapshot | null = null;
const mockCommerceCommand = jest.fn();
jest.mock('../store/gameStore', () => ({ useGameStore: Object.assign((selector: (s: GameState) => unknown) => selector(mockState), { getState: () => mockState }) }));
jest.mock('../context/ClockContext', () => ({ useScreenNow: () => mockNow }));
jest.mock('../hooks/useArmyNavigation', () => ({ useArmyNavigation: () => mockNavigate }));
jest.mock('../hooks/useAllianceProjects', () => ({ useAllianceProjects: () => ({ data: null, error: null, loading: false }) }));
jest.mock('../hooks/useCommerce', () => ({ useCommerce: () => ({ data: mockCommerceData, owner: 'alice', error: '', offset: 0, loading: false, busy: false, pending: null, refresh: jest.fn(), command: mockCommerceCommand }) }));
jest.mock('./city/LivingCityScene', () => {
  const React = require('react'), { View } = require('react-native');
  return { LivingCityScene: (props: any) => React.createElement(View, { ...props, testID: 'city-scene' }), CityContactArt: () => null };
});
jest.mock('./RivalStrategyDesk', () => ({ RivalStrategyDesk: () => null }));
jest.mock('./LivingDistrictsPanel', () => { const React = require('react'), { View } = require('react-native'); return { LivingDistrictsPanel: (props: any) => React.createElement(View, { ...props, testID: 'district-operations' }) }; });
jest.mock('./EmpireOperations', () => ({ OperationsModal: () => null }));
jest.mock('./world/AllianceLandmarkArt', () => ({ AllianceLandmarkArt: () => null, ALLIANCE_LANDMARK_NAMES: ['Camp', 'Depot', 'Exchange', 'Observatory'] }));
jest.mock('./ui', () => {
  const React = require('react'), { View } = require('react-native');
  return { useToast: () => mockToast, ConfirmDialog: (props: any) => props.visible ? React.createElement(View, { ...props, testID: 'city-confirmation' }) : null };
});
jest.mock('./ui3d', () => {
  const React = require('react'), { View, Text, TextInput, Pressable } = require('react-native');
  const text = (props: any) => React.createElement(Text, props, props.children);
  const button = (props: any) => React.createElement(Pressable, { ...props, accessibilityLabel: props.accessibilityLabel ?? props.label }, props.children ?? React.createElement(Text, {}, props.label));
  return { Panel: (props: any) => React.createElement(View, {}, props.children), Well: (props: any) => React.createElement(View, {}, props.children),
    T3D: text, ValueSm: text, Caption: text, Label: text, Bar3D: () => null, Btn3D: button, IconBtn3D: button,
    Input3D: (props: any) => React.createElement(TextInput, props), useInk: () => ({ primary: '#33444B', good: '#329C78', muted: '#88999C', warn: '#DDB751' }),
    Modal3D: (props: any) => props.visible ? React.createElement(View, { ...props, testID: 'customization' }, props.children) : null,
    Tabs3D: (props: any) => React.createElement(View, {}, props.tabs.map((tab: any) => React.createElement(Pressable,
      { key: tab.key, accessibilityLabel: tab.label, onPress: () => props.onChange(tab.key) }, React.createElement(Text, {}, tab.label)))) };
});
jest.mock('lucide-react-native', () => Object.fromEntries(['ArrowLeftRight', 'Boxes', 'ChevronDown', 'ChevronUp', 'ChevronLeft', 'Clock3', 'History', 'RefreshCw', 'ShieldCheck', 'Building2', 'Check', 'ChevronRight', 'Factory', 'FlaskConical', 'HeartHandshake', 'Lightbulb', 'Newspaper', 'Paintbrush', 'Shield', 'Sparkles', 'Truck', 'Users'].map(name => [name, () => null])));

let renderer: ReactTestRenderer | undefined, quiet: jest.SpyInstance;
const button = (label: string) => renderer!.root.findAll(node => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function')[0];
const confirmation = () => renderer!.root.findAll(node => node.props.testID === 'city-confirmation')[0];
async function render(onOpen = jest.fn()) { await act(async () => { renderer = TestRenderer.create(React.createElement(LivingCityContent, { onOpen })); }); return onOpen; }
beforeEach(() => {
  mockGuided = false;
  jest.clearAllMocks(); quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
  mockCommerceData = null;
  const initial = jest.requireActual('../store/gameStore').useGameStore.getInitialState() as GameState;
  mockState = { ...initial, cityLife: freshCityLife(), ownedProperties: { apartment: { id: 'apartment', count: 2, upgradeLevel: 0, hasManager: false, upgradeCost: 100, nextCost: 100 } },
    money: D(1e6), warehouseStock: { steel: 100, refined_fuel: 100, microchips: 100 },
    chooseCityStory: jest.fn().mockReturnValue({ ok: true }), commissionCityPlan: jest.fn().mockReturnValue({ ok: true }), customizeCityDistrict: jest.fn().mockReturnValue({ ok: true }) };
});
afterEach(async () => { if (renderer) await act(async () => renderer!.unmount()); renderer = undefined; quiet.mockRestore(); });

it('returns directly when People was opened from the dashboard',async()=>{
  const onDirectBack=jest.fn();
  await act(async()=>{renderer=TestRenderer.create(React.createElement(LivingCityHub,{onOpen:jest.fn(),initialTab:'people',onDirectBack}));});
  const shell=renderer!.root.findAll(node=>node.props.testID==='living-city-desk-shell'&&typeof node.props.onBack==='function')[0];
  await act(async()=>shell.props.onBack());expect(onDirectBack).toHaveBeenCalledTimes(1);
});

it('requires a viewport-level confirmation before spending on a masterplan', async () => {
  await render(); await act(async () => button('Commission Community masterplan').props.onPress());
  expect(mockState.commissionCityPlan).not.toHaveBeenCalled();
  for (const scroll of renderer!.root.findAll(node => node.type === ScrollView)) expect(scroll.findAll(node => node.props.testID === 'city-confirmation')).toHaveLength(0);
  expect(confirmation().props.description).toContain('12 Structural Steel');
  await act(async () => confirmation().props.onConfirm());
  expect(mockState.commissionCityPlan).toHaveBeenCalledWith('civic_quarter', 'community');
});
it('cancels a narrative choice without altering memories or spending', async () => {
  await render(); await act(async () => button('People').props.onPress());
  await act(async () => button('Choose Train apprentices').props.onPress());
  await act(async () => confirmation().props.onCancel());
  expect(mockState.chooseCityStory).not.toHaveBeenCalled(); expect(mockState.cityLife.campaign.chapter).toBe(0);
});
it('passes the current campaign district, chapter and choice to the real action contract', async () => {
  await render(); await act(async () => button('People').props.onPress());
  await act(async () => button('Choose Train apprentices').props.onPress());
  await act(async () => confirmation().props.onConfirm());
  expect(mockState.chooseCityStory).toHaveBeenCalledWith('civic_quarter', 0, 'apprentices');
});
it('saves a distinct district name and architecture through the validated command', async () => {
  await render(); await act(async () => button('Customize district').props.onPress());
  await act(async () => renderer!.root.findAll(node => node.props.accessibilityLabel === 'District name' && node.props.onChangeText)[0].props.onChangeText('Harbor Commons'));
  await act(async () => button('Glass architecture').props.onPress());
  await act(async () => button('Save identity').props.onPress());
  expect(mockState.customizeCityDistrict).toHaveBeenCalledWith('civic_quarter', 'Harbor Commons', 'glass');
});
it('connects supply and shared legacy controls to existing game destinations', async () => {
  const open = await render(); await act(async () => button('Supply').props.onPress());
  await act(async () => button('Factories').props.onPress()); expect(open).toHaveBeenCalledWith('industry');
  await act(async () => button('Legacy').props.onPress()); await act(async () => button('Joint operations').props.onPress());
  expect(mockNavigate).toHaveBeenCalledWith('operations');
});
it('keeps commerce confirmations outside the city ScrollView and sends nothing on cancel', async () => {
  mockCommerceData = { server_now: '', account: { owner_id: 'alice', world_id: 1, credits: 5000, supplies: 300,
    stock: { steel: 50, fuel: 0, chips: 0, pharma: 0 }, reserved: { steel: 0, fuel: 0, chips: 0, pharma: 0 }, capacity: 2000,
    eligible: true, eligible_at: '', trained_total: 20, trade_left: 200, batch_good: null, batch_qty: 0, batch_due: null },
    goods: [{ id: 'steel', name: 'Structural Steel', unit_cost: 2, min_price: 4, max_price: 24, supply_value: 2 }], offers: [], mine: [] };
  await render(); await act(async () => button('Supply').props.onPress()); await act(async () => button('Trade').props.onPress());
  await act(async () => button('Sell').props.onPress());
  await act(async () => button('Post offer').props.onPress());
  for (const scroll of renderer!.root.findAll(node => node.type === ScrollView)) expect(scroll.findAll(node => node.props.testID === 'city-confirmation')).toHaveLength(0);
  expect(confirmation().props.description).toContain('enter escrow'); expect(mockCommerceCommand).not.toHaveBeenCalled();
  await act(async () => confirmation().props.onCancel()); expect(mockCommerceCommand).not.toHaveBeenCalled();
});
it('reviews only one masterplan at a time without commissioning it', async () => {
  await render(); expect(button('Commission Community masterplan')).toBeDefined();
  expect(button('Commission Logistics masterplan')).toBeUndefined();
  await act(async () => button('Review Logistics plan').props.onPress());
  expect(button('Commission Community masterplan')).toBeUndefined();
  expect(button('Commission Logistics masterplan')).toBeDefined();
  expect(mockState.commissionCityPlan).not.toHaveBeenCalled();
});
it('opens the next chronicle decision without mutating the campaign', async () => {
  await render(); await act(async () => button('Open next city decision').props.onPress());
  expect(button('Choose Train apprentices')).toBeDefined();
  expect(mockState.chooseCityStory).not.toHaveBeenCalled();
});
it('shows property income and the selected district operations together', async () => {
  await render();
  const operations = renderer!.root.findAll(node => node.props.testID === 'district-operations')[0];
  expect(operations.props.district).toBe('civic_quarter');
  expect(operations.props.initiallyExpanded).toBe(true);
  expect(renderer!.root.findAll(node => node.props.children === 'Local conditions affect income from properties in this district.').length).toBeGreaterThan(0);
  expect(mockState.commissionCityPlan).not.toHaveBeenCalled();
});

it('puts the story first in guided view and keeps development available without committing it', async () => {
  mockGuided = true;
  await render();
  expect(button('People')).toBeDefined();
  expect(button('Commission Community masterplan')).toBeUndefined();
  expect(button('Supply')).toBeUndefined();
  await act(async () => button('District development').props.onPress());
  expect(button('Commission Community masterplan')).toBeDefined();
  expect(mockState.commissionCityPlan).not.toHaveBeenCalled();
  await act(async () => button('More sections').props.onPress());
  expect(button('Supply')).toBeDefined();
  await act(async () => button('Supply').props.onPress());
  expect(button('Factories')).toBeDefined();
});
it('opens city management from the 3D hub and returns without changing progress',async()=>{
  const open=jest.fn();await act(async()=>{renderer=TestRenderer.create(React.createElement(LivingCityHub,{onOpen:open}));});
  let hub=renderer!.root.findAll(node=>node.props.testID==='living-city-hub')[0];
  await act(async()=>hub.props.onEnter('financial_hub'));expect(open).not.toHaveBeenCalled();
  expect(button('Browse properties')).toBeDefined();
  await act(async()=>button('Browse properties').props.onPress());expect(open).toHaveBeenCalledWith('properties');
  let shell=renderer!.root.findAll(node=>node.props.testID==='living-city-desk-shell')[0];await act(async()=>shell.props.onBack());
  hub=renderer!.root.findAll(node=>node.props.testID==='living-city-hub')[0];
  await act(async()=>hub.props.onEnter('civic_quarter'));expect(button('Commission Community masterplan')).toBeDefined();
  expect(mockState.commissionCityPlan).not.toHaveBeenCalled();
  shell=renderer!.root.findAll(node=>node.props.testID==='living-city-desk-shell')[0];await act(async()=>shell.props.onBack());
  hub=renderer!.root.findAll(node=>node.props.testID==='living-city-hub')[0];expect(hub).toBeDefined();
  await act(async()=>hub.props.onEnter('people'));expect(button('Choose Train apprentices')).toBeDefined();expect(mockState.chooseCityStory).not.toHaveBeenCalled();
});
it('opens a town-square chronicle link directly in People',async()=>{
  await act(async()=>{renderer=TestRenderer.create(React.createElement(LivingCityHub,{onOpen:jest.fn(),initialTab:'people'}));});
  expect(button('Choose Train apprentices')).toBeDefined();expect(mockState.chooseCityStory).not.toHaveBeenCalled();
});
