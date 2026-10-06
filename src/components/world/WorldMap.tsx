import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, PanResponder, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Line, Path, Pattern, Rect, Text as SvgText, type GProps } from 'react-native-svg';
import { Anchor, FlaskConical, Landmark, LocateFixed, MapPinned, Minus, Plus, Trophy, Users } from 'lucide-react-native';
import { Btn3D, Caption, IconBtn3D, Label, Tabs3D } from '../ui3d';
import { useSkinThemeName } from '../../theme/skinTheme';
import { useScreenNow } from '../../context/ClockContext';
import { WORLD_SIZE, WORLD_TILE, worldBounds, type WorldBounds, type WorldEstate, type WorldJob } from '../../data/world';
import { estateArchitecture, mapEstates, type WorldMapLayer } from '../../data/worldMap';
import { WorldAtlas, VenueMarker } from './WorldAtlas';
import { EstateArt } from './EstateArt';
import { WORLD_VENUES, venuePositions, type VenueId, type VenueDevelopment, type VenuePosition } from '../../data/worldVenues';
const EMPTY_DEVELOPMENTS = {};

import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useIsFocused } from '@react-navigation/native';
import { cameraAtGesture, cameraTransform, clamp, constrainCamera, needsCameraRebase, type WorldCamera } from '../../data/worldCamera';
export type { WorldCamera } from '../../data/worldCamera';
interface Props {
  estates: WorldEstate[]; selected: string | null; jobs: WorldJob[];
  home: { x: number; y: number }; destination?: { x: number; y: number; seq: number };
  onSelect: (estate: WorldEstate) => void; onRegion: (bounds: WorldBounds) => void;
  serverOffset?: number;
  onPlayers?: () => void;
  onVenueSelect?: (id: VenueId) => void; venueSelected?: VenueId | null; developments?: Partial<Record<VenueId, VenueDevelopment>>;
}

export const WorldMap = memo(function WorldMap({ estates, selected, jobs, home, destination, onSelect, onRegion, serverOffset = 0, onPlayers,
  onVenueSelect, venueSelected, developments = EMPTY_DEVELOPMENTS }: Props) {
  const dark = useSkinThemeName() === 'dark';
  const reducedMotion = useReducedMotion();
  const focused = useIsFocused();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [camera, setCamera] = useState<WorldCamera>({ ...home, zoom: 0.8 });
  const [placesOpen, setPlacesOpen] = useState(false);
  const [layer, setLayer] = useState<WorldMapLayer>('all');
  const filtered = useMemo(() => mapEstates(estates, layer, selected), [estates, layer, selected]);
  const homeKey = `${home.x}:${home.y}`;
  const venueLayout = useRef<{ homeKey: string; positions: VenuePosition[] }>({ homeKey, positions: [] });
  const venues = useMemo(() => onVenueSelect ? venuePositions(home, estates,
    venueLayout.current.homeKey === homeKey ? venueLayout.current.positions : []) : [], [home, homeKey, estates, onVenueSelect]);
  useEffect(() => { venueLayout.current = { homeKey, positions: venues }; }, [homeKey, venues]);
  const padding = Math.max(400, Math.min(640, Math.max(size.width, size.height) * 0.65));
  const minimumZoom = Math.max(0.65, (Math.max(size.width, size.height) + 640) / (WORLD_TILE * 46));
  const maximumZoom = Math.max(1.7, minimumZoom);
  const viewport = useRef({ size, padding, minimumZoom, maximumZoom, reducedMotion });
  viewport.current = { size, padding, minimumZoom, maximumZoom, reducedMotion };
  const rendered = useRef(camera);
  const current = useRef(camera);
  const surface = useRef<View>(null);
  const pageOrigin = useRef({ x: 0, y: 0 });
  const translation = useRef(new Animated.ValueXY()).current;
  const pinch = useRef(new Animated.Value(1)).current;
  const animation = useRef<number | null>(null);
  const wheelTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressPressUntil = useRef(0);
  const gesture = useRef({
    start: camera, anchor: { x: 0, y: 0 }, distance: 0, touches: 0, pinched: false,
  });

  const paint = useCallback((next: WorldCamera) => {
    const transform = cameraTransform(rendered.current, next);
    translation.setValue({ x: transform.x, y: transform.y });
    pinch.setValue(transform.scale);
  }, [translation, pinch]);
  const stopAnimation = useCallback(() => {
    if (animation.current !== null) cancelAnimationFrame(animation.current);
    animation.current = null;
    if (wheelTimer.current !== null) clearTimeout(wheelTimer.current);
    wheelTimer.current = null;
  }, []);
  const moveCamera = useCallback((next: WorldCamera, commit = false) => {
    const view = viewport.current;
    const constrained = constrainCamera(next, view);
    current.current = constrained;
    paint(constrained);
    if (commit || needsCameraRebase(rendered.current, constrained, view.size, view.padding)) {
      setCamera(constrained);
    }
  }, [paint]);
  const finish = useCallback(() => moveCamera(current.current, true), [moveCamera]);

  // Rebase after the drawing commits, preserving any movement since it was queued.
  useLayoutEffect(() => { rendered.current = camera; paint(current.current); }, [camera, size, padding, paint]);
  useLayoutEffect(() => {
    surface.current?.measureInWindow((x, y) => { pageOrigin.current = { x, y }; });
  }, [size]);

  const glide = useCallback((vx: number, vy: number) => {
    stopAnimation();
    if (viewport.current.reducedMotion || Math.hypot(vx, vy) < 0.08) { finish(); return; }
    let velocityX = clamp(vx, -1.8, 1.8), velocityY = clamp(vy, -1.8, 1.8);
    let previous = 0, elapsed = 0;
    const frame = (time: number) => {
      const dt = previous ? Math.min(32, time - previous) : 16;
      previous = time; elapsed += dt;
      const start = current.current, cell = WORLD_TILE * start.zoom;
      const next = constrainCamera({ ...start, x: start.x - velocityX * dt / cell, y: start.y - velocityY * dt / cell }, viewport.current);
      if (next.x === start.x) velocityX = 0;
      if (next.y === start.y) velocityY = 0;
      moveCamera(next);
      velocityX *= Math.exp(-dt / 160); velocityY *= Math.exp(-dt / 160);
      if (elapsed < 1100 && Math.hypot(velocityX, velocityY) > 0.02) animation.current = requestAnimationFrame(frame);
      else { animation.current = null; finish(); }
    };
    animation.current = requestAnimationFrame(frame);
  }, [stopAnimation, moveCamera, finish]);

  const jumpTo = useCallback((point: { x: number; y: number }) => {
    stopAnimation(); moveCamera({ ...current.current, ...point }, true);
  }, [stopAnimation, moveCamera]);
  const zoomBy = useCallback((amount: number) => {
    stopAnimation();
    const start = current.current, view = viewport.current;
    const target = clamp(start.zoom + amount, view.minimumZoom, view.maximumZoom);
    if (view.reducedMotion) { moveCamera({ ...start, zoom: target }, true); return; }
    let began = 0;
    const frame = (time: number) => {
      if (!began) began = time;
      const progress = Math.min(1, (time - began) / 180), ease = 1 - Math.pow(1 - progress, 3);
      moveCamera({ ...start, zoom: start.zoom + (target - start.zoom) * ease });
      if (progress < 1) animation.current = requestAnimationFrame(frame);
      else { animation.current = null; finish(); }
    };
    animation.current = requestAnimationFrame(frame);
  }, [stopAnimation, moveCamera, finish]);

  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: event => event.nativeEvent.touches.length > 1,
    onMoveShouldSetPanResponder: (event, state) => event.nativeEvent.touches.length > 1 || Math.hypot(state.dx, state.dy) > 5,
    onPanResponderGrant: (event, state) => {
      stopAnimation();
      surface.current?.measureInWindow((x, y) => { pageOrigin.current = { x, y }; });
      const touches = event.nativeEvent.touches;
      const multi = touches.length > 1;
      gesture.current = {
        start: current.current,
        anchor: { x: (multi ? (touches[0].pageX + touches[1].pageX) / 2 : state.x0) - pageOrigin.current.x,
          y: (multi ? (touches[0].pageY + touches[1].pageY) / 2 : state.y0) - pageOrigin.current.y },
        distance: multi ? Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY) : 0,
        touches: multi ? 2 : 1, pinched: multi,
      };
      suppressPressUntil.current = Infinity;
    },
    onPanResponderMove: event => {
      const touches = event.nativeEvent.touches;
      if (!touches.length) return;
      const count = Math.min(2, touches.length);
      const point = {
        x: (count > 1 ? (touches[0].pageX + touches[1].pageX) / 2 : touches[0].pageX) - pageOrigin.current.x,
        y: (count > 1 ? (touches[0].pageY + touches[1].pageY) / 2 : touches[0].pageY) - pageOrigin.current.y,
      };
      const distance = count > 1 ? Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY) : 0;
      const g = gesture.current;
      if (count !== g.touches) {
        gesture.current = { start: current.current, anchor: point, distance, touches: count, pinched: g.pinched || count > 1 };
        return;
      }
      const view = viewport.current;
      const zoom = count > 1 ? g.start.zoom * distance / Math.max(1, g.distance) : g.start.zoom;
      moveCamera(cameraAtGesture(g.start, g.anchor, point, zoom, view.size, view));
    },
    onPanResponderRelease: (_event, state) => {
      suppressPressUntil.current = Date.now() + 180;
      if (gesture.current.pinched) finish();
      else glide(state.vx, state.vy);
      gesture.current.touches = 0;
    },
    onPanResponderTerminate: () => { suppressPressUntil.current = Date.now() + 180; finish(); gesture.current.touches = 0; },
    onPanResponderTerminationRequest: () => false,
  }), [stopAnimation, moveCamera, finish, glide]);

  const selectEstate = useCallback((estate: WorldEstate) => {
    if (Date.now() < suppressPressUntil.current) return;
    stopAnimation(); finish(); onSelect(estate);
  }, [onSelect, stopAnimation, finish]);
  const selectVenue = useCallback((id: VenueId) => {
    if (Date.now() < suppressPressUntil.current) return;
    stopAnimation(); finish(); onVenueSelect?.(id);
  }, [onVenueSelect, stopAnimation, finish]);

  useEffect(() => { if (destination) jumpTo(destination); }, [destination?.seq, destination?.x, destination?.y, jumpTo]);
  useEffect(() => {
    const next = constrainCamera(current.current, viewport.current);
    if (next.zoom !== current.current.zoom) moveCamera(next, true);
  }, [minimumZoom, maximumZoom, moveCamera]);
  useEffect(() => {
    if (size.width && size.height) onRegion(worldBounds(camera.x, camera.y, size.width, size.height, camera.zoom));
  }, [camera, size, onRegion]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        stopAnimation(); finish(); gesture.current.touches = 0; suppressPressUntil.current = 0;
      }
    });
    return () => { subscription.remove(); stopAnimation(); };
  }, [stopAnimation, finish]);
  useEffect(() => {
    if (!focused) { stopAnimation(); finish(); gesture.current.touches = 0; suppressPressUntil.current = 0; }
  }, [focused, stopAnimation, finish]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    type WheelSurface = {
      addEventListener: (type: string, listener: (event: WheelEvent) => void, options?: { passive: boolean }) => void;
      removeEventListener: (type: string, listener: (event: WheelEvent) => void) => void;
      getBoundingClientRect: () => { left: number; top: number };
    };
    const node = surface.current as unknown as WheelSurface | null;
    if (!node?.addEventListener) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault(); stopAnimation();
      const box = node.getBoundingClientRect(), view = viewport.current;
      const point = { x: event.clientX - box.left, y: event.clientY - box.top };
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? view.size.height : 1);
      moveCamera(cameraAtGesture(current.current, point, point,
        current.current.zoom * Math.exp(-clamp(delta, -160, 160) * 0.002), view.size, view));
      wheelTimer.current = setTimeout(() => { wheelTimer.current = null; finish(); }, 120);
    };
    node.addEventListener('wheel', onWheel, { passive: false });
    return () => { node.removeEventListener('wheel', onWheel); stopAnimation(); };
  }, [moveCamera, finish, stopAnimation]);

  const width = size.width + padding * 2, height = size.height + padding * 2;
  const cell = WORLD_TILE * camera.zoom;
  const originX = width / 2 - camera.x * cell, originY = height / 2 - camera.y * cell;
  const palette = dark
    ? { ground: '#16566C', line: '#438A99', water: '#388B9C', ink: '#F1F5F7', neutral: '#A3BAB9', panel: '#203C43' }
    : { ground: '#2695BD', line: '#75CAD5', water: '#75CBCD', ink: '#24333D', neutral: '#657785', panel: '#FFFFFF' };
  const bounds = worldBounds(camera.x, camera.y, size.width, size.height, camera.zoom, padding);
  const visible = useMemo(() => filtered.filter(estate => estate.x >= bounds.min_x - 2 && estate.x <= bounds.max_x + 2
    && estate.y >= bounds.min_y - 2 && estate.y <= bounds.max_y + 2),
  [filtered, bounds.min_x, bounds.min_y, bounds.max_x, bounds.max_y]);
  return <View style={styles.root} onLayout={e => {
    const { width: w, height: h } = e.nativeEvent.layout;
    setSize(previous => previous.width === w && previous.height === h ? previous : { width: w, height: h });
  }}>
    <View ref={surface} style={StyleSheet.absoluteFill} {...responder.panHandlers}>
    {size.width > 0 && <Animated.View style={[styles.layer, { left: -padding, top: -padding, width, height,
      transform: [{ translateX: translation.x }, { translateY: translation.y }, { scale: pinch }] }]}>
      <Svg width={width} height={height}>
        <Defs><Pattern id="atlas-water" width={cell * 2} height={cell} patternUnits="userSpaceOnUse" x={originX} y={originY}>
          <Rect width={cell * 2} height={cell} fill={palette.ground} />
          <Path d={`M${cell * 0.2} ${cell * 0.3}q${cell * 0.15}-${cell * 0.07} ${cell * 0.3} 0M${cell * 1.1} ${cell * 0.7}q${cell * 0.2}-${cell * 0.08} ${cell * 0.4} 0`} stroke={palette.water} strokeWidth={2} opacity={0.65} fill="none" />
        </Pattern></Defs>
        <Rect width={width} height={height} fill="url(#atlas-water)" />
        <WorldAtlas originX={originX} originY={originY} cell={cell} home={home} estates={visible} venues={venues} bounds={bounds} dark={dark} />
        <Rect x={originX - cell / 2} y={originY - cell / 2} width={WORLD_SIZE * cell} height={WORLD_SIZE * cell}
          fill="none" stroke={palette.water} strokeWidth={3} />
        {jobs.filter(j => ['raid', 'duel', 'spy', 'objective'].includes(j.kind)).map(job => {
          const x1 = originX + job.from_x * cell; const y1 = originY + job.from_y * cell;
          const x2 = originX + job.to_x * cell; const y2 = originY + job.to_y * cell;
          const color = job.kind === 'raid' ? '#DC6767' : job.kind === 'spy' ? '#D5A749' : '#539AD0';
          return <G key={job.id}><Line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={2} strokeDasharray="5 6" />
            <MarchDot job={job} x1={x1} y1={y1} x2={x2} y2={y2} color={color} offset={serverOffset} /></G>;
        })}
        {visible.map(estate => <EstateMarker key={estate.player_code} estate={estate}
          x={originX + estate.x * cell} y={originY + estate.y * cell} zoom={camera.zoom}
          selected={selected === estate.player_code} compact={camera.zoom < 0.85 || visible.length > 60}
          ink={palette.ink} neutral={palette.neutral} panel={palette.panel} onSelect={selectEstate} />)}
        {onVenueSelect && venues.map(venue => <VenueMarker key={venue.id} venue={venue} x={originX + venue.x * cell} y={originY + venue.y * cell} zoom={camera.zoom}
          level={developments[venue.id]?.level ?? 0} active={!!developments[venue.id]?.project} selected={venueSelected === venue.id} dark={dark} onSelect={selectVenue} />)}
      </Svg>
      {Platform.OS === 'web' && <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        {visible.map(estate => {
          const compact = (camera.zoom < 0.85 || visible.length > 60) && !estate.mine && selected !== estate.player_code;
          return <Pressable key={estate.player_code} accessibilityRole="button"
          accessibilityLabel={`${estate.username}, power ${estate.power}`} onPress={() => selectEstate(estate)}
          style={{ position: 'absolute', left: originX + estate.x * cell - (compact ? 24 : 47), top: originY + estate.y * cell - (compact ? 30 : 58), width: compact ? 48 : 94, height: compact ? 54 : 116 }} />;
        })}
        {onVenueSelect && venues.map(venue => <Pressable key={venue.id} accessibilityRole="button" accessibilityLabel={WORLD_VENUES.find(v => v.id === venue.id)!.name}
          onPress={() => selectVenue(venue.id)} style={{ position: 'absolute', left: originX + venue.x * cell - 47, top: originY + venue.y * cell - 49, width: 94, height: 106 }} />)}
      </View>}
    </Animated.View>}
    </View>
    <View style={[styles.sector, { backgroundColor: palette.panel, borderColor: palette.line }]} pointerEvents="none">
      <Label size={9}>SECTOR {String.fromCharCode(65 + Math.floor(camera.x / 16))}{Math.floor(camera.y / 16) + 1}</Label>
      <Caption size={10}>{filtered.length} {filtered.length === 1 ? 'estate' : 'estates'} loaded</Caption>
    </View>
    {!selected && !venueSelected && <View style={styles.minimap}>
      <Pressable onPress={e => {
        const { locationX, locationY } = e.nativeEvent;
        jumpTo({ x: locationX / 84 * WORLD_SIZE, y: locationY / 84 * WORLD_SIZE });
      }} accessibilityLabel="World minimap" accessibilityRole="button">
      <Svg width={84} height={84} pointerEvents="none">
        <Rect width={84} height={84} rx={4} fill={palette.ground} stroke={palette.line} />
        {filtered.map(estate => <Circle key={estate.player_code} cx={(estate.x + 0.5) / WORLD_SIZE * 84}
          cy={(estate.y + 0.5) / WORLD_SIZE * 84} r={estate.mine ? 3 : 1.5} fill={estate.mine ? '#2EAC85' : estate.raids ? '#D46666' : '#448FD0'} />)}
        {venues.map(v => <Circle key={v.id} cx={(v.x + 0.5) / WORLD_SIZE * 84} cy={(v.y + 0.5) / WORLD_SIZE * 84} r={1.5} fill="#EACA74" />)}
        <Rect x={clamp(camera.x - size.width / (cell * 2), 0, WORLD_SIZE) / WORLD_SIZE * 84}
          y={clamp(camera.y - size.height / (cell * 2), 0, WORLD_SIZE) / WORLD_SIZE * 84}
          width={Math.min(84, size.width / cell / WORLD_SIZE * 84)} height={Math.min(84, size.height / cell / WORLD_SIZE * 84)}
          fill="none" stroke={palette.ink} strokeWidth={1} />
      </Svg>
      </Pressable>
    </View>}
    <View style={[styles.layers, { width: Math.max(0, size.width - 80) }]}><Tabs3D active={layer} onChange={key => setLayer(key as WorldMapLayer)} height={40}
      tabs={[{ key: 'all', label: 'Estates' }, { key: 'allies', label: 'Allies' }, { key: 'contested', label: 'Contested' }]} material="blue" scrollable /></View>
    <View style={styles.controls}>
      {onPlayers && <IconBtn3D icon={<Users size={19} color="#FFFFFF" />} accessibilityLabel="Browse player estates" material="blue" size={42} onPress={onPlayers} />}
      {!!onVenueSelect && <IconBtn3D icon={<MapPinned size={19} color="#FFFFFF" />} accessibilityLabel="Explore venues" material="gold" size={42} onPress={() => setPlacesOpen(v => !v)} />}
      <IconBtn3D icon={<LocateFixed size={19} color="#FFFFFF" />} accessibilityLabel="Recenter on your estate"
        material="teal" size={42} onPress={() => jumpTo(home)} />
      <IconBtn3D icon={<Plus size={19} color="#FFFFFF" />} accessibilityLabel="Zoom in"
        material="steel" size={42} onPress={() => zoomBy(0.2)} />
      <IconBtn3D icon={<Minus size={19} color="#FFFFFF" />} accessibilityLabel="Zoom out"
        material="steel" size={42} onPress={() => zoomBy(-0.2)} />
    </View>
    {placesOpen && onVenueSelect && <View style={[styles.places, { backgroundColor: palette.panel, borderColor: palette.line }]}>
      {WORLD_VENUES.map(rule => {
        const venue = venues.find(v => v.id === rule.id), Icon = rule.id === 'stadium' ? Trophy : rule.id === 'harbor' ? Anchor : rule.id === 'laboratory' ? FlaskConical : Landmark;
        return <Btn3D key={rule.id} label={rule.name} icon={<Icon size={16} color="#FFFFFF" />} size="sm" material="teal" fullWidth disabled={!venue}
          onPress={() => { if (venue) { jumpTo(venue); onVenueSelect(rule.id); setPlacesOpen(false); } }} />;
      })}
    </View>}
    {!selected && !venueSelected && <View pointerEvents="none" style={styles.coordinates}>
      <Svg width={130} height={24}><Rect width={130} height={24} rx={4} fill={palette.panel} />
        <SvgText x={65} y={16} fontSize={10} fontWeight="600" fill={palette.ink} textAnchor="middle">
          {`X ${Math.round(camera.x)}  Y ${Math.round(camera.y)}  ${Math.round(camera.zoom * 100)}%`}
        </SvgText></Svg>
    </View>}
  </View>;
});

const MarchDot = memo(function MarchDot({ job, x1, y1, x2, y2, color, offset }: {
  job: WorldJob; x1: number; y1: number; x2: number; y2: number; color: string; offset: number;
}) {
  const now = useScreenNow(5_000) + offset;
  const start = Date.parse(job.started_at); const end = Date.parse(job.due_at);
  const fraction = clamp((now - start) / Math.max(1, end - start), 0, 1);
  const progress = job.status === 'returning' ? 1 - fraction : fraction;
  return <Circle cx={x1 + (x2 - x1) * progress} cy={y1 + (y2 - y1) * progress} r={5} fill={color} stroke="#FFFFFF" strokeWidth={1} />;
});

const EstateMarker = memo(function EstateMarker({ estate, x, y, zoom, selected, compact, ink, neutral, panel, onSelect }: {
  estate: WorldEstate; x: number; y: number; zoom: number; selected: boolean; compact: boolean;
  ink: string; neutral: string; panel: string; onSelect: (estate: WorldEstate) => void;
}) {
  const color = estate.mine ? '#2EAC85' : estate.friend ? '#448FD0' : estate.raids ? '#D46666' : neutral;
  const architecture = useMemo(() => estateArchitecture(estate.properties), [estate.properties]);
  // RN Web replaces SVG groups with HTML buttons when accessibilityRole is set.
  const touch: Pick<GProps, 'onPress' | 'accessibilityLabel'> & { accessibilityRole?: 'button' } = Platform.OS === 'web' ? {} : { onPress: () => onSelect(estate),
    accessibilityLabel: `${estate.username}, power ${estate.power}`, accessibilityRole: 'button' as const };
  if (compact && !selected && !estate.mine) return <G transform={`translate(${x},${y})`}
    {...touch}>
    <Rect x={-24} y={-30} width={48} height={54} fill="transparent" />
    <G transform="scale(.58)"><EstateArt architecture={architecture} accent={color} compact /></G>
  </G>;
  return <G transform={`translate(${x},${y})`} {...touch}>
    <Rect x={-47} y={-58} width={94} height={116} fill="transparent" />
    <G transform={`scale(${Math.min(1.15, zoom)})`}>
      {selected && <Ellipse cy={13} rx={43} ry={25} fill="none" stroke={color} strokeWidth={3} />}
      <EstateArt architecture={architecture} accent={color} />
      <Line x1={27} y1={-13} x2={27} y2={-45} stroke="#EBF4E8" strokeWidth={2} />
      <Path d="M27-45L44-40L27-34Z" fill={color} />
      {estate.mine && <Circle cx={27} cy={-49} r={4} fill="#EDD58A" />}
      {!estate.raids && <Circle cx={-26} cy={-18} r={5} fill="#FFFFFF" stroke={color} strokeWidth={2} />}
    </G>
    {(zoom >= 0.85 || selected || estate.mine) && <G>
      <Rect x={-47} y={34} width={94} height={29} rx={4} fill={panel} opacity={0.96} stroke={selected ? color : 'transparent'} />
      <SvgText x={0} y={46} fill={ink} fontWeight={estate.mine ? '700' : '500'} fontSize={9} textAnchor="middle">{estate.mine ? 'Your empire' : estate.username.length > 14 ? `${estate.username.slice(0, 12)}..` : estate.username}</SvgText>
      <SvgText x={0} y={58} fill={ink} opacity={0.72} fontSize={8} textAnchor="middle">{estate.power >= 1000 ? `${(estate.power / 1000).toFixed(1)}K` : Math.round(estate.power)} power</SvgText>
    </G>}
  </G>;
});

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, overflow: 'hidden', ...(Platform.OS === 'web' ? { touchAction: 'none' } as object : {}) },
  layer: { position: 'absolute' }, controls: { position: 'absolute', right: 12, top: 12, gap: 9 },
  sector: { position: 'absolute', left: 12, top: 12, borderWidth: 1, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 8, gap: 3 },
  minimap: { position: 'absolute', left: 12, top: 112 },
  layers: { position: 'absolute', left: 12, top: 64, maxWidth: '78%' },
  coordinates: { position: 'absolute', left: 12, bottom: 10 },
  places: { position: 'absolute', top: 12, right: 66, width: 220, maxWidth: '72%', padding: 8, gap: 8, borderWidth: 1, borderRadius: 8 },
});
