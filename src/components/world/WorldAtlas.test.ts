import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import Svg from 'react-native-svg';
import { WorldAtlas, VenueMarker } from './WorldAtlas';
import * as landscape from '../../data/worldLandscape';

it('draws visible regional scenery without capturing map gestures', async () => {
  let renderer!: ReactTestRenderer;
  await act(async () => { renderer = TestRenderer.create(React.createElement(Svg, {}, React.createElement(WorldAtlas, {
    originX: 0, originY: 0, cell: 72, home: { x: 16, y: 25 }, estates: [], venues: [],
    bounds: { min_x: 10, min_y: 20, max_x: 24, max_y: 32 }, dark: false,
  }))); });
  try {
    expect(renderer.root.findAll(node => node.props.testID === 'atlas-region-western-desert').length).toBeGreaterThan(0);
    expect(renderer.root.findAll(node => node.props.testID === 'atlas-region-southern-desert')).toHaveLength(0);
    expect(renderer.root.findAll(node => node.props.pointerEvents === 'none').length).toBeGreaterThan(0);
  } finally { await act(async () => renderer.unmount()); }
});

it('reuses scenery while the camera stays within the same sectors', async () => {
  const features = jest.spyOn(landscape, 'landscapeFeatures');
  const estates: never[] = [], venues: never[] = [];
  const props = { originX: 0, originY: 0, cell: 72, home: { x: 48, y: 48 }, estates, venues,
    bounds: { min_x: 20, min_y: 40, max_x: 30, max_y: 56 }, dark: false };
  let renderer!: ReactTestRenderer;
  const scene = (next: typeof props) => React.createElement(Svg, {}, React.createElement(WorldAtlas, next));
  try {
    await act(async () => { renderer = TestRenderer.create(scene(props)); });
    const initial = features.mock.calls.length;
    expect(initial).toBeGreaterThan(0);
    await act(async () => renderer.update(scene({ ...props, originX: 25, bounds: { min_x: 21, min_y: 41, max_x: 31, max_y: 57 } })));
    expect(features).toHaveBeenCalledTimes(initial);
    await act(async () => renderer.update(scene({ ...props, bounds: { ...props.bounds, max_x: 32 } })));
    expect(features.mock.calls.length).toBeGreaterThan(initial);
  } finally { if (renderer) await act(async () => renderer.unmount()); features.mockRestore(); }
});

it('keeps the same scenery in world coordinates as the camera scale changes', async () => {
  const features = jest.spyOn(landscape, 'landscapeFeatures');
  const props = { originX: 80, originY: 100, cell: 72, home: { x: 48, y: 48 }, estates: [], venues: [],
    bounds: { min_x: 20, min_y: 40, max_x: 30, max_y: 56 }, dark: false };
  let renderer!: ReactTestRenderer;
  const render = (cell: number) => React.createElement(Svg, {}, React.createElement(WorldAtlas, { ...props, cell }));
  try {
    await act(async () => { renderer = TestRenderer.create(render(72)); });
    const initial = features.mock.calls.length;
    await act(async () => renderer.update(render(108)));
    expect(features).toHaveBeenCalledTimes(initial);
  } finally { if (renderer) await act(async () => renderer.unmount()); features.mockRestore(); }
});

it.each([false, true])('resolves every reusable landscape symbol and gradient (dark: %s)', async dark => {
  let renderer!: ReactTestRenderer;
  await act(async () => { renderer = TestRenderer.create(React.createElement(Svg, {}, React.createElement(WorldAtlas, {
    originX: 0, originY: 0, cell: 72, home: { x: 48, y: 48 }, estates: [], venues: [],
    bounds: { min_x: 20, min_y: 40, max_x: 30, max_y: 56 }, dark,
  }))); });
  try {
    const nodes = renderer.root.findAll(() => true);
    const ids = new Set(nodes.map(node => node.props.id).filter(Boolean));
    const references = nodes.flatMap(node => [node.props.href, node.props.fill, node.props.stroke])
      .filter((value): value is string => typeof value === 'string' && (value.startsWith('#atlas-') || value.startsWith('url(#atlas-')));
    expect(references.length).toBeGreaterThan(30);
    for (const reference of references) expect(ids.has(reference.replace(/^url\(#|^#|\)$/g, ''))).toBe(true);
    const water = nodes.find(node => typeof node.props.id === 'string' && node.props.id.endsWith('-water'))!;
    expect(water.props.gradientUnits).toBe('userSpaceOnUse');
    expect(water.props.x1).toBe(-65);
    expect(water.props.x2).toBe(65);
    // Symbols without a viewBox clip negative artwork coordinates on the web.
    expect(nodes.some(node => node.type === 'RNSVGSymbol')).toBe(false);
    expect(JSON.stringify(renderer.toJSON())).not.toMatch(/NaN|Infinity/);
  } finally { await act(async () => renderer.unmount()); }
});

it('keeps venue names readable and responds to marker selection', async () => {
  const onSelect = jest.fn();
  let renderer!: ReactTestRenderer;
  await act(async () => { renderer = TestRenderer.create(React.createElement(Svg, {}, React.createElement(VenueMarker, {
    venue: { id: 'stadium', x: 40, y: 40 }, x: 100, y: 100, zoom: .8, level: 3,
    active: false, selected: true, dark: false, onSelect,
  }))); });
  try {
    expect(JSON.stringify(renderer.toJSON())).toContain('Victory Stadium');
    const marker = renderer.root.findAll(node => node.props.accessibilityRole === 'button' && typeof node.props.onPress === 'function')[0];
    await act(async () => marker.props.onPress());
    expect(onSelect).toHaveBeenCalledWith('stadium');
  } finally { await act(async () => renderer.unmount()); }
});
