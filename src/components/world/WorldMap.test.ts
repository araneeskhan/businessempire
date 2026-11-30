import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { WorldMap } from './WorldMap';
import type { WorldEstate } from '../../data/world';
import { PanResponder, Platform, StyleSheet, type GestureResponderEvent, type PanResponderGestureState } from 'react-native';

jest.mock('../../theme/skinTheme', () => ({ useSkinThemeName: () => 'light' }));
jest.mock('../../hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('../../context/ClockContext', () => ({ useScreenNow: () => Date.UTC(2026, 9, 12) }));
jest.mock('./EstateArt', () => ({ EstateArt: () => null }));
jest.mock('./AllianceLandmarkArt', () => ({ AllianceLandmarkArt: () => null }));
jest.mock('./WorldAtlas', () => {
  const React = require('react'), { View } = require('react-native');
  return { WorldAtlas: (props: any) => React.createElement(View, { testID: 'atlas', ...props }),
    VenueMarker: (props: any) => React.createElement(View, { testID: `venue-${props.venue.id}` }) };
});
jest.mock('../ui3d', () => {
  const React = require('react'), { View, Text, Pressable } = require('react-native');
  const text = ({ children }: any) => React.createElement(Text, {}, children);
  return { Surface3D: ({ children }: any) => React.createElement(View, {}, children), Caption: text, Label: text, ValueSm: text,
    Tabs3D: ({ tabs, onChange }: any) => React.createElement(View, {}, tabs.map((tab: any) => React.createElement(Pressable, {
      key: tab.key, accessibilityLabel: tab.label, accessibilityRole: 'tab', onPress: () => onChange(tab.key),
    }))),
    IconBtn3D: () => null, Btn3D: ({ label, onPress }: any) => React.createElement(Pressable, {
      accessibilityRole: 'button', accessibilityLabel: label, onPress,
    }, React.createElement(Text, {}, label)) };
});

const estate = (code: string, patch: Partial<WorldEstate> = {}): WorldEstate => ({
  player_code: code, username: code, empire_name: code, avatar_id: 'don', world_id: 1,
  x: 48, y: 48, power: 20, wealth_tier: 'Growing', properties: [], mine: false,
  friend: false, raids: false, duels: false, shield_until: '', ...patch,
});
const home = estate('home', { mine: true });
it('groups sector information and all filters in one compact map strip',async()=>{
 const test=await render([home,estate('friend',{friend:true,x:49})]);
 try{
  const strip=test.root.findAll(n=>n.props.testID==='map-overview-strip')[0];
  expect(strip.findAll(n=>n.props.accessibilityRole==='tab'&&typeof n.props.onPress==='function')).toHaveLength(3);
  const summary=JSON.stringify(test.renderer.toJSON());
  expect(summary).toContain('SECTOR');
  expect(test.button('World minimap')).toBeDefined();
 }finally{await act(async()=>test.renderer.unmount());}
});
it('keeps map gestures available when the floating player browser covers map controls', async () => {
 const test = await render([home], null, { chromeInset: 61, controlsCovered: true });
 try {
  expect(test.root.findAll(node => node.props.testID === 'map-overview-strip')).toHaveLength(0);
  expect(test.button('World minimap')).toBeUndefined();
  const surface = test.root.findAll(node => node.props.testID === 'world-map-gesture-surface')[0];
  expect(surface.props.pointerEvents).toBe('auto');
  expect(test.onRegion).toHaveBeenCalledTimes(1);
 } finally { await act(async () => test.renderer.unmount()); }
});
async function render(estates: WorldEstate[], selected: string | null = null, extras: Partial<React.ComponentProps<typeof WorldMap>> = {}) {
  let renderer: ReactTestRenderer;
  const onSelect = jest.fn(), onRegion = jest.fn(), onVenueSelect = jest.fn();
  await act(async () => { renderer = TestRenderer.create(React.createElement(WorldMap, {
    estates, selected, jobs: [], home, onSelect, onRegion, onVenueSelect, online: true, ...extras,
  })); });
  const root = renderer!.root;
  await act(async () => root.findAll(n => typeof n.props.onLayout === 'function')[0].props.onLayout({
    nativeEvent: { layout: { width: 390, height: 600 } },
  }));
  const button = (label: string) => root.findAll(n => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
  const atlas = () => root.findAll(n => n.props.testID === 'atlas')[0].props;
  return { renderer: renderer!, root, button, atlas, onSelect, onVenueSelect, onRegion };
}

it('filters real estates and venues while retaining home and selected context', async () => {
  const ally = estate('ally', { ally: true, x: 49 }), rival = estate('rival', { raids: true, y: 49 });
  const test = await render([home, ally, rival], 'rival');
  try {
    expect(test.atlas().venues).toHaveLength(4);
    await act(async () => test.button('Allies, 1 loaded').props.onPress());
    expect(test.atlas().venues).toHaveLength(0);
    expect(test.atlas().occupiedEstates.map((e: WorldEstate) => e.player_code)).toEqual(['home', 'ally', 'rival']);
    expect(test.atlas().occupiedVenues).toHaveLength(4);
    expect(test.atlas().estates.map((e: WorldEstate) => e.player_code)).toEqual(['home', 'rival', 'ally']);
    expect(JSON.stringify(test.renderer.toJSON())).toContain('Selected estate kept visible.');
    await act(async () => test.button('Contested, 1 loaded').props.onPress());
    expect(test.atlas().estates.map((e: WorldEstate) => e.player_code)).toEqual(['home', 'rival']);
    await act(async () => test.button('Estates, 3 loaded').props.onPress());
    expect(test.atlas().venues).toHaveLength(4);
    expect(test.onSelect).not.toHaveBeenCalled();
  } finally { await act(async () => test.renderer.unmount()); }
});
it.each([['mine','Silver mine'],['camp','Raider camp'],['ruins','Ancient ruins'],['convoy','Supply convoy']] as const)('opens %s details through a native hit target and reserves scenery space',async(kind,name)=>{
  const mine={id:'silver-test',world_id:1,x:49.5,y:48.5,level:1,busy_until:null,site_type:kind},onMineSelect=jest.fn();
  const test=await render([home],null,{mines:[mine],onMineSelect});
  try{
    expect(test.atlas().occupiedSites).toEqual([mine]);
    expect(test.root.findAll(node=>node.props.testID==='expedition-marker-silver-test').length).toBeGreaterThan(0);
    await act(async()=>test.button(`${name}, Level 1`).props.onPress());
    expect(onMineSelect).toHaveBeenCalledWith(mine);expect(test.onSelect).not.toHaveBeenCalled();
    await act(async()=>test.button('Allies, 0 loaded').props.onPress());
    expect(test.button(`${name}, Level 1`)).toBeUndefined();
  }finally{await act(async()=>test.renderer.unmount());}
});

it('gives a guest a campaign route without empty multiplayer filters', async () => {
  const onCampaign = jest.fn();
  const test = await render([home], null, { online: false, onCampaign, onVenueSelect: undefined });
  try {
    expect(test.button('Allies, 0 loaded')).toBeUndefined();
    expect(test.button('Contested, 0 loaded')).toBeUndefined();
    expect(test.atlas().venues).toHaveLength(0);
    await act(async () => test.button('Campaign').props.onPress());
    expect(onCampaign).toHaveBeenCalledTimes(1);
  } finally { await act(async () => test.renderer.unmount()); }
});

it('opens expedition destinations separately from optional local venues', async () => {
  const mine = {id: 'silver', world_id: 1, x: 49, y: 50, level: 1, busy_until: null};
  const onMineSelect = jest.fn(), onAlliance = jest.fn();
  const test = await render([home], null, { onVenueSelect: undefined, mines: [mine, { ...mine, id: 'ruins', site_type: 'ruins', level: 2 }], onMineSelect, onAlliance });
  try {
    await act(async () => test.button('Expeditions').props.onPress());
    expect(test.button('Explore venues')).toBeUndefined();
    expect(test.button('Ancient ruins · Level 2 · 49:50 · Available')).toBeDefined();
    await act(async () => test.button('Silver mine').props.onPress());
    expect(test.button('Ancient ruins · Level 2 · 49:50 · Available')).toBeUndefined();
    await act(async () => test.button('Silver mine · Level 1 · 49:50 · Available').props.onPress());
    expect(onMineSelect).toHaveBeenCalledWith(mine);
    await act(async () => test.button('Alliance').props.onPress());
    expect(onAlliance).toHaveBeenCalledTimes(1);
  } finally { await act(async () => test.renderer.unmount()); }
});

it('toggles route and venue layers and restores venues when choosing a destination', async () => {
  const test = await render([home]);
  try {
    await act(async () => test.button('Map settings').props.onPress());
    await act(async () => test.button('Mission & venue routes').props.onPress());
    expect(test.atlas().routes).toBe(false);
    await act(async () => test.button('Venue markers').props.onPress());
    expect(test.atlas().venues).toHaveLength(0);
    await act(async () => test.button('Tactical terrain').props.onPress());
    expect(JSON.stringify(test.renderer.toJSON())).toContain('OPEN PLAINS');
    await act(async () => test.button('Explore venues').props.onPress());
    expect(test.button('Tactical terrain')).toBeUndefined();
    await act(async () => test.button('Victory Stadium').props.onPress());
    expect(test.atlas().venues).toHaveLength(4);
    expect(test.onRegion).toHaveBeenCalled();
  } finally { await act(async () => test.renderer.unmount()); }
});

it('maps minimap presses to tile centers and handles missing coordinates safely', async () => {
  const test = await render([home]);
  try {
    await act(async () => test.button('World minimap').props.onPress({ nativeEvent: { locationX: 0, locationY: 84 } }));
    expect(test.onRegion.mock.calls.at(-1)[0]).toMatchObject({ min_x: 0, max_y: 95 });
    await act(async () => test.button('World minimap').props.onPress({ nativeEvent: {} }));
    expect(test.onRegion.mock.calls.at(-1)[0].min_x).toBeGreaterThan(0);
    expect(test.onRegion.mock.calls.at(-1)[0].max_y).toBeLessThan(95);
  } finally { await act(async () => test.renderer.unmount()); }
});
it('keeps other players prominent at the default zoom with accessible selection',async()=>{
 const rival=estate('rival',{x:51,y:50,empire_name:'Riverside Empire'}),test=await render([home,rival]);
 try{
  const marker=test.root.findAll(node=>node.props.testID==='estate-landmark-rival')[0];
  expect(Number(marker.props.transform.match(/scale\(([^)]+)\)/)[1])).toBeGreaterThanOrEqual(.9);
  expect(JSON.stringify(test.renderer.toJSON())).toContain('Riverside Empire');
  await act(async()=>test.button('rival, 20 power').props.onPress());expect(test.onSelect).toHaveBeenCalledWith(rival);
 }finally{await act(async()=>test.renderer.unmount());}
});

it('captures drags over marker buttons, moves the map, and suppresses accidental selection', async () => {
  const create = jest.spyOn(PanResponder, 'create');
  const test = await render([home]);
  const now = jest.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 9, 25));
  const handlers = create.mock.calls[0][0];
  const touch = (x: number, y: number) => ({ nativeEvent: { touches: [{ pageX: x, pageY: y }] } }) as GestureResponderEvent;
  const state = (dx: number, dy = 0) => ({ dx, dy }) as PanResponderGestureState;
  try {
    expect(handlers.onStartShouldSetPanResponderCapture!(touch(100, 100), state(0))).toBe(false);
    expect(handlers.onMoveShouldSetPanResponderCapture!(touch(102, 101), state(2, 1))).toBe(false);
    expect(handlers.onMoveShouldSetPanResponderCapture!(touch(110, 100), state(10))).toBe(true);
    const before = test.onRegion.mock.calls.at(-1)[0];
    await act(async () => {
      handlers.onPanResponderGrant!(touch(110, 100), state(10));
      handlers.onPanResponderMove!(touch(250, 200), state(150, 100));
      handlers.onPanResponderRelease!(touch(250, 200), state(150, 100));
    });
    expect(test.onRegion.mock.calls.at(-1)[0]).not.toEqual(before);
    await act(async () => test.button('home, 20 power').props.onPress());
    expect(test.onSelect).not.toHaveBeenCalled();
    const strip = test.root.findAll(node => node.props.testID === 'map-overview-strip')[0];
    expect(strip.props.pointerEvents).toBe('box-none');
  } finally { await act(async () => test.renderer.unmount()); create.mockRestore(); now.mockRestore(); }
});

it('keeps movement made before a marker releases the gesture', async () => {
  const create = jest.spyOn(PanResponder, 'create');
  const test = await render([home]);
  const handlers = create.mock.calls[0][0];
  const touch = (x: number, y: number) => ({ nativeEvent: { touches: [{ pageX: x, pageY: y }] } }) as GestureResponderEvent;
  const state = (dx: number, dy: number) => ({ dx, dy }) as PanResponderGestureState;
  try {
    const before = test.onRegion.mock.calls.at(-1)[0];
    await act(async () => {
      handlers.onStartShouldSetPanResponderCapture!(touch(100, 100), state(0, 0));
      handlers.onPanResponderGrant!(touch(250, 200), state(150, 100));
      handlers.onPanResponderRelease!(touch(250, 200), state(150, 100));
    });
    expect(test.onRegion.mock.calls.at(-1)[0]).not.toEqual(before);
    expect(test.onSelect).not.toHaveBeenCalled();
  } finally { await act(async () => test.renderer.unmount()); create.mockRestore(); }
});

it.each(['android','web'] as const)('drags from passive scenery on %s while keeping native marker hit areas tappable',async platform=>{
  const os=jest.replaceProperty(Platform,'OS',platform),create=jest.spyOn(PanResponder,'create');
  const test=await render([home]);
  const now=jest.spyOn(Date,'now').mockReturnValue(Date.UTC(2026,9,25));
  const handlers=create.mock.calls[0][0];
  const touch=(x:number,y:number)=>({nativeEvent:{touches:[{pageX:x,pageY:y}]}}) as GestureResponderEvent;
  const state={dx:0,dy:0} as PanResponderGestureState;
  try{
    const surface=test.root.findAll(node=>node.props.testID==='world-map-gesture-surface')[0];
    expect(surface.props.collapsable).toBe(false);
    expect(surface.props.pointerEvents).toBe('auto');
    expect(StyleSheet.flatten(surface.props.style).backgroundColor).toBeTruthy();
    expect(test.root.findAll(node=>node.props.testID==='world-map-artwork')[0].props.pointerEvents).toBe('none');
    expect(test.root.findAll(node=>node.props.testID==='world-map-camera-layer')[0].props.pointerEvents).toBe('box-none');
    const targets=test.root.findAll(node=>node.props.testID==='world-map-marker-targets')[0];
    expect(targets.props.pointerEvents).toBe('box-none');
    await act(async()=>test.button('home, 20 power').props.onPress());
    expect(test.onSelect).toHaveBeenCalledWith(home);
    await act(async()=>test.button('Civic Harbor').props.onPress());
    expect(test.onVenueSelect).toHaveBeenCalledWith('harbor');
    expect(handlers.onStartShouldSetPanResponderCapture!(touch(20,300),state)).toBe(false);
    expect(handlers.onStartShouldSetPanResponder!(touch(20,300),state)).toBe(true);
    const before=test.onRegion.mock.calls.at(-1)[0];
    await act(async()=>{
      handlers.onPanResponderGrant!(touch(20,300),state);
      handlers.onPanResponderMove!(touch(170,400),state);
      handlers.onPanResponderRelease!(touch(170,400),state);
    });
    expect(test.onRegion.mock.calls.at(-1)[0]).not.toEqual(before);
    test.onSelect.mockClear();test.onVenueSelect.mockClear();
    await act(async()=>{test.button('home, 20 power').props.onPress();test.button('Civic Harbor').props.onPress();});
    expect(test.onSelect).not.toHaveBeenCalled();expect(test.onVenueSelect).not.toHaveBeenCalled();
  }finally{await act(async()=>test.renderer.unmount());create.mockRestore();os.restore();now.mockRestore();}
});

it('keeps two-finger zoom available on the full map surface',async()=>{
  const create=jest.spyOn(PanResponder,'create'),test=await render([home]);
  const handlers=create.mock.calls[0][0],state={dx:0,dy:0} as PanResponderGestureState;
  const touch=(distance:number)=>({nativeEvent:{touches:[{pageX:150-distance/2,pageY:300},{pageX:150+distance/2,pageY:300}]}}) as GestureResponderEvent;
  try{
    const before=test.atlas().cell;
    expect(handlers.onStartShouldSetPanResponderCapture!(touch(60),state)).toBe(true);
    await act(async()=>{
      handlers.onPanResponderGrant!(touch(60),state);
      handlers.onPanResponderMove!(touch(90),state);
      handlers.onPanResponderRelease!(touch(90),state);
    });
    expect(test.atlas().cell).toBeGreaterThan(before);
  }finally{await act(async()=>test.renderer.unmount());create.mockRestore();}
});

it('draws expedition routes without changing map drag targets',async()=>{
  const job={id:'expedition',kind:'mine' as const,status:'outbound' as const,target_code:null,target_name:'Silver mine',
    started_at:'2026-10-12T00:00:00Z',due_at:'2026-10-12T00:01:00Z',army:{infantry:10,armor:0,artillery:0,spy:0},from_x:48,from_y:48,to_x:49.5,to_y:48.5};
  const test=await render([home],null,{jobs:[job]});
  try{expect(test.root.findAll(node=>node.props.testID==='world-route-expedition').length).toBeGreaterThan(0);
    expect(test.root.findAll(node=>node.props.testID==='world-map-gesture-surface')[0].props.pointerEvents).toBe('auto');
  }finally{await act(async()=>test.renderer.unmount());}
});

it('filters expedition site types without hiding the player estate',async()=>{
  const sites=[{id:'mine',world_id:1,x:49.5,y:48.5,level:1,busy_until:null,site_type:'mine' as const},
    {id:'camp',world_id:1,x:50.5,y:48.5,level:1,busy_until:null,site_type:'camp' as const}];
  const test=await render([home],null,{mines:sites,onMineSelect:jest.fn()});
  try{
    await act(async()=>test.button('Map settings').props.onPress());
    await act(async()=>test.button('Raider camp').props.onPress());
    expect(test.button('Raider camp, Level 1')).toBeUndefined();
    expect(test.button('Silver mine, Level 1')).toBeDefined();
    expect(test.button('home, 20 power')).toBeDefined();
  }finally{await act(async()=>test.renderer.unmount());}
});

it('opens loot search from inventory, ranks matching camps by odds, and lets the player clear the filter', async () => {
  const onMineSelect = jest.fn();
  const near = { id:'near-camp', world_id:1, x:49, y:49, level:1, site_type:'camp' as const, busy_until:null };
  const rich = { ...near, id:'rich-camp', x:50, level:4 };
  const mine = { ...near, id:'other-mine', x:51, site_type:'mine' as const };
  const test = await render([home], null, {
    initialResources:true, initialLootItem:'assault_orders', mines:[near, rich, mine], onMineSelect,
    loot:[{ source:'camp', item:'assault_orders', chance:5, per_level:5, quantity:1, per_tier:0 }],
  });
  const options = () => test.root.findAll(node => typeof node.props.testID === 'string'
    && node.props.testID.startsWith('resource-option-') && typeof node.props.onPress === 'function'
    && node.props.accessibilityRole === 'button');
  try {
    const ids = Array.from(new Set(options().map(node => node.props.testID)));
    expect(ids).toEqual(['resource-option-rich-camp','resource-option-near-camp']);
    await act(async () => test.button('Clear').props.onPress());
    expect(options().some(node => node.props.testID === 'resource-option-other-mine')).toBe(true);
    await act(async () => options().find(node => node.props.testID === 'resource-option-rich-camp')!.props.onPress());
    expect(onMineSelect).toHaveBeenCalledWith(rich);
  } finally { await act(async () => test.renderer.unmount()); }
});

it('draws home-army camps near home and hands a tapped camp to its handler', async () => {
  const onLocalSiteSelect = jest.fn();
  const site = { id: 'campaign_checkpoint', kind: 'campaign' as const, name: 'Checkpoint Zero', x: 50, y: 48, marchSec: 45 };
  const far = { ...site, id: 'far_away', x: 5, y: 5 };
  const test = await render([home], null, { localSites: [site, far], onLocalSiteSelect });
  try {
    expect(test.root.findAll(n => n.props.testID === 'local-site-target-campaign_checkpoint').length).toBeGreaterThan(0);
    expect(test.root.findAll(n => n.props.testID === 'local-site-target-far_away')).toHaveLength(0);
    await act(async () => test.root.findAll(n => n.props.testID === 'local-site-target-campaign_checkpoint' && typeof n.props.onPress === 'function')[0].props.onPress());
    expect(onLocalSiteSelect).toHaveBeenCalledWith(site);
  } finally { await act(async () => test.renderer.unmount()); }
});

it('draws no camps without a handler (guests and other worlds)', async () => {
  const site = { id: 'campaign_checkpoint', kind: 'campaign' as const, name: 'Checkpoint Zero', x: 50, y: 48, marchSec: 45 };
  const test = await render([home], null, { localSites: [site] });
  try { expect(test.root.findAll(n => n.props.testID === 'local-site-target-campaign_checkpoint')).toHaveLength(0); }
  finally { await act(async () => test.renderer.unmount()); }
});
