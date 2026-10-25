import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { View, StyleSheet } from 'react-native';
import { TownHub } from './dashboard/TownHub';
import { TownReturnDock, hasTownReturn } from '../navigation/TownReturnDock';
import { TOWN_BUILDINGS } from '../data/town';
import { LANGUAGES } from '../i18n/languages';
import { setLanguage, t } from '../i18n';
import { TOWN_TRANSLATIONS } from '../i18n/townCatalog';
import { TownHud } from './dashboard/TownHud';

let mockStep = 10;
const mockRegister = jest.fn();
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../hooks/useTabBadges', () => ({ useTabBadges: () => ({ Empire: 3, Portfolio: 1, HQ: 0, Crime: 0, Army: 0, Legal: 2, Dashboard: 1 }) }));
jest.mock('../hooks/useReducedMotion', () => ({ useReducedMotion: () => false }));
jest.mock('./town/TownScene', () => {
  const React = require('react');
  return { TownScene: React.forwardRef((props: any, ref: any) => {
    React.useImperativeHandle(ref, () => ({ zoom: jest.fn(), reset: jest.fn(), highlight: jest.fn() }));
    React.useEffect(() => { props.onMarkers(require('../data/town').TOWN_BUILDINGS.map((b: any) => ({ destination: b.destination, x: b.x * props.width, y: b.y * props.height }))); }, [props.width, props.height]);
    return null;
  }) };
});
jest.mock('../context/CoachmarkContext', () => ({ useRegisterCoachmark: (...args: any[]) => mockRegister(...args) }));
jest.mock('../theme/haptics', () => ({ haptics: { tap: jest.fn() } }));
jest.mock('../store/gameStore', () => ({ useGameStore: (read: any) => read({
  money: { toNumber: () => 5000 }, incomePerSecond: () => ({ toNumber: () => 10 }), netWorth: () => 7500, tutorialStep: mockStep,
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
beforeEach(async () => { mockStep = 10; mockRegister.mockClear(); await setLanguage('en'); jest.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(async () => { if (renderer) await act(async () => renderer!.unmount()); renderer = undefined; await setLanguage('en'); jest.restoreAllMocks(); });
const routes = ['Dashboard', 'Empire', 'Portfolio', 'HQ', 'Crime', 'Army', 'Legal'].map(name => ({ name, key: name }));

it.each(LANGUAGES.map(language => language.code))('opens every building with translated accessible labels in %s', async language => {
  await setLanguage(language);
  const onOpen = jest.fn(), onWorld = jest.fn();
  await act(async () => { renderer = TestRenderer.create(React.createElement(TownHub, { onOpen, onWorld })); });
  const root = renderer!.root.findAll(n => n.type === View && n.props.testID === 'town-scene')[0];
  await act(async () => root.props.onLayout({ nativeEvent: { layout: { width: 320, height: 600 } } }));
  for (const building of TOWN_BUILDINGS) {
    const node = renderer!.root.findAll(n => n.props.testID === `town-building-${building.destination}` && typeof n.props.onPress === 'function')[0];
    expect(node.props.accessibilityLabel).toBe(t(building.label));
    expect(node.props.accessibilityHint).toBe(t(building.detail));
    const style = StyleSheet.flatten(node.props.style({ pressed: false, focused: false }));
    expect(style.width).toBeGreaterThanOrEqual(44);
    await act(async () => node.props.onPress());
    expect(onOpen).toHaveBeenLastCalledWith(building.destination);
  }
  expect(onOpen).toHaveBeenCalledTimes(7);
  const world = renderer!.root.findAll(n => n.props.accessibilityLabel === t('World') && typeof n.props.onPress === 'function')[0];
  await act(async () => world.props.onPress());
  expect(onWorld).toHaveBeenCalledTimes(1);
  expect(renderer!.root.findAll(n => n.props.testID === 'town-scene' &&
    (n.props.dir === 'ltr' || StyleSheet.flatten(n.props.style)?.direction === 'ltr')).length).toBeGreaterThan(0);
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
  await act(async () => {renderer=TestRenderer.create(React.createElement(TownHud,{name:'Dark Horse',avatarId:'avatar1',title:'Tycoon Legend',level:79,xp:100000,notifications:42,onProfile,onNotifications,onMenu}));});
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

it('overlays the HUD on the town rather than reserving a solid header board',async()=>{
  await act(async()=>{renderer=TestRenderer.create(React.createElement(TownHub,{onOpen:jest.fn(),onWorld:jest.fn(),header:React.createElement(View,{testID:'profile-overlay'})}));});
  const overlay=renderer!.root.findAll(n=>n.type===View&&n.props.testID==='town-hud-overlay')[0];
  expect(StyleSheet.flatten(overlay.props.style).position).toBe('absolute');
  expect(overlay.findAll(n=>n.props.testID==='profile-overlay').length).toBeGreaterThan(0);
  expect(StyleSheet.flatten(overlay.props.style).backgroundColor).toBeUndefined();
});
