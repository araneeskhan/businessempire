import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { View, StyleSheet } from 'react-native';
import { TownScene } from './town/TownScene';
import { TownHub } from './dashboard/TownHub';
import { MainTabBar } from '../navigation/MainTabBar';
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
jest.mock('./EmpireHQCard', () => ({ HQHeaderButton: () => null }));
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
const routes = ['Dashboard', 'Empire', 'Portfolio', 'HQ', 'Crime', 'Army', 'Legal', 'Alliance'].map(name => ({ name, key: name }));

function button(id: string) {
  return renderer!.root.findAll(node => node.props.testID === id && typeof node.props.onPress === 'function')[0];
}

const scene = () => renderer!.root.findAll(node => node.type === TownScene)[0];

async function layoutTown(width = 390, height = 844) {
  const stage = renderer!.root.findAll(node => node.type === View && node.props.testID === 'town-scene')[0];
  await act(async () => stage.props.onLayout({ nativeEvent: { layout: { width, height } } }));
  // The 3D town is armed after the first painted frame and settled interactions.
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 60)); });
}

it.each(LANGUAGES.map(language => language.code))('opens dashboard destinations and their accessible alternatives in %s', async language => {
  await setLanguage(language);
  const onOpen = jest.fn();
  await act(async () => { renderer = TestRenderer.create(React.createElement(TownHub, { onOpen })); });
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
  // World and Reports live on the Army tab of the one bottom bar now.
  expect(renderer!.root.findAll(n => n.props.accessibilityLabel === t('World') && typeof n.props.onPress === 'function')).toHaveLength(0);
}, 20000);

it('uses the tutorial destination first and shows the next unclaimed daily afterward', async () => {
  const onOpen = jest.fn(), onDaily = jest.fn();
  const props = {onOpen, onDaily};
  mockStep = 1;
  await act(async () => { renderer = TestRenderer.create(React.createElement(TownHub, props)); });
  await act(async () => button('town-next-action').props.onPress());
  expect(onOpen).toHaveBeenCalledWith('Empire');
  expect(onDaily).not.toHaveBeenCalled();
  mockStep = 10;
  mockBusiness = { ownedProperties: { apartment: { count: 1 } } };
  await act(async () => renderer!.update(React.createElement(TownHub, {...props, header: React.createElement(View)})));
  expect(button('town-next-action').props.accessibilityLabel).toBe('Open a new route');
  await act(async () => button('town-next-action').props.onPress());
  expect(onDaily).toHaveBeenCalledTimes(1);
});

it('keeps the town playable if 3D fails and allows retry', async () => {
  const onOpen = jest.fn();
  await act(async () => { renderer = TestRenderer.create(React.createElement(TownHub, {onOpen})); });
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
  await act(async () => { renderer = TestRenderer.create(React.createElement(TownHub, {onOpen:jest.fn(),onDaily:jest.fn()})); });
  await layoutTown();
  expect(button('town-next-action').props.accessibilityLabel).toBe(task);
  expect(button('town-building-Empire').props.accessibilityHint).toBe(property);
  expect(button('town-building-Transport').props.accessibilityHint).toBe(transport);
  expect(scene().props.construction).toBe(construction);
});

it('routes the next Home action to a specific property, court case, and Barracks', async () => {
  const onWork = jest.fn(), onOpen = jest.fn();
  await act(async () => { renderer = TestRenderer.create(React.createElement(TownHub, { onWork, onOpen })); });
  await act(async () => button('town-next-action').props.onPress());
  expect(onWork).toHaveBeenLastCalledWith({kind:'property', id:'apartment'});
  // Legal and Army open at Empire HQ 3 and 2; these scenarios are a player who has them.
  mockBusiness = { legalDebt: 10, hqLevel: 3 };
  await act(async () => renderer!.update(React.createElement(TownHub, { onWork, onOpen, header: React.createElement(View) })));
  await act(async () => button('town-next-action').props.onPress());
  expect(onWork).toHaveBeenLastCalledWith({kind:'tab', tab:'Legal', focus:'casework'});
  // Goals such as training troops belong to the Boss's Order at the top; the
  // bottom banner no longer competes with it (one next step on screen).
  mockBusiness = { ownedProperties:{apartment:{count:1, upgradeLevel:1}}, ownedFleets:{taxi:{count:1}}, suppliesPerSec:() => 1, hqLevel: 3 };
  await act(async () => renderer!.update(React.createElement(TownHub, { onWork, onOpen, onDaily: jest.fn() })));
  const calls = onWork.mock.calls.length;
  const next = button('town-next-action');
  if (next) await act(async () => next.props.onPress());
  expect(onWork.mock.calls.length).toBe(calls);
});

it('never suggests the Army or Legal while the Empire HQ has them locked', async () => {
  const onWork = jest.fn();
  mockBusiness = { ownedProperties:{apartment:{count:1, upgradeLevel:1}}, ownedFleets:{taxi:{count:1}}, suppliesPerSec:() => 1, legalDebt: 10, hqLevel: 1 };
  await act(async () => { renderer = TestRenderer.create(React.createElement(TownHub, { onWork, onOpen: jest.fn() })); });
  // Text and labels only: button props now carry icon elements, which JSON cannot hold.
  const tree = renderer!.root.findAll(n => typeof n.props.children === 'string' || typeof n.props.accessibilityLabel === 'string')
    .map(n => `${n.props.children ?? ''}|${n.props.accessibilityLabel ?? ''}`).join('\n');
  for (const copy of ['Train your first troops', 'Play the campaign', 'Pay judgment debt']) expect(tree).not.toContain(copy);
  const next = renderer!.root.findAll(n => n.props.testID === 'town-next-action' && typeof n.props.onPress === 'function')[0];
  if (next) await act(async () => next.props.onPress());
  expect(onWork).not.toHaveBeenCalledWith(expect.objectContaining({ tab: 'Army' }));
  expect(onWork).not.toHaveBeenCalledWith(expect.objectContaining({ tab: 'Legal' }));
});

it('shows the one bottom bar on every screen and Home always returns to the town', async () => {
  for (let index = 0; index < routes.length; index++) {
    const state: any = { routes, index };
    const navigation = { navigate: jest.fn() };
    await act(async () => { renderer = TestRenderer.create(React.createElement(MainTabBar, { state, navigation } as any)); });
    expect(renderer!.root.findAll(n => n.props.testID === 'main-tab-bar').length).toBeGreaterThan(0);
    const home = renderer!.root.findAll(n => n.props.testID === 'main-tab-home' && typeof n.props.onPress === 'function')[0];
    await act(async () => home.props.onPress());
    expect(navigation.navigate).toHaveBeenCalledWith('Dashboard', { view: 'town' });
    await act(async () => renderer!.unmount()); renderer = undefined;
  }
});

it('marks the tab a screen belongs to as selected', async () => {
  const navigation = { navigate: jest.fn() };
  await act(async () => { renderer = TestRenderer.create(React.createElement(MainTabBar, { state: { routes, index: routes.findIndex(r => r.name === 'Legal') }, navigation } as any)); });
  const under = renderer!.root.findAll(n => n.props.testID === 'main-tab-underworld' && n.props.accessibilityState)[0];
  expect(under.props.accessibilityState.selected).toBe(true);
});

it('provides the next tutorial destination from another screen', async () => {
  mockStep = 5;
  const navigation = { navigate: jest.fn() };
  await act(async () => { renderer = TestRenderer.create(React.createElement(MainTabBar, { state: { routes, index: 1 }, navigation } as any)); });
  expect(mockRegister.mock.calls.some(call => call[0] === 'portfolio-tab')).toBe(true);
  const next = renderer!.root.findAll(n => n.props.accessibilityLabel === 'Portfolio' && typeof n.props.onPress === 'function')[0];
  await act(async () => next.props.onPress());
  expect(navigation.navigate).toHaveBeenCalledWith('Portfolio', undefined);
});

it('opens the property district directly for the first tutorial destination', async () => {
  mockStep = 1;
  const navigation = { navigate: jest.fn() };
  await act(async () => { renderer = TestRenderer.create(React.createElement(MainTabBar, { state: { routes, index: 3 }, navigation } as any)); });
  const next = renderer!.root.findAll(n => n.props.accessibilityLabel === 'Properties' && typeof n.props.onPress === 'function')[0];
  await act(async () => next.props.onPress());
  expect(navigation.navigate).toHaveBeenCalledWith('Empire', {townEntry:'properties'});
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

it('gives Empire HQ its own header button on Home', async () => {
  const onHQ=jest.fn();
  await act(async () => {renderer=TestRenderer.create(React.createElement(TownHud,{name:'A',avatarId:'avatar1',hqLevel:2,hqTitle:'',notifications:0,onProfile:jest.fn(),onNotifications:jest.fn(),onMenu:jest.fn(),onHQ}));});
  const hq=renderer!.root.findAll(n=>typeof n.props.onPress==='function'&&n.props.onPress===onHQ);
  expect(hq.length).toBeGreaterThan(0);
  await act(async () => {renderer!.update(React.createElement(TownHud,{name:'A',avatarId:'avatar1',hqLevel:2,hqTitle:'',notifications:0,onProfile:jest.fn(),onNotifications:jest.fn(),onMenu:jest.fn()}));});
  expect(renderer!.root.findAll(n=>n.props.onPress===onHQ)).toHaveLength(0);
});

it('places profile and balances together and keeps the dock outside the scene',async()=>{
  await act(async()=>{renderer=TestRenderer.create(React.createElement(TownHub,{onOpen:jest.fn(),header:React.createElement(View,{testID:'profile-header'})}));});
  const stage=renderer!.root.findAll(n => n.type === View && n.props.testID==='town-scene')[0];
  const masthead=renderer!.root.findAll(n=>n.type===View && n.props.testID==='town-masthead')[0];
  expect(masthead.findAll(n=>n.props.testID==='profile-header').length).toBeGreaterThan(0);
  expect(masthead.findAll(n=>n.props.testID==='town-balances').length).toBeGreaterThan(0);
  expect(stage.findAll(n=>n.props.testID==='town-quick-dock')).toHaveLength(0);
});

it('keeps Inventory on the map controls and Places in the dock, with no second bar',async()=>{
  const onOpen=jest.fn(),onInventory=jest.fn();
  await act(async()=>{renderer=TestRenderer.create(React.createElement(TownHub,{onOpen,onInventory}));});
  await layoutTown();
  expect(renderer!.root.findAll(node=>node.props.testID==='town-quick-dock').length).toBeGreaterThan(0);
  const inventory=renderer!.root.findAll(node=>node.props.accessibilityLabel===t('Inventory')&&typeof node.props.onPress==='function')[0];
  await act(async()=>inventory.props.onPress());expect(onInventory).toHaveBeenCalledTimes(1);
  for(const label of ['World','Battle Reports'])expect(renderer!.root.findAll(node=>node.props.accessibilityLabel===t(label)&&typeof node.props.onPress==='function')).toHaveLength(0);
  expect(onOpen).not.toHaveBeenCalled();
  const places=renderer!.root.findAll(node=>node.props.testID==='hub-open-places'&&typeof node.props.onPress==='function');
  expect(places.length).toBeGreaterThan(0);
  await act(async()=>places[0].props.onPress());
  expect(renderer!.root.findAll(node=>node.props.title==='Places' && node.props.visible===true).length).toBeGreaterThan(0);
});

it('shows HQ-locked shortcuts as locked and explains instead of navigating, then opens them at the right HQ level', async () => {
  const navigation = { navigate: jest.fn() };
  mockBusiness = { hqLevel: 1, hqLegacyAccess: [] };
  await act(async () => { renderer = TestRenderer.create(React.createElement(MainTabBar, { state: { routes, index: 1 }, navigation } as any)); });
  const army = renderer!.root.findAll(n => n.props.accessibilityLabel === 'Army, Locked' && typeof n.props.onPress === 'function')[0];
  expect(army).toBeTruthy();
  // keeps its own name and shows which HQ level opens it
  expect(renderer!.root.findAll(n => n.props.testID === 'main-tab-lock-army').length).toBeGreaterThan(0);
  expect(renderer!.root.findAll(n => n.props.testID === 'main-tab-lock-business')).toHaveLength(0);
  await act(async () => army.props.onPress());
  expect(navigation.navigate).not.toHaveBeenCalledWith('Army', undefined);
  await act(async () => renderer!.unmount()); renderer = undefined;

  mockBusiness = { hqLevel: 3, hqLegacyAccess: [] };
  await act(async () => { renderer = TestRenderer.create(React.createElement(MainTabBar, { state: { routes, index: 1 }, navigation } as any)); });
  const open = renderer!.root.findAll(n => n.props.accessibilityLabel === 'Army' && typeof n.props.onPress === 'function')[0];
  await act(async () => open.props.onPress());
  expect(navigation.navigate).toHaveBeenCalledWith('Army', undefined);
});
