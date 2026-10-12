import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { WorldMap } from './WorldMap';
import type { WorldEstate } from '../../data/world';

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
  return { Surface3D: ({ children }: any) => React.createElement(View, {}, children), Caption: text, Label: text,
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
async function render(estates: WorldEstate[], selected: string | null = null) {
  let renderer: ReactTestRenderer;
  const onSelect = jest.fn(), onRegion = jest.fn(), onVenueSelect = jest.fn();
  await act(async () => { renderer = TestRenderer.create(React.createElement(WorldMap, {
    estates, selected, jobs: [], home, onSelect, onRegion, onVenueSelect,
  })); });
  const root = renderer!.root;
  await act(async () => root.findAll(n => typeof n.props.onLayout === 'function')[0].props.onLayout({
    nativeEvent: { layout: { width: 390, height: 600 } },
  }));
  const button = (label: string) => root.findAll(n => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
  const atlas = () => root.findAll(n => n.props.testID === 'atlas')[0].props;
  return { renderer: renderer!, root, button, atlas, onSelect, onRegion };
}

it('filters real estates and venues while retaining home and selected context', async () => {
  const ally = estate('ally', { ally: true, x: 49 }), rival = estate('rival', { raids: true, y: 49 });
  const test = await render([home, ally, rival], 'rival');
  try {
    expect(test.atlas().venues).toHaveLength(4);
    await act(async () => test.button('Allies, 1 loaded').props.onPress());
    expect(test.atlas().venues).toHaveLength(0);
    expect(test.atlas().estates.map((e: WorldEstate) => e.player_code)).toEqual(['home', 'rival', 'ally']);
    expect(JSON.stringify(test.renderer.toJSON())).toContain('Selected estate kept visible.');
    await act(async () => test.button('Contested, 1 loaded').props.onPress());
    expect(test.atlas().estates.map((e: WorldEstate) => e.player_code)).toEqual(['home', 'rival']);
    await act(async () => test.button('Estates, 3 loaded').props.onPress());
    expect(test.atlas().venues).toHaveLength(4);
    expect(test.onSelect).not.toHaveBeenCalled();
  } finally { await act(async () => test.renderer.unmount()); }
});

it('shows honest guest empty states without inventing allies or battles', async () => {
  const test = await render([home]);
  try {
    await act(async () => test.button('Allies, 0 loaded').props.onPress());
    expect(JSON.stringify(test.renderer.toJSON())).toContain('No allied estates loaded.');
    expect(test.atlas().estates).toEqual([home]);
    await act(async () => test.button('Contested, 0 loaded').props.onPress());
    expect(JSON.stringify(test.renderer.toJSON())).toContain('No contested estates loaded.');
    expect(JSON.stringify(test.renderer.toJSON())).toContain('Shared world unavailable in guest mode.');
    expect(test.button('Locate matches')).toBeUndefined();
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
