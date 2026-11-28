import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { View, StyleSheet } from 'react-native';
import { TownScene } from './town/TownScene';
import { TownHub } from './dashboard/TownHub';
import { TownReturnDock, hasTownReturn } from '../navigation/TownReturnDock';
import { TOWN_BUILDINGS } from '../data/town';
import { LANGUAGES } from '../i18n/languages';
import { setLanguage, t } from '../i18n';
import { TOWN_TRANSLATIONS } from '../i18n/townCatalog';
import { TownHud } from './dashboard/TownHud';

let mockStep = 10;
let mockBusiness: Record<string, unknown> = {};
const mockRegister = jest.fn();
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../hooks/useTabBadges', () => ({ useTabBadges: () => ({ Empire: 3, Portfolio: 1, HQ: 0, Crime: 0, Army: 0, Legal: 2, Dashboard: 1 }) }));
jest.mock('../hooks/useReducedMotion', () => ({ useReducedMotion: () => false }));
jest.mock('./town/TownScene', () => {
  const React = require('react');
  const markerPositions: Record<string, [number, number]> = {
    HQ: [.53,.25], Empire: [.22,.46], Portfolio: [.76,.34], Overview: [.47,.53], Crime: [.20,.69],
    Legal: [.82,.48], Army: [.66,.70], Industry: [.82,.60], Transport: [.43,.79], Markets: [.24,.35],
  };
  return { TownScene: React.forwardRef((props: any, ref: any) => {
    React.useImperativeHandle(ref, () => ({ zoom: jest.fn(), pan: jest.fn(), reset: jest.fn(), highlight: jest.fn() }));
    React.useEffect(() => { props.onMarkers(Object.entries(markerPositions).map(([destination, [x, y]]) => ({ destination, x: x * props.width, y: y * props.height }))); }, [props.width, props.height]);
    return null;
  }) };
});
jest.mock('../context/CoachmarkContext', () => ({ useRegisterCoachmark: (...args: any[]) => mockRegister(...args) }));
jest.mock('../theme/haptics', () => ({ haptics: { tap: jest.fn() } }));
jest.mock('../store/gameStore', () => ({ useGameStore: (read: any) => read({
  money: { toNumber: () => 5000 }, incomePerSecond: () => ({ toNumber: () => 10 }), netWorth: () => 7500, tutorialStep: mockStep, ...mockBusiness,
  dailyChallenges: [{id:'one', title:'Finished task'}, {id:'two', title:'Open a new route'}], completedChallengeIds:['one'],
}) }));
jest.mock('./CloudConflictPanel', () => ({ CloudConflictPanel: () => null }));
jest.mock('./ProfileModal', () => ({ AvatarCircle: () => null }));
jest.mock('./ui3d', () => {
  const React = require('react'), { Text, Pressable, View, TextInput } = require('react-native');
  return { T3D: (props: any) => React.createElement(Text, props, props.children), Caption: (props: any) => React.createElement(Text, props, props.children), Icon3D: () => null, Badge3D: () => null,
    Modal3D: ({visible,children,footer}:any) => visible ? React.createElement(View,{},children,footer) : null,
    SearchField3D: TextInput,
    IconBtn3D: (props: any) => React.createElement(Pressable, { ...props, accessibilityLabel: require('../i18n').t(props.accessibilityLabel) }),
    Btn3D: (props: any) => React.createElement(Pressable, props), Bar3D: View };
});

let renderer: ReactTestRenderer | undefined;
beforeEach(async () => { mockStep = 10; mockBusiness = {}; mockRegister.mockClear(); await setLanguage('en'); jest.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(async () => { if (renderer) await act(async () => renderer!.unmount()); renderer = undefined; await setLanguage('en'); jest.restoreAllMocks(); });
const routes = ['Dashboard', 'Empire', 'Portfolio', 'HQ', 'Crime', 'Army', 'Legal'].map(name => ({ name, key: name }));

function button(id: string) {
  return renderer!.root.findAll(node => node.props.testID === id && typeof node.props.onPress === 'function')[0];
}

const scene = () => renderer!.root.findAll(node => node.type === TownScene)[0];

async function layoutTown(width = 390, height = 844) {
  const stage = renderer!.root.findAll(node => node.type === View && node.props.testID === 'town-scene')[0];
  await act(async () => stage.props.onLayout({ nativeEvent: { layout: { width, height } } }));
}

it.each(LANGUAGES.map(language => language.code))('opens dashboard destinations and their accessible alternatives in %s', async language => {
  await setLanguage(language);
  const onOpen = jest.fn(), onWorld = jest.fn();
  await act(async () => { renderer = TestRenderer.create(React.createElement(TownHub, { onOpen, onWorld })); });
  await layoutTown();
  expect(scene().props.dashboard).toBe(true);
  const places = button('hub-open-places');
  await act(async () => places.props.onPress());
  for (const building of TOWN_BUILDINGS) {
    expect(button(`hub-place-${building.destination}`).props.accessibilityLabel).toBe(t(building.label));
  }
  await act(async () => button('hub-place-HQ').props.onPress());
  expect(onOpen).toHaveBeenLastCalledWith('HQ');
  await act(async () => TOWN_BUILDINGS.forEach(building => scene().props.onSelect(building.destination)));
  expect(onOpen.mock.calls.slice(1)).toEqual(TOWN_BUILDINGS.map(building => [building.destination]));
  const property = button('town-building-Empire');
  expect(property.props.accessibilityLabel).toBe(t('Properties'));
  await act(async () => property.props.onPress());
  expect(onOpen).toHaveBeenLastCalledWith('Empire');
  const world = renderer!.root.findAll(n => n.props.accessibilityLabel === t('World') && typeof n.props.onPress === 'function')[0];
  await act(async () => world.props.onPress());
  expect(onWorld).toHaveBeenCalledTimes(1);
}, 20000);

it('uses the tutorial destination first and shows the next unclaimed daily afterward', async () => {
  const onOpen = jest.fn(), onDaily = jest.fn();
  const props = {onOpen, onDaily, onWorld:jest.fn()};
  mockStep = 1;
  await act(async () => { renderer = TestRenderer.create(React.createElement(TownHub, props)); });
  await act(async () => button('town-next-action').props.onPress());
  expect(onOpen).toHaveBeenCalledWith('Empire');
  expect(onDaily).not.toHaveBeenCalled();
  mockStep = 10;
  mockBusiness = { ownedProperties: { apartment: { count: 1 } } };
  await act(async () => renderer!.update(React.createElement(TownHub, {...props, onWorld:jest.fn()})));
  expect(button('town-next-action').props.accessibilityLabel).toBe('Open a new route');
  await act(async () => button('town-next-action').props.onPress());
  expect(onDaily).toHaveBeenCalledTimes(1);
});

it('keeps the town playable if 3D fails and allows retry', async () => {
  const onOpen = jest.fn();
  await act(async () => { renderer = TestRenderer.create(React.createElement(TownHub, {onOpen,onWorld:jest.fn()})); });
  await layoutTown(320, 590);
  await act(async () => scene().props.onFailure());
  expect(scene()).toBeUndefined();
  const fallback = renderer!.root.findAll(n => n.props.label === 'Army' && typeof n.props.onPress === 'function')[0];
  await act(async () => fallback.props.onPress());
  expect(onOpen).toHaveBeenLastCalledWith('Army');
  const retry = renderer!.root.findAll(n => n.props.label === 'Retry' && typeof n.props.onPress === 'function')[0];
  await act(async () => retry.props.onPress());
  expect(scene()).toBeDefined();
}, 20000);

it.each([
  [{}, 'Build your first apartment', 'Income & assets', 'Fleets & routes', false],
  [{pendingPropertyPurchases:{apartment:{completesAt:Date.now()+60000}}}, 'Under construction', 'Under construction', 'Fleets & routes', true],
  [{ownedProperties:{apartment:{count:1,upgradeLevel:0,condition:49}}}, 'Needs refurbishment', 'Needs refurbishment', 'Fleets & routes', false],
  [{ownedProperties:{apartment:{count:2,upgradeLevel:0,condition:50}}}, 'Open a new route', 'Income & assets', 'Fleets & routes', false],
  [{ownedProperties:{apartment:{count:1,upgradeLevel:0,condition:40}},propertyRefurbishments:{apartment:{completesAt:Date.now()+60000}}}, 'Refurbishing', 'Refurbishing', 'Fleets & routes', true],
  [{fuelReserve:0,ownedFleets:{taxi:{count:1}}}, 'Refuel your fleet', 'Income & assets', 'Out of fuel', false],
  [{fuelReserve:0,ownedFleets:{taxi:{count:1}},seizedFleets:['taxi']}, 'Build your first apartment', 'Income & assets', 'Fleets & routes', false],
] as const)('reflects the current property and fleet state in the dashboard', async (state, task, property, transport, construction) => {
  mockBusiness = state;
  await act(async () => { renderer = TestRenderer.create(React.createElement(TownHub, {onOpen:jest.fn(),onWorld:jest.fn(),onDaily:jest.fn()})); });
  await layoutTown();
  expect(button('town-next-action').props.accessibilityLabel).toBe(task);
  expect(button('town-building-Empire').props.accessibilityHint).toBe(property);
  expect(button('town-building-Transport').props.accessibilityHint).toBe(transport);
  expect(scene().props.construction).toBe(construction);
});

it('routes the next Home action to a specific property, court case, and Barracks', async () => {
  const onWork = jest.fn(), onOpen = jest.fn(), onWorld = jest.fn();
  await act(async () => { renderer = TestRenderer.create(React.createElement(TownHub, { onWork, onOpen, onWorld })); });
  await act(async () => button('town-next-action').props.onPress());
  expect(onWork).toHaveBeenLastCalledWith({kind:'property', id:'apartment'});
  // Legal and Army open at Empire HQ 3 and 2; these scenarios are a player who has them.
  mockBusiness = { legalDebt: 10, hqLevel: 3 };
  await act(async () => renderer!.update(React.createElement(TownHub, { onWork, onOpen, onWorld: jest.fn() })));
  await act(async () => button('town-next-action').props.onPress());
  expect(onWork).toHaveBeenLastCalledWith({kind:'tab', tab:'Legal', focus:'casework'});
  // Goals such as training troops belong to the Boss's Order at the top; the
  // bottom banner no longer competes with it (one next step on screen).
  mockBusiness = { ownedProperties:{apartment:{count:1, upgradeLevel:1}}, ownedFleets:{taxi:{count:1}}, suppliesPerSec:() => 1, hqLevel: 3 };
  await act(async () => renderer!.update(React.createElement(TownHub, { onWork, onOpen, onWorld: jest.fn(), onDaily: jest.fn() })));
  const calls = onWork.mock.calls.length;
  const next = button('town-next-action');
  if (next) await act(async () => next.props.onPress());
  expect(onWork.mock.calls.length).toBe(calls);
});

it('never suggests the Army or Legal while the Empire HQ has them locked', async () => {
  const onWork = jest.fn();
  mockBusiness = { ownedProperties:{apartment:{count:1, upgradeLevel:1}}, ownedFleets:{taxi:{count:1}}, suppliesPerSec:() => 1, legalDebt: 10, hqLevel: 1 };
  await act(async () => { renderer = TestRenderer.create(React.createElement(TownHub, { onWork, onOpen: jest.fn(), onWorld: jest.fn() })); });
  const tree = JSON.stringify(renderer!.toJSON());
  for (const copy of ['Train your first troops', 'Play the campaign', 'Pay judgment debt']) expect(tree).not.toContain(copy);
  const next = renderer!.root.findAll(n => n.props.testID === 'town-next-action' && typeof n.props.onPress === 'function')[0];
  if (next) await act(async () => next.props.onPress());
  expect(onWork).not.toHaveBeenCalledWith(expect.objectContaining({ tab: 'Army' }));
  expect(onWork).not.toHaveBeenCalledWith(expect.objectContaining({ tab: 'Legal' }));
});

it('opens inventory directly from the town shortcut', async () => {
  const onInventory = jest.fn();
  await act(async () => { renderer = TestRenderer.create(React.createElement(TownHub, { onOpen: jest.fn(), onWorld: jest.fn(), onInventory })); });
  const button = renderer!.root.findAll(n => n.props.accessibilityLabel === t('Inventory') && typeof n.props.onPress === 'function')[0];
  await act(async () => button.props.onPress());
  expect(onInventory).toHaveBeenCalledTimes(1);
});

it('opens battle reports from the fixed town shortcut', async () => {
  const onReports = jest.fn();
  await act(async () => { renderer = TestRenderer.create(React.createElement(TownHub, { onOpen: jest.fn(), onWorld: jest.fn(), onReports })); });
  const reports = renderer!.root.findAll(node => node.props.accessibilityLabel === t('Battle Reports') && typeof node.props.onPress === 'function')[0];
  await act(async () => reports.props.onPress());
  expect(onReports).toHaveBeenCalledTimes(1);
});

it('hides the replacement dock in town, but returns to town from every hub and the overview', async () => {
  expect(hasTownReturn({ routes, index: 0 } as any)).toBe(false);
  for (let index = 0; index < routes.length; index++) {
    const state: any = { routes: routes.map(route => ({ ...route, params: { view: 'overview' } })), index };
    const navigation = { navigate: jest.fn() };
    await act(async () => { renderer = TestRenderer.create(React.createElement(TownReturnDock, { state, navigation } as any)); });
    expect(hasTownReturn(state)).toBe(true);
    const back = renderer!.root.findAll(n => n.props.accessibilityLabel === 'Return to town' && typeof n.props.onPress === 'function')[0];
    await act(async () => back.props.onPress());
    expect(navigation.navigate).toHaveBeenCalledWith('Dashboard', { view: 'town' });
    await act(async () => renderer!.unmount()); renderer = undefined;
  }
});

it('provides the next tutorial destination from another screen without the old tab strip', async () => {
  mockStep = 5;
  const navigation = { navigate: jest.fn() };
  await act(async () => { renderer = TestRenderer.create(React.createElement(TownReturnDock, { state: { routes, index: 1 }, navigation } as any)); });
  expect(mockRegister.mock.calls.some(call => call[0] === 'portfolio-tab')).toBe(true);
  const next = renderer!.root.findAll(n => n.props.accessibilityLabel === 'Portfolio' && typeof n.props.onPress === 'function')[0];
  await act(async () => next.props.onPress());
  expect(navigation.navigate).toHaveBeenCalledWith('Portfolio', undefined);
});

it('opens the property district directly for the first tutorial destination', async () => {
  mockStep = 1;
  const navigation = { navigate: jest.fn() };
  await act(async () => { renderer = TestRenderer.create(React.createElement(TownReturnDock, { state: { routes, index: 1 }, navigation } as any)); });
  // The shortcut is shown when the current tab is different from its destination.
  await act(async () => renderer!.unmount());
  await act(async () => { renderer = TestRenderer.create(React.createElement(TownReturnDock, { state: { routes, index: 3 }, navigation } as any)); });
  const next = renderer!.root.findAll(n => n.props.accessibilityLabel === 'Properties' && typeof n.props.onPress === 'function')[0];
  await act(async () => next.props.onPress());
  expect(navigation.navigate).toHaveBeenCalledWith('Empire', {townEntry:'properties'});
});
it('lets the immersive property district use its own navigation without hiding other hubs', () => {
  expect(hasTownReturn({ routes: [{ name: 'Empire', key: 'Empire', params: { immersiveProperties: true } }], index: 0 } as any)).toBe(false);
  expect(hasTownReturn({ routes: [{ name: 'HQ', key: 'HQ', params: { immersiveProperties: true } }], index: 0 } as any)).toBe(true);
  expect(hasTownReturn({ routes: [{ name: 'Empire', key: 'Empire', params: { immersiveTransport: true } }], index: 0 } as any)).toBe(false);
  expect(hasTownReturn({ routes: [{ name: 'Empire', key: 'Empire', params: { immersiveIndustry: true } }], index: 0 } as any)).toBe(false);
  expect(hasTownReturn({ routes: [{ name: 'Empire', key: 'Empire', params: { immersiveCapital: true } }], index: 0 } as any)).toBe(false);
  expect(hasTownReturn({ routes: [{ name: 'Empire', key: 'Empire', params: { immersiveCity: true } }], index: 0 } as any)).toBe(false);
  expect(hasTownReturn({ routes: [{ name: 'Dashboard', key: 'Dashboard', params: { view: 'square' } }], index: 0 } as any)).toBe(false);
  expect(hasTownReturn({ routes: [{ name: 'HQ', key: 'HQ', params: { immersiveCapital: true } }], index: 0 } as any)).toBe(true);
  for(const name of ['Crime','Army','Legal','Portfolio','HQ'])expect(hasTownReturn({routes:[{name,key:name,params:{immersiveHub:true}}],index:0} as any)).toBe(false);
  expect(hasTownReturn({routes:[{name:'HQ',key:'HQ',params:{immersiveHub:false}}],index:0} as any)).toBe(true);
});

it('contains a complete ten-language row for every new town message', () => {
  for (const row of TOWN_TRANSLATIONS) expect(row.every(message => message.trim().length > 0)).toBe(true);
});

it('keeps the top HUD compact, legible and actionable without duplicating World', async () => {
  const onProfile=jest.fn(),onNotifications=jest.fn(),onMenu=jest.fn();
  await act(async () => {renderer=TestRenderer.create(React.createElement(TownHud,{name:'Dark Horse',avatarId:'avatar1',hqLevel:6,hqTitle:'State Holding',notifications:42,onProfile,onNotifications,onMenu}));});
  for(const [label,callback]of [['Open profile',onProfile],['Notifications',onNotifications],['Open menu',onMenu]]as const){
    const button=renderer!.root.findAll(n=>n.props.accessibilityLabel===label&&typeof n.props.onPress==='function')[0];
    await act(async()=>button.props.onPress());expect(callback).toHaveBeenCalledTimes(1);
  }
  expect(renderer!.root.findAll(n=>n.props.accessibilityLabel==='Open World Map')).toHaveLength(0);
  const notification=renderer!.root.findAll(n=>n.props.accessibilityLabel==='Notifications'&&typeof n.props.onPress==='function')[0];
  expect(notification.props.badge).toBe('9+');
  const name=renderer!.root.findAll(n=>n.props.children==='Dark Horse'&&n.props.variant==='heading')[0];
  expect(name.props.stroke).toBe(0);expect(StyleSheet.flatten(name.props.style).fontFamily).toBe('Nunito_800ExtraBold');
  const hud=renderer!.root.findAll(n=>n.type===View&&n.props.testID==='town-hud')[0];
  expect(StyleSheet.flatten(hud.props.style).backgroundColor).toBeUndefined();
});

it('places profile and balances together and keeps the dock outside the scene',async()=>{
  await act(async()=>{renderer=TestRenderer.create(React.createElement(TownHub,{onOpen:jest.fn(),onWorld:jest.fn(),header:React.createElement(View,{testID:'profile-header'})}));});
  const stage=renderer!.root.findAll(n => n.type === View && n.props.testID==='town-scene')[0];
  const masthead=renderer!.root.findAll(n=>n.type===View && n.props.testID==='town-masthead')[0];
  expect(masthead.findAll(n=>n.props.testID==='profile-header').length).toBeGreaterThan(0);
  expect(masthead.findAll(n=>n.props.testID==='town-balances').length).toBeGreaterThan(0);
  expect(stage.findAll(n=>n.props.testID==='town-quick-dock')).toHaveLength(0);
});

it('keeps the utility dock compact without duplicating town buildings',async()=>{
  const onOpen=jest.fn(),onWorld=jest.fn(),onInventory=jest.fn(),onReports=jest.fn();
  await act(async()=>{renderer=TestRenderer.create(React.createElement(TownHub,{onOpen,onWorld,onInventory,onReports}));});
  expect(renderer!.root.findAll(node=>node.props.testID==='town-quick-dock').length).toBeGreaterThan(0);
  for(const [label,action] of [['Inventory',onInventory],['World',onWorld],['Battle Reports',onReports]] as const){
    const button=renderer!.root.findAll(node=>node.props.accessibilityLabel===t(label)&&typeof node.props.onPress==='function'&&typeof node.props.style==='function')[0];
    expect(StyleSheet.flatten(button.props.style({pressed:false})).minHeight).toBe(50);
    await act(async()=>button.props.onPress());expect(action).toHaveBeenCalledTimes(1);
  }
  expect(onOpen).not.toHaveBeenCalled();
  const places=renderer!.root.findAll(node=>node.props.testID==='hub-open-places'&&typeof node.props.onPress==='function');
  expect(places.length).toBeGreaterThan(0);
  await act(async()=>places[0].props.onPress());
  expect(renderer!.root.findAll(node=>node.props.title==='Places' && node.props.visible===true).length).toBeGreaterThan(0);
});

it('shows HQ-locked shortcuts as locked and explains instead of navigating, then opens them at the right HQ level', async () => {
  const navigation = { navigate: jest.fn() };
  mockBusiness = { hqLevel: 1, hqLegacyAccess: [] };
  await act(async () => { renderer = TestRenderer.create(React.createElement(TownReturnDock, { state: { routes, index: 1 }, navigation } as any)); });
  const army = renderer!.root.findAll(n => n.props.accessibilityLabel === 'Army, Locked' && typeof n.props.onPress === 'function')[0];
  expect(army).toBeTruthy();
  await act(async () => army.props.onPress());
  expect(navigation.navigate).not.toHaveBeenCalledWith('Army', undefined);
  await act(async () => renderer!.unmount()); renderer = undefined;

  mockBusiness = { hqLevel: 3, hqLegacyAccess: [] };
  await act(async () => { renderer = TestRenderer.create(React.createElement(TownReturnDock, { state: { routes, index: 1 }, navigation } as any)); });
  const open = renderer!.root.findAll(n => n.props.accessibilityLabel === 'Army' && typeof n.props.onPress === 'function')[0];
  await act(async () => open.props.onPress());
  expect(navigation.navigate).toHaveBeenCalledWith('Army', undefined);
});
