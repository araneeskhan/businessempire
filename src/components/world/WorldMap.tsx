import React, { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, PanResponder, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Line, Path, Pattern, Rect, Text as SvgText } from 'react-native-svg';
import { Anchor, Compass, Eye, Flag, FlaskConical, Landmark, LocateFixed, MapPinned, Maximize, Minus, Plus, SlidersHorizontal, Trophy, Users, X, Pickaxe } from 'lucide-react-native';
import { Btn3D, Caption, IconBtn3D, Label } from '../ui3d';
import { useSkinThemeName } from '../../theme/skinTheme';
import { useScreenNow } from '../../context/ClockContext';
import { WORLD_SIZE, WORLD_TILE, worldBounds, type WorldBounds, type WorldEstate, type WorldJob } from '../../data/world';
import { estateArchitecture, estateMatchesLayer, mapEstates, mapLayerCounts, marchMapProgress, marchRouteExtent, type WorldMapLayer } from '../../data/worldMap';
import {estateMapName,estateMapPresentation,sampleMapDrag,type EstateMapPresentation} from '../../data/worldMapPresentation';
import { MapLayers, MapToggle, MapTool } from './MapControls';
import { WorldAtlas, VenueMarker } from './WorldAtlas';
import { ATLAS_REGIONS, ATLAS_RIVERS, atlasRiverPath, landscapeSectors } from '../../data/worldLandscape';
import { EstateArt } from './EstateArt';
import { WorldResourceDirectory } from './WorldResourceDirectory';
import { ExpeditionMarker } from './ExpeditionMarker';
import { LocalSiteMarker } from './LocalSiteMarker';
import type { LocalCampaignSite } from '../../data/localCampaignSites';
import { EXPEDITION_SITES, type ArmyItem, type ExpeditionKind, type SilverMine } from '../../data/armyExpedition';
import type { FieldLootRule } from '../../data/fieldLoot';
import { AllianceLandmarkArt } from './AllianceLandmarkArt';
import type { AllianceLandmark } from '../../lib/allianceProjects';
import type { VenueBooking } from '../../data/empireEngagement';
import { WORLD_VENUES, venuePositions, type VenueId, type VenueDevelopment, type VenuePosition } from '../../data/worldVenues';
const EMPTY_DEVELOPMENTS = {};
const TERRAIN_COLORS = { plains: '#82C58C', urban: '#D9B65A', highlands: '#A29DD8' };

import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useIsFocused } from '@react-navigation/native';
import { cameraAtGesture, cameraAtWheel, cameraTransform, clamp, constrainCamera, frameCamera, minimapPoint, minimapViewport, needsCameraRebase, type WorldCamera } from '../../data/worldCamera';
import { worldTerrain, WORLD_TERRAIN } from '../../data/worldTactics';
import { LocalizedMessage as GameLocalizedMessage } from "../../i18n/LocalizedText";
import { directionProps } from '../../i18n/layoutDirection';
import { t, useLanguage } from '../../i18n';
import { LocalizedMessage as GameLocalizedMessage2 } from "../../i18n/LocalizedText";


export type { WorldCamera } from '../../data/worldCamera';
interface Props {
  estates: WorldEstate[]; selected: string | null; jobs: WorldJob[]; incoming?: WorldJob[];
  home: { x: number; y: number }; destination?: { x: number; y: number; seq: number };
  onSelect: (estate: WorldEstate) => void; onRegion: (bounds: WorldBounds) => void;
  serverOffset?: number;
  bookings?: VenueBooking[];
  landmark?: AllianceLandmark | null; onLandmarkSelect?: () => void;
  onPlayers?: () => void;
  onCampaign?: () => void;
  onAlliance?: () => void;
  openCampaign?: boolean; freeFieldDispatch?: boolean; initialResources?: boolean; initialLootItem?: ArmyItem;
  loot?: readonly FieldLootRule[];
  mines?: SilverMine[]; onMineSelect?: (mine: SilverMine) => void; onMines?: () => void;
  /** Home-army targets placed around the player's estate (data/localCampaignSites.ts). */
  localSites?: readonly LocalCampaignSite[]; localSitesDone?: ReadonlySet<string>; onLocalSiteSelect?: (site: LocalCampaignSite) => void;
  onHome?: () => void;
  chromeInset?: number;
  /** Space a bottom dock (chat strip, quick actions) takes; bottom controls sit above it. */
  bottomInset?: number;
  controlsCovered?: boolean;
  online?: boolean;
  onVenueSelect?: (id: VenueId) => void; venueSelected?: VenueId | null; developments?: Partial<Record<VenueId, VenueDevelopment>>;
}

const NO_MARCHES: WorldJob[] = [];
const DEFAULT_MAP_ZOOM = .9;
const MINIMAP_SIZE = 84;
const MINIMAP_GROUND = (() => {
  const paths = { highlands: '', urban: '' };
  const size = MINIMAP_SIZE * 8 / WORLD_SIZE;
  for (const sector of landscapeSectors({ min_x: 0, min_y: 0, max_x: WORLD_SIZE - 1, max_y: WORLD_SIZE - 1 })) {
    if (sector.terrain === 'plains') continue;
    const x = sector.x / WORLD_SIZE * MINIMAP_SIZE, y = sector.y / WORLD_SIZE * MINIMAP_SIZE;
    paths[sector.terrain] += `M${x} ${y}h${size}v${size}h-${size}Z`;
  }
  return paths;
})();
export const WorldMap = memo(function WorldMap({ estates, selected, jobs, incoming = NO_MARCHES, home, destination, onSelect, onRegion, serverOffset = 0, onPlayers, onHome, onCampaign, onAlliance,
  onVenueSelect, venueSelected, developments = EMPTY_DEVELOPMENTS, bookings, landmark, onLandmarkSelect, online = false, openCampaign = false, freeFieldDispatch = false, initialResources = false, initialLootItem, loot, mines, onMineSelect, onMines, localSites, localSitesDone, onLocalSiteSelect, chromeInset = 12, bottomInset = 0, controlsCovered = false }: Props) {
  const language = useLanguage();
  const markedSources = useMemo(() => new Set(loot?.filter(rule => rule.chance === 100).map(rule => rule.source)), [loot]);
  const groundPattern = `world-ground-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const dark = useSkinThemeName() === 'dark';
  const reducedMotion = useReducedMotion();
  const focused = useIsFocused();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [camera, setCamera] = useState<WorldCamera>({ ...home, zoom: DEFAULT_MAP_ZOOM });
  const [settledCamera, setSettledCamera] = useState(camera);
  const [placesOpen, setPlacesOpen] = useState(initialResources);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showTerrain, setShowTerrain] = useState(false);
  const [showRoutes, setShowRoutes] = useState(true);
  const [showVenues, setShowVenues] = useState(true);
  const [siteTypes,setSiteTypes]=useState<Record<ExpeditionKind,boolean>>({mine:true,camp:true,ruins:true,convoy:true});
  const [layer, setLayer] = useState<WorldMapLayer>('all');
  const filtered = useMemo(() => mapEstates(estates, layer, selected), [estates, layer, selected]);
  const counts = useMemo(() => mapLayerCounts(estates), [estates]);
  const homeKey = `${home.x}:${home.y}`;
  const venueLayout = useRef<{ homeKey: string; positions: VenuePosition[] }>({ homeKey, positions: [] });
  const venues = useMemo(() => onVenueSelect ? venuePositions(home, estates,
    venueLayout.current.homeKey === homeKey ? venueLayout.current.positions : []) : [], [home, homeKey, estates, onVenueSelect]);
  useEffect(() => { venueLayout.current = { homeKey, positions: venues }; }, [homeKey, venues]);
  const shownVenues = useMemo(() => venues.filter(v => venueSelected === v.id || (layer === 'all' && showVenues)), [venues, venueSelected, layer, showVenues]);
  const landmarkPosition = useMemo(() => {
    if (!landmark) return null;
    const occupied = new Set([...estates, ...venues].map(e => `${e.x}:${e.y}`));
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, -1]]) {
      const x = landmark.x + dx, y = landmark.y + dy;
      if (x >= 1 && x <= 94 && y >= 1 && y <= 94 && !occupied.has(`${x}:${y}`)) return { x, y };
    }
    return null;
  }, [landmark, estates, venues]);
  const padding = Math.max(260, Math.min(480, Math.max(size.width, size.height) * 0.48));
  const minimumZoom = Math.max(0.65, (Math.max(size.width, size.height) + 640) / (WORLD_TILE * 46));
  const maximumZoom = Math.max(1.7, minimumZoom);
  const viewport = useRef({ size, padding, minimumZoom, maximumZoom, reducedMotion });
  viewport.current = { size, padding, minimumZoom, maximumZoom, reducedMotion };
  const rendered = useRef(camera);
  const current = useRef(camera);
  const surface = useRef<View>(null);
  const pageOrigin = useRef({ x: 0, y: 0 });
  const [translation] = useState(() => new Animated.ValueXY());
  const [pinch] = useState(() => new Animated.Value(1));
  const lastPainted = useRef<{ x: number; y: number; scale: number } | null>(null);
  const animation = useRef<number | null>(null);
  const paintFrame = useRef<number | null>(null);
  const rebasePending = useRef(false);
  const wheelTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressPressUntil = useRef(0);
  const touchStart = useRef<{ camera: WorldCamera; point: { x: number; y: number }; time: number } | null>(null);
  const dragSample=useRef({x:0,y:0,time:0,vx:0,vy:0});
  const gesture = useRef({
    start: camera, anchor: { x: 0, y: 0 }, origin: { x: 0, y: 0 }, distance: 0, touches: 0, pinched: false,
  });

  const paint = useCallback((next: WorldCamera) => {
    const transform = cameraTransform(rendered.current, next);
    const previous = lastPainted.current;
    if (!previous || previous.x !== transform.x) translation.x.setValue(transform.x);
    if (!previous || previous.y !== transform.y) translation.y.setValue(transform.y);
    if (!previous || previous.scale !== transform.scale) pinch.setValue(transform.scale);
    lastPainted.current = transform;
  }, [translation, pinch]);
  const stopAnimation = useCallback(() => {
    if (animation.current !== null) cancelAnimationFrame(animation.current);
    animation.current = null;
    if (wheelTimer.current !== null) clearTimeout(wheelTimer.current);
    wheelTimer.current = null;
  }, []);
  const moveCamera = useCallback((next: WorldCamera, commit = false, immediate=false) => {
    const view = viewport.current;
    const constrained = constrainCamera(next, view);
    current.current = constrained;
    const draw = () => {
      paintFrame.current = null;
      const latest = current.current, layout = viewport.current;
      paint(latest);
      if (!rebasePending.current && needsCameraRebase(rendered.current, latest, layout.size, layout.padding)) {
        rebasePending.current = true;
        setCamera(latest);
      }
    };
    if (commit) {
      if (paintFrame.current !== null) cancelAnimationFrame(paintFrame.current);
      paintFrame.current = null;
      paint(constrained);
      setCamera(previous => previous.x === constrained.x && previous.y === constrained.y && previous.zoom === constrained.zoom ? previous : constrained);
    } else if(immediate){
      if(paintFrame.current!==null)cancelAnimationFrame(paintFrame.current);
      draw();
    } else if (paintFrame.current === null) {
      // Touch and wheel events can arrive faster than the display refresh rate.
      paintFrame.current = requestAnimationFrame(draw);
    }
  }, [paint]);
  const finish = useCallback(() => {
    moveCamera(current.current, true);
    setSettledCamera(previous => previous.x === current.current.x && previous.y === current.current.y && previous.zoom === current.current.zoom ? previous : current.current);
  }, [moveCamera]);

  // Rebase after the drawing commits, preserving any movement since it was queued.
  useLayoutEffect(() => { rendered.current = camera; rebasePending.current = false; paint(current.current); }, [camera, size, padding, paint]);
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
      moveCamera(next,false,true);
      velocityX *= Math.exp(-dt / 210); velocityY *= Math.exp(-dt / 210);
      if (elapsed < 1100 && Math.hypot(velocityX, velocityY) > 0.02) animation.current = requestAnimationFrame(frame);
      else { animation.current = null; finish(); }
    };
    animation.current = requestAnimationFrame(frame);
  }, [stopAnimation, moveCamera, finish]);

  const flyTo = useCallback((target: WorldCamera) => {
    stopAnimation();
    const start = current.current, view = viewport.current;
    const end = constrainCamera(target, view);
    const travel = Math.hypot(end.x - start.x, end.y - start.y) * WORLD_TILE * start.zoom;
    if (view.reducedMotion || travel > Math.max(view.size.width, view.size.height) * 1.6) {
      moveCamera(end, true);
      setSettledCamera(end);
      return;
    }
    let began = 0;
    const frame = (time: number) => {
      if (!began) began = time;
      const progress = Math.min(1, (time - began) / 240), ease = 1 - Math.pow(1 - progress, 3);
      moveCamera({ x: start.x + (end.x - start.x) * ease, y: start.y + (end.y - start.y) * ease,
        zoom: start.zoom + (end.zoom - start.zoom) * ease },false,true);
      if (progress < 1) animation.current = requestAnimationFrame(frame);
      else { animation.current = null; finish(); }
    };
    animation.current = requestAnimationFrame(frame);
  }, [stopAnimation, moveCamera, finish]);
  const jumpTo = useCallback((point: { x: number; y: number }) => flyTo({ ...current.current, ...point }), [flyTo]);
  const zoomBy = useCallback((amount: number) => flyTo({ ...current.current, zoom: current.current.zoom + amount }), [flyTo]);
  const frameDistrict = () => {
    const points = layer === 'all' ? [...filtered, ...shownVenues] : filtered.filter(e => estateMatchesLayer(e, layer));
    flyTo(frameCamera(points.length ? points : [home], viewport.current.size, viewport.current, current.current));
  };

  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponderCapture: event => {
      stopAnimation();
      const touches = event.nativeEvent.touches;
      if (touches.length === 1) {
        if (Platform.OS === 'web') { const node=surface.current as unknown as {getBoundingClientRect?:()=>{left:number;top:number}}; const box=node?.getBoundingClientRect?.(); if(box)pageOrigin.current={x:box.left,y:box.top}; }
        touchStart.current = { camera: current.current, point: { x: touches[0].pageX-pageOrigin.current.x, y: touches[0].pageY-pageOrigin.current.y }, time: Date.now() };
      } else touchStart.current = null;
      return event.nativeEvent.touches.length > 1;
    },
    // Marker Pressables claim taps first. Bare scenery bubbles here and must
    // acquire a real responder too, rather than relying on SVG hit testing.
    onStartShouldSetPanResponder: () => true,
    // Capture movement before SVG/HTML marker buttons can keep the responder.
    onMoveShouldSetPanResponderCapture: (event, state) => event.nativeEvent.touches.length > 1 || Math.hypot(state.dx, state.dy) > 5,
    onPanResponderGrant: event => {
      stopAnimation();
      const touches = event.nativeEvent.touches;
      if (!touches.length) return;
      const multi = touches.length > 1;
      if(Platform.OS==='web'){const node=surface.current as unknown as {getBoundingClientRect?:()=>{left:number;top:number}};const box=node?.getBoundingClientRect?.();if(box)pageOrigin.current={x:box.left,y:box.top};}
      const start = !multi ? touchStart.current : null;
      const point = { x: (multi ? (touches[0].pageX + touches[1].pageX) / 2 : touches[0].pageX) - pageOrigin.current.x,
        y: (multi ? (touches[0].pageY + touches[1].pageY) / 2 : touches[0].pageY) - pageOrigin.current.y };
      gesture.current = {
        start: start?.camera ?? current.current,
        origin: { ...pageOrigin.current },
        anchor: start?.point ?? point,
        distance: multi ? Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY) : 0,
        touches: multi ? 2 : 1, pinched: multi,
      };
      dragSample.current=sampleMapDrag({...gesture.current.anchor,time:start?.time ?? Date.now(),vx:0,vy:0},point,Date.now());
      if (start) moveCamera(cameraAtGesture(start.camera, start.point, point, start.camera.zoom, viewport.current.size, viewport.current));
      touchStart.current = null;
      suppressPressUntil.current = Infinity;
    },
    onPanResponderMove: event => {
      const touches = event.nativeEvent.touches;
      if (!touches.length) return;
      const count = Math.min(2, touches.length);
      const point = {
        x: (count > 1 ? (touches[0].pageX + touches[1].pageX) / 2 : touches[0].pageX) - gesture.current.origin.x,
        y: (count > 1 ? (touches[0].pageY + touches[1].pageY) / 2 : touches[0].pageY) - gesture.current.origin.y,
      };
      const distance = count > 1 ? Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY) : 0;
      const g = gesture.current;
      if (count !== g.touches) {
        gesture.current = { start: current.current, anchor: point, origin: g.origin, distance, touches: count, pinched: g.pinched || count > 1 };
        dragSample.current={...point,time:Date.now(),vx:0,vy:0};
        return;
      }
      const view = viewport.current;
      dragSample.current=sampleMapDrag(dragSample.current,point,Date.now());
      const zoom = count > 1 ? g.start.zoom * distance / Math.max(1, g.distance) : g.start.zoom;
      moveCamera(cameraAtGesture(g.start, g.anchor, point, zoom, view.size, view));
    },
    onPanResponderRelease: () => {
      const moved = gesture.current.pinched || Math.hypot(dragSample.current.x - gesture.current.anchor.x, dragSample.current.y - gesture.current.anchor.y) > 5;
      suppressPressUntil.current = moved ? Date.now() + 160 : 0;
      if (gesture.current.pinched) finish();
      else {const sample=dragSample.current,recent=Date.now()-sample.time<90;glide(recent?sample.vx:0,recent?sample.vy:0);}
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

  useEffect(() => { if (destination) jumpTo(destination); }, [destination, jumpTo]);
  useEffect(() => {
    const next = constrainCamera(current.current, viewport.current);
    if (next.zoom !== current.current.zoom) { moveCamera(next, true); setSettledCamera(next); }
  }, [minimumZoom, maximumZoom, moveCamera]);
  useEffect(() => {
    if (size.width && size.height) onRegion(worldBounds(settledCamera.x, settledCamera.y, size.width, size.height, settledCamera.zoom));
  }, [settledCamera, size, onRegion]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        stopAnimation(); finish(); gesture.current.touches = 0; suppressPressUntil.current = 0;
      }
    });
    return () => {
      subscription.remove(); stopAnimation();
      if (paintFrame.current !== null) cancelAnimationFrame(paintFrame.current);
    };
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
      moveCamera(cameraAtWheel(current.current, point, event, view.size, view));
      wheelTimer.current = setTimeout(() => { wheelTimer.current = null; finish(); }, 120);
    };
    node.addEventListener('wheel', onWheel, { passive: false });
    return () => { node.removeEventListener('wheel', onWheel); stopAnimation(); };
  }, [moveCamera, finish, stopAnimation]);

  const width = size.width + padding * 2, height = size.height + padding * 2;
  const cell = WORLD_TILE * camera.zoom;
  const originX = width / 2 - camera.x * cell, originY = height / 2 - camera.y * cell;
  const palette = dark
    ? { ground: '#39564B', line: '#79968A', water: '#789F95', ink: '#F1F5F7', neutral: '#A3BAB9', panel: '#203C43' }
    : { ground: '#B6CA96', line: '#8C9C70', water: '#649A91', ink: '#263C34', neutral: '#567171', panel: '#FBF3DE' };
  const bounds = useMemo(() => worldBounds(camera.x, camera.y, size.width, size.height, camera.zoom, padding),
    [camera.x, camera.y, camera.zoom, size.width, size.height, padding]);
  const visible = useMemo(() => filtered.filter(estate => estate.x >= bounds.min_x - 2 && estate.x <= bounds.max_x + 2
    && estate.y >= bounds.min_y - 2 && estate.y <= bounds.max_y + 2),
  [filtered, bounds.min_x, bounds.min_y, bounds.max_x, bounds.max_y]);
  const minimapBox = minimapViewport(camera, size);
  const markers = useMemo(() => [...visible].sort((a, b) => {
    const priority = (estate: WorldEstate) => estate.player_code === selected ? 2 : estate.mine ? 1 : 0;
    return priority(a) - priority(b) || a.y - b.y;
  }), [visible, selected]);
  const estateLayout=useMemo(()=>estateMapPresentation(visible,camera.zoom,selected),[visible,camera.zoom,selected]);
  const shownMines=useMemo(()=>layer==='all'?(mines??[]).filter(mine=>siteTypes[mine.site_type??'mine']&&mine.x>=bounds.min_x&&mine.x<=bounds.max_x&&mine.y>=bounds.min_y&&mine.y<=bounds.max_y):[],[mines,layer,bounds,siteTypes]);
  const shownLocalSites=useMemo(()=>layer==='all'&&onLocalSiteSelect?(localSites??[]).filter(site=>site.x>=bounds.min_x&&site.x<=bounds.max_x&&site.y>=bounds.min_y&&site.y<=bounds.max_y):[],[localSites,onLocalSiteSelect,layer,bounds]);
  const terrainCells = useMemo(() => {
    if (!showTerrain) return [];
    const cells: { x: number; y: number; terrain: ReturnType<typeof worldTerrain> }[] = [];
    for (let y = Math.floor(bounds.min_y / 8) * 8; y <= bounds.max_y; y += 8) {
      for (let x = Math.floor(bounds.min_x / 8) * 8; x <= bounds.max_x; x += 8) cells.push({ x, y, terrain: worldTerrain(x, y) });
    }
    return cells;
  }, [showTerrain, bounds.min_x, bounds.min_y, bounds.max_x, bounds.max_y]);
  const inViewport = (point: { x: number; y: number }, margin = 0) =>
    Math.abs(point.x - camera.x) * cell <= size.width / 2 + margin && Math.abs(point.y - camera.y) * cell <= size.height / 2 + margin;
  const matchesVisible = visible.filter(estate => estateMatchesLayer(estate, layer) && inViewport(estate)).length;
  const markerAccessibility = (point: {x: number; y: number}) => {
    const available = !controlsCovered && inViewport(point, 45);
    return { focusable: available, accessibilityElementsHidden: !available, 'aria-hidden': !available,
      importantForAccessibility: available ? 'auto' as const : 'no-hide-descendants' as const };
  };
  const visibleSites = shownMines.filter(site => inViewport(site)).length;
  const detailedTerrain = camera.zoom >= 1.12 || (Platform.OS === 'web' && camera.zoom >= .82);
  const selectedOutsideLayer = layer !== 'all' && filtered.some(e => e.player_code === selected && !e.mine && !estateMatchesLayer(e, layer));
  const hasDirectory = !!(onMineSelect || onVenueSelect);
  const compactTools = size.height > 0 && size.height < 480;
  const narrowCompactTools=compactTools&&size.width<600;
  const rightPanel = compactTools && !narrowCompactTools ? 128 : 12;
  const [hudHeight,setHudHeight]=useState(86);
  const panelTop = chromeInset + (compactTools ? hudHeight + 10 : Math.min(hudHeight + 6, 82));
  const panelPosition = { top: panelTop, right: rightPanel,
    maxHeight: Math.max(100, size.height - panelTop - bottomInset - (narrowCompactTools ? 66 : 14)) };
  return <View testID="world-map" {...directionProps('ltr', styles.root)} onLayout={e => {
    const { width: w, height: h } = e.nativeEvent.layout;
    setSize(previous => previous.width === w && previous.height === h ? previous : { width: w, height: h });
  }}>
    <View testID="world-map-gesture-surface" ref={surface} collapsable={false} pointerEvents="auto" style={[StyleSheet.absoluteFill, styles.gestureSurface, { backgroundColor: palette.ground }]} {...responder.panHandlers}>
    {size.width > 0 && <Animated.View testID="world-map-camera-layer" pointerEvents="box-none" style={[styles.layer, { left: -padding, top: -padding, width, height,
      transform: [{ translateX: translation.x }, { translateY: translation.y }, { scale: pinch }] }]}>
      <Svg testID="world-map-artwork" pointerEvents="none" width={width} height={height}>
        <Defs><Pattern id={groundPattern} width={cell * 2} height={cell * 2} patternUnits="userSpaceOnUse" x={originX} y={originY}>
          <Rect width={cell * 2} height={cell * 2} fill={palette.ground} />
          <Path d={`M${cell*.31} ${cell*.63}l3 -2m16 18l3 2m${cell*.83} -8l-2 3m-10 ${cell*.72}l4 1`}
            stroke={palette.line} strokeWidth={1.2} strokeLinecap="round" opacity={.41} fill="none"/>
        </Pattern></Defs>
        <Rect width={width} height={height} fill={`url(#${groundPattern})`} />
        <WorldAtlas originX={originX} originY={originY} cell={cell} home={home} estates={visible} occupiedEstates={estates} occupiedVenues={venues} occupiedSites={mines} venues={shownVenues} bounds={bounds} dark={dark} routes={showRoutes} detailed={detailedTerrain} />
        <G pointerEvents="none">
          {terrainCells.map(tile => <G key={`${tile.x}:${tile.y}`}>
            <Rect x={originX + (tile.x - 0.5) * cell} y={originY + (tile.y - 0.5) * cell} width={8 * cell} height={8 * cell}
              fill={TERRAIN_COLORS[tile.terrain]} fillOpacity={0.18} stroke={TERRAIN_COLORS[tile.terrain]} strokeOpacity={0.5} strokeWidth={1} />
            <SvgText x={originX + (tile.x + 3.5) * cell} y={originY + (tile.y + 3.5) * cell} textAnchor="middle"
              fontSize={11} fontWeight="700" fill={palette.ink} stroke={palette.panel} strokeWidth={0.2}>{t(WORLD_TERRAIN[tile.terrain].name).toUpperCase()}</SvgText>
          </G>)}
        </G>
        <Rect x={originX - cell / 2} y={originY - cell / 2} width={WORLD_SIZE * cell} height={WORLD_SIZE * cell}
          fill="none" stroke={palette.water} strokeWidth={3} />
        {showRoutes && [...jobs.filter(j => ['raid', 'duel', 'spy', 'objective', 'mine', 'transport'].includes(j.kind)).map(job => ({ job, inbound: false })),
          ...incoming.map(job => ({ job, inbound: true }))].map(({ job, inbound }) => {
          const x1 = originX + job.from_x * cell; const y1 = originY + job.from_y * cell;
          const x2 = originX + job.to_x * cell; const y2 = originY + job.to_y * cell;
          const color = inbound && job.kind === 'raid' ? '#BE3735' : job.kind === 'raid' ? '#DC6767' : job.kind === 'spy' ? '#D5A749' : job.kind === 'mine' || job.kind === 'transport' ? '#65BC84' : '#539AD0';
          const extent = marchRouteExtent(job);
          const endX = x1 + (x2 - x1) * extent, endY = y1 + (y2 - y1) * extent;
          return <G key={job.id} testID={`world-route-${job.id}`}>
            <Line x1={x1} y1={y1} x2={endX} y2={endY} stroke={dark ? '#102E30' : '#F8EDD4'} strokeWidth={inbound ? 6 : 5} opacity={.76} />
            <Line x1={x1} y1={y1} x2={endX} y2={endY} stroke={color} strokeWidth={inbound ? 3 : 2.5} strokeDasharray={inbound ? '9 4' : '5 6'} />
            <MarchDot job={job} x1={x1} y1={y1} x2={x2} y2={y2} color={color} offset={serverOffset} /></G>;
        })}
        {shownMines.map(mine=><ExpeditionMarker key={mine.id} site={mine} x={originX+mine.x*cell} y={originY+mine.y*cell}
          lootCache={markedSources.has(mine.site_type ?? 'mine')}
          occupied={!!mine.busy_until&&Date.parse(mine.busy_until)>Date.now()+serverOffset} />)}
        {shownLocalSites.map(site=><LocalSiteMarker key={site.id} site={site} x={originX+site.x*cell} y={originY+site.y*cell} done={!!localSitesDone?.has(site.id)} />)}
        {onVenueSelect && shownVenues.map(venue => <VenueMarker key={venue.id} venue={venue} x={originX + venue.x * cell} y={originY + venue.y * cell} zoom={camera.zoom}
          level={developments[venue.id]?.level ?? 0} active={!!developments[venue.id]?.project} hosting={bookings?.some(b => b.venue === venue.id) ?? false} selected={venueSelected === venue.id} dark={dark} onSelect={selectVenue} />)}
        {landmark && landmarkPosition && <G transform={`translate(${originX + landmarkPosition.x * cell},${originY + landmarkPosition.y * cell})`}>
          <G transform={`scale(${Math.min(1.15, camera.zoom)})`}><AllianceLandmarkArt level={landmark.level} /></G>
          <Rect x={-58} y={38} width={116} height={22} rx={5} fill={palette.panel} />
          <SvgText x={0} y={52} textAnchor="middle" fontSize={9} fill={palette.ink}>{landmark.name.length > 18 ? `${landmark.name.slice(0, 16)}..` : landmark.name}</SvgText>
        </G>}
        {markers.map(estate => <EstateMarker key={estate.player_code} estate={estate}
          x={originX + estate.x * cell} y={originY + estate.y * cell}
          selected={selected === estate.player_code} presentation={estateLayout.get(estate.player_code)!}
          ink={palette.ink} neutral={palette.neutral} panel={palette.panel} />)}
      </Svg>
      {/* Native and web share these hit areas; decorative SVG never owns a touch. */}
      <View testID="world-map-marker-targets" style={StyleSheet.absoluteFill} pointerEvents="box-none">
        {!!onMineSelect&&shownMines.map(mine=><Pressable key={mine.id} {...markerAccessibility(mine)} testID={`silver-mine-${mine.id}`} accessibilityRole="button" accessibilityLabel={`${t(EXPEDITION_SITES[mine.site_type??'mine'].name)}, ${t('Level')} ${mine.level}`} onPress={()=>{if(Date.now()>=suppressPressUntil.current){stopAnimation();finish();onMineSelect(mine);}}} style={{position:'absolute',left:originX+mine.x*cell-40,top:originY+mine.y*cell-42,width:80,height:88}}/>)}
        {!!onLocalSiteSelect&&shownLocalSites.map(site=><Pressable key={site.id} {...markerAccessibility(site)} testID={`local-site-target-${site.id}`} accessibilityRole="button" accessibilityLabel={`${t(site.name)}, ${t('Home army target')}`} onPress={()=>{if(Date.now()>=suppressPressUntil.current){stopAnimation();finish();onLocalSiteSelect(site);}}} style={{position:'absolute',left:originX+site.x*cell-36,top:originY+site.y*cell-36,width:72,height:72}}/>)}
        {landmark && landmarkPosition && <Pressable {...markerAccessibility(landmarkPosition)} accessibilityRole="button" accessibilityLabel={`${landmark.name} alliance landmark`}
          onPress={() => { if (Date.now() >= suppressPressUntil.current) onLandmarkSelect?.(); }}
          style={{ position: 'absolute', left: originX + landmarkPosition.x * cell - 58, top: originY + landmarkPosition.y * cell - 55, width: 116, height: 116 }} />}
        {onVenueSelect && shownVenues.map(venue => <Pressable key={venue.id} {...markerAccessibility(venue)} accessibilityRole="button" accessibilityLabel={t(WORLD_VENUES.find(v => v.id === venue.id)!.name)}
          onPress={() => selectVenue(venue.id)} style={{ position: 'absolute', left: originX + venue.x * cell - 58, top: originY + venue.y * cell - 56, width: 116, height: 113 }} />)}
        {markers.map(estate => {
          const layout=estateLayout.get(estate.player_code)!;
          return <Pressable key={estate.player_code} {...markerAccessibility(estate)} accessibilityRole="button"
          accessibilityLabel={`${estate.username}, ${t('{{v1}} power',{v1:Math.round(estate.power)})}`} onPress={() => selectEstate(estate)}
          style={{ position: 'absolute', left: originX + estate.x * cell +layout.left, top: originY + estate.y * cell+layout.top, width:layout.width,height:layout.height }} />;
        })}
      </View>
    </Animated.View>}
    </View>
    {!controlsCovered && <View pointerEvents="box-none" testID="map-overview-strip" {...directionProps(language.rtl?'rtl':'ltr',[styles.overview,{right:rightPanel, top:chromeInset}])}
      onLayout={event=>setHudHeight(Math.round(event.nativeEvent.layout.height))}>
      <View pointerEvents="none" style={[styles.overviewHeading,{backgroundColor:'#19372FE8',borderColor:'#8CA893'}]}>
        <View style={[styles.sectorName]}><Compass size={13} color="#B8D1B8"/><Label localize size={10} color="#F5EBCE"><GameLocalizedMessage2 message={"SECTOR {{v1}}{{v2}}"} values={{v1: (String.fromCharCode(65 + Math.floor(camera.x / 16))), v2: (Math.floor(camera.y / 16) + 1)}} /></Label></View>
        <View style={[styles.sectorName]}><Eye size={12} color="#B8D1B8"/><Caption localize size={10} color="#F5EBCE">{online?<GameLocalizedMessage message="{{count}} in view" values={{count:matchesVisible}}/>:'Local empire'}</Caption></View>
        {layer==='all' && visibleSites>0 && size.width>=360 && <View style={[styles.sectorName]}><Pickaxe size={12} color="#EBCB91"/><Caption size={10} color="#F5EBCE">{visibleSites}</Caption></View>}
      </View>
      {online && <MapLayers active={layer} counts={counts} dark compact={size.width < 480} onChange={key=>{setLayer(key);setPlacesOpen(false);setSettingsOpen(false);}}/>}
    </View>}
    {!controlsCovered && !selected && !venueSelected && layer === 'all' && <View pointerEvents="box-none" style={[styles.minimap,{bottom:68+bottomInset,backgroundColor:palette.panel,borderColor:palette.line}]}>
      <Pressable onPress={e => {
        let { locationX, locationY } = e.nativeEvent;
        if (Platform.OS === 'web') {
          // RN Web onPress delivers a MouseEvent, not native touch coordinates.
          const pointer = e.nativeEvent as unknown as { clientX?: number; clientY?: number; detail?: number };
          const node = e.currentTarget as unknown as { getBoundingClientRect?: () => { left: number; top: number; width: number; height: number } };
          const box = node.getBoundingClientRect?.();
          if (pointer.detail === 0 || !box || !Number.isFinite(pointer.clientX) || !Number.isFinite(pointer.clientY)) { jumpTo(home); return; }
          locationX = (pointer.clientX! - box.left) / Math.max(1, box.width) * 84;
          locationY = (pointer.clientY! - box.top) / Math.max(1, box.height) * 84;
        }
        if (!Number.isFinite(locationX) || !Number.isFinite(locationY)) { jumpTo(home); return; }
        jumpTo(minimapPoint({ x: locationX, y: locationY }));
      }} accessibilityLabel="World minimap" accessibilityRole="button">
      <Svg width={84} height={84} pointerEvents="none">
        <Rect width={84} height={84} rx={4} fill={palette.ground} stroke={palette.line} />
        <Path d={MINIMAP_GROUND.highlands} fill={dark ? '#728379' : '#79966D'} fillOpacity={.55} />
        <Path d={MINIMAP_GROUND.urban} fill={dark ? '#777B59' : '#CEBF91'} fillOpacity={.54} />
        {ATLAS_REGIONS.map(region => <Ellipse key={region.id} cx={region.x / WORLD_SIZE * MINIMAP_SIZE} cy={region.y / WORLD_SIZE * MINIMAP_SIZE}
          rx={region.rx / WORLD_SIZE * MINIMAP_SIZE} ry={region.ry / WORLD_SIZE * MINIMAP_SIZE}
          fill={region.kind === 'desert' ? '#D4AC73' : '#65AC9E'} opacity={.52} />)}
        {ATLAS_RIVERS.map(center => <G key={center} transform={`translate(${center / WORLD_SIZE * 84},0) scale(${84 / (WORLD_SIZE * 72)})`}>
          <Path d={atlasRiverPath(center, 0, WORLD_SIZE)} fill="none" stroke={dark ? '#6DA1AA' : '#4A9FAC'} strokeWidth={100} />
        </G>)}
        {filtered.map(estate => <Circle key={estate.player_code} cx={(estate.x + 0.5) / WORLD_SIZE * 84}
          cy={(estate.y + 0.5) / WORLD_SIZE * 84} r={estate.mine ? 3 : 1.5} fill={estate.mine ? '#2EAC85' : estate.ally || estate.friend ? '#448FD0' : estate.raids ? '#D46666' : palette.neutral} />)}
        {shownVenues.map(v => <Circle key={v.id} cx={(v.x + 0.5) / WORLD_SIZE * 84} cy={(v.y + 0.5) / WORLD_SIZE * 84} r={1.5} fill="#EACA74" />)}
        {shownMines.map(site => <Rect key={site.id} x={(site.x + 0.5) / WORLD_SIZE * 84 - 1.5} y={(site.y + 0.5) / WORLD_SIZE * 84 - 1.5} width={3} height={3} rx={1} fill="#B65E45" />)}
        <Rect {...minimapBox} fill={palette.panel} fillOpacity={.21} stroke={palette.ink} strokeWidth={1.3} />
        <Circle cx={(camera.x + 0.5) / WORLD_SIZE * 84} cy={(camera.y + 0.5) / WORLD_SIZE * 84} r={1.8} fill={palette.ink} stroke={palette.panel} strokeWidth={.7} />
      </Svg>
      </Pressable>
    </View>}
    {!controlsCovered && online && layer !== 'all' && !settingsOpen && !placesOpen && <View pointerEvents="box-none" accessibilityLiveRegion="polite"
      style={[styles.layerNotice, !selected && !venueSelected ? { bottom: 64 + bottomInset } : { top: chromeInset + hudHeight + 8 },
        { width: Math.max(0, Math.min(300, size.width - 80)), backgroundColor: palette.panel, borderColor: palette.line }]}>
      <View pointerEvents="none"><Label localize size={10}>{layer === 'allies' ? 'ALLIED ESTATES' : 'RAID-ENABLED RIVALS'}</Label>
      <Caption localize size={11}>{!counts[layer] ? <GameLocalizedMessage message={"No {{v1}} estates loaded."} values={{v1: (layer === 'allies' ? 'allied' : 'contested')}} />
        : <GameLocalizedMessage message={"{{v1}} in view / {{v2}} loaded"} values={{v1: (matchesVisible), v2: (counts[layer])}} />}</Caption>
      {!online && <Caption localize size={10}>Shared world unavailable in guest mode.</Caption>}
      {selectedOutsideLayer && <Caption localize size={10}>Selected estate kept visible.</Caption>}</View>
      {!counts[layer] && <Btn3D label="Show all estates" size="sm" material="teal" onPress={() => setLayer('all')} />}
      {counts[layer] > 0 && <Btn3D label="Locate matches" size="sm" material={layer === 'allies' ? 'blue' : 'red'}
        icon={<LocateFixed size={14} color="#FFFFFF" />} onPress={frameDistrict} />}
    </View>}
    {!controlsCovered && <View pointerEvents="box-none" style={narrowCompactTools ? [styles.bottomTools, { bottom: 12 + bottomInset }] : [styles.controls, { top: chromeInset + (compactTools ? 0 : hudHeight + 10) }, compactTools && styles.compactControls]}>
      {onPlayers && <MapTool compact={narrowCompactTools} icon={<Users size={19} color="#FFFFFF" />} label="Browse player estates" material="blue" onPress={onPlayers} />}
      {onAlliance && (!narrowCompactTools || !hasDirectory) && <MapTool compact={narrowCompactTools} icon={<Flag size={17} color="#FFFFFF" />} label="Alliance" material="teal" onPress={onAlliance} />}
      {onCampaign && <MapTool compact={narrowCompactTools} icon={<Flag size={17} color="#49300A" />} label="Campaign" caption={size.width > 740 && !compactTools ? 'Campaign' : undefined} material="gold" onPress={onCampaign} />}
      {hasDirectory && <MapTool compact={narrowCompactTools} icon={onMineSelect ? <Pickaxe size={17} color="#49300A"/> : <MapPinned size={19} color="#49300A" />} label={onMineSelect ? 'Expeditions' : 'Explore venues'}
        caption={size.width >= 480 && !compactTools ? onMineSelect ? 'Expeditions' : 'Destinations' : undefined} material="gold" active={placesOpen}
        onPress={() => { setPlacesOpen(v => !v); setSettingsOpen(false); }} />}
      <MapTool compact={narrowCompactTools} icon={<SlidersHorizontal size={19} color="#FFFFFF" />} label="Map settings" material="steel" active={settingsOpen}
        onPress={() => { setSettingsOpen(v => !v); setPlacesOpen(false); }} />
      {narrowCompactTools&&<><MapTool compact icon={<LocateFixed size={19} color="#FFFFFF" />} label="Recenter on your estate"
        material="teal" onPress={() => onHome ? onHome() : jumpTo(home)} />
        <MapTool compact icon={<Plus size={19} color="#FFFFFF" />} label="Zoom in" material="steel" disabled={camera.zoom>=maximumZoom} onPress={()=>zoomBy(.2)}/>
        <MapTool compact icon={<Minus size={19} color="#FFFFFF" />} label="Zoom out" material="steel" disabled={camera.zoom<=minimumZoom} onPress={()=>zoomBy(-.2)}/></>}
    </View>}
    {!controlsCovered && !narrowCompactTools&&<View pointerEvents="box-none" style={[styles.zoomControls, { bottom: 12 + bottomInset }]}>
      <MapTool icon={<LocateFixed size={18} color="#FFFFFF" />} label="Recenter on your estate"
        material="teal" onPress={() => onHome ? onHome() : jumpTo(home)} />
      <MapTool icon={<Minus size={18} color="#FFFFFF" />} label="Zoom out"
        material="steel" disabled={camera.zoom <= minimumZoom} onPress={() => zoomBy(-0.2)} />
      <MapTool icon={<Plus size={18} color="#FFFFFF" />} label="Zoom in"
        material="steel" disabled={camera.zoom >= maximumZoom} onPress={() => zoomBy(0.2)} />
    </View>}
    {!controlsCovered && placesOpen && hasDirectory && <View style={[styles.places, onMineSelect && styles.resourcePlaces, {...panelPosition, backgroundColor: palette.panel, borderColor: palette.line }]}>
      <View style={styles.panelHeading}><Label localize size={10}>{onMineSelect ? "Expeditions" : "DESTINATIONS"}</Label><IconBtn3D size={44} material="steel" accessibilityLabel="Close destinations"
        icon={<X size={13} color="#FFFFFF" />} onPress={() => setPlacesOpen(false)} /></View>
      <ScrollView contentContainerStyle={{gap:8}} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      {landmark && landmarkPosition && <Btn3D label="Alliance landmark" size="sm" material="gold" fullWidth
        onPress={() => { jumpTo(landmarkPosition); onLandmarkSelect?.(); setPlacesOpen(false); }} />}
      {onMineSelect && <WorldResourceDirectory sites={mines ?? []} home={home} offset={serverOffset} openCampaign={openCampaign} loot={loot} initialItem={initialLootItem} freeFieldDispatch={freeFieldDispatch}
        onSelect={site => {
          setLayer('all');
          setSiteTypes(previous => ({ ...previous, [site.site_type ?? 'mine']: true }));
          setPlacesOpen(false);
          jumpTo(site);
          onMineSelect(site);
        }}
        onActivity={onMines ? () => { setPlacesOpen(false); onMines(); } : undefined} />}
      {onAlliance && narrowCompactTools && <Btn3D label="Alliance" material="paper" size="sm" fullWidth onPress={() => { setPlacesOpen(false); onAlliance(); }} />}
      {onVenueSelect && <><Label localize size={11}>Local venues</Label>
      {WORLD_VENUES.map(rule => {
        const venue = venues.find(v => v.id === rule.id), Icon = rule.id === 'stadium' ? Trophy : rule.id === 'harbor' ? Anchor : rule.id === 'laboratory' ? FlaskConical : Landmark;
        return <Btn3D key={rule.id} label={rule.name} icon={<Icon size={16} color="#40675A" />} size="sm" material="paper" fullWidth disabled={!venue}
          onPress={() => { if (venue) { setLayer('all'); setShowVenues(true); jumpTo(venue); onVenueSelect(rule.id); setPlacesOpen(false); } }} />;
      })}</>}
      </ScrollView>
    </View>}
    {!controlsCovered && settingsOpen && <View style={[styles.places, {...panelPosition, backgroundColor: palette.panel, borderColor: palette.line }]}>
      <View style={styles.panelHeading}><Label localize size={10}>MAP LAYERS</Label><IconBtn3D size={44} material="steel" accessibilityLabel="Close map settings"
        icon={<X size={13} color="#FFFFFF" />} onPress={() => setSettingsOpen(false)} /></View>
      <ScrollView contentContainerStyle={{ gap: 5 }} showsVerticalScrollIndicator={false}>
        <MapToggle label="Tactical terrain" checked={showTerrain} ink={palette.ink} onChange={() => setShowTerrain(v => !v)} />
        <MapToggle label={onVenueSelect ? 'Mission & venue routes' : 'Mission routes'} checked={showRoutes} ink={palette.ink} onChange={() => setShowRoutes(v => !v)} />
        {!!onVenueSelect && <MapToggle label="Venue markers" checked={showVenues} ink={palette.ink} onChange={() => setShowVenues(v => !v)} />}
        {!!mines?.length&&(Object.keys(EXPEDITION_SITES) as ExpeditionKind[]).map(kind=><MapToggle key={kind} label={EXPEDITION_SITES[kind].name} checked={siteTypes[kind]} ink={palette.ink} onChange={()=>setSiteTypes(previous=>({...previous,[kind]:!previous[kind]}))}/>)}
        {showTerrain && <View style={styles.legend}>{Object.entries(TERRAIN_COLORS).map(([terrain, color]) => <View key={terrain} style={styles.legendRow}>
          <View style={[styles.swatch, { backgroundColor: color }]} /><Caption localize size={10}>{WORLD_TERRAIN[terrain as keyof typeof TERRAIN_COLORS].name}</Caption>
        </View>)}</View>}
        <View style={styles.legend}>{[['Your empire', '#2EAC85'], ['Allies & friends', '#448FD0'], ['Raid-enabled rivals', '#D46666'], ...(mines?.length ? [['Expeditions', '#B65E45']] : []), ...(localSites?.length && onLocalSiteSelect ? [['Home army targets', '#C99A2E']] : [])].map(([label, color]) =>
          <View key={label} style={styles.legendRow}><View style={[styles.swatch, { backgroundColor: color }]} /><Caption localize size={10}>{label}</Caption></View>)}</View>
        <Btn3D label="Frame district" icon={<Maximize size={15} color="#FFFFFF" />} size="sm" material="blue" fullWidth
          onPress={() => { frameDistrict(); setSettingsOpen(false); }} />
        <Btn3D label="Reset map view" size="sm" material="steel" fullWidth onPress={() => {
          setLayer('all'); setShowTerrain(false); setShowRoutes(true); setShowVenues(true); setSiteTypes({mine:true,camp:true,ruins:true,convoy:true});setSettingsOpen(false); flyTo({...home,zoom:DEFAULT_MAP_ZOOM});
        }} />
      </ScrollView>
    </View>}
    {!controlsCovered && !selected && !venueSelected && !narrowCompactTools && <View pointerEvents="none" style={[styles.coordinates, { bottom: 10 + bottomInset }]} testID="world-map-coordinates">
      <View style={[styles.coordinateFace, { backgroundColor: palette.panel }]}>
        <Caption size={10} color={palette.ink} style={{ writingDirection: 'ltr' }}>{`X ${Math.round(camera.x)}  Y ${Math.round(camera.y)}  /  ${Math.round(camera.zoom * 100)}%`}</Caption>
        <Caption size={10} color={palette.ink} style={{ writingDirection: language.rtl ? 'rtl' : 'ltr' }}>{t(WORLD_TERRAIN[worldTerrain(Math.floor(camera.x), Math.floor(camera.y))].name)}</Caption>
      </View>
    </View>}
  </View>;
});

const MarchDot = memo(function MarchDot({ job, x1, y1, x2, y2, color, offset }: {
  job: WorldJob; x1: number; y1: number; x2: number; y2: number; color: string; offset: number;
}) {
  const now = useScreenNow(5_000) + offset;
  const progress = marchMapProgress(job, now);
  return <Circle cx={x1 + (x2 - x1) * progress} cy={y1 + (y2 - y1) * progress} r={5} fill={color} stroke="#FFFFFF" strokeWidth={1} />;
});

const EstateMarker = memo(function EstateMarker({ estate, x, y, selected, presentation, ink, neutral, panel }: {
  estate: WorldEstate; x: number; y: number; selected: boolean; presentation:EstateMapPresentation;
  ink: string; neutral: string; panel: string;
}) {
  useLanguage();
  const color = estate.mine ? '#2EAC85' : estate.friend || estate.ally ? '#448FD0' : estate.raids ? '#D46666' : neutral;
  const architecture = useMemo(() => estateArchitecture(estate.properties), [estate.properties]);
  const hero = estate.mine || selected;
  const name = estateMapName(estate, hero ? 20 : 17);
  const labelWidth = Math.min(147, Math.max(77, Array.from(name).length * 6.6 + 22));
  const labelY = 39 * presentation.scale;
  const labelHeight = hero ? 34 : 21;
  return <G transform={`translate(${x},${y})`}>
    <Rect x={presentation.left} y={presentation.top} width={presentation.width} height={presentation.height} fill="transparent" />
    <G transform={`scale(${presentation.scale})`} testID={`estate-landmark-${estate.player_code}`}>
      <Ellipse cy={15} rx={43} ry={23} fill="#233E30" opacity={.19}/>
      <Path d="M-41 14L0-6L41 14L0 35Z" fill={hero ? '#D5C59A' : '#B5BC91'} stroke={hero ? '#EED494' : '#DEE3B8'} strokeWidth={hero ? 2.4 : 1.35}/>
      {selected && <Ellipse cy={13} rx={47} ry={28} fill="none" stroke={color} strokeWidth={2.8} />}
      <EstateArt architecture={architecture} accent={color} mapLandmark />
      <Line x1={27} y1={-13} x2={27} y2={-58} stroke="#685C4D" strokeWidth={2} />
      <Path d="M27-58L45-55L41-50L44-45L27-48Z" fill={color} stroke="#EDF2DA" strokeWidth={.8}/>
      {estate.mine && <Circle cx={27} cy={-63} r={4} fill="#EDD58A" stroke="#49675B" strokeWidth={1}/>}
      {!estate.raids && <Path d="M-32-24L-26-27L-20-24V-18Q-21-13-26-10Q-31-13-32-18Z" fill="#F4FAF5" stroke={color} strokeWidth={1.5} />}
    </G>
    {presentation.label && <G pointerEvents="none">
      <Rect x={-labelWidth/2} y={labelY+2} width={labelWidth} height={labelHeight} rx={7} fill="#163328" opacity={.34} />
      <Rect x={-labelWidth/2} y={labelY} width={labelWidth} height={labelHeight} rx={7} fill={hero ? panel : '#19382F'}
        stroke={estate.mine ? '#B58D47' : color} strokeWidth={hero ? 1.25 : .85} />
      <Circle cx={-labelWidth/2+9} cy={labelY+10.5} r={3.1} fill={color} />
      <SvgText x={4} y={labelY+14} fill={hero ? ink : "#F6EBD0"} fontFamily="Nunito_800ExtraBold" fontWeight="800" fontSize={hero ? 12 : 11} textAnchor="middle">{name}</SvgText>
      {hero && <SvgText x={0} y={labelY+27} fill={ink} opacity={.85} fontFamily="Nunito_700Bold" fontSize={9} textAnchor="middle">{t('{{v1}} power', { v1: estate.power >= 1000 ? `${(estate.power / 1000).toFixed(1)}K` : Math.round(estate.power) })}</SvgText>}
    </G>}
  </G>;
});

const styles = StyleSheet.create({
  // Hidden overflow can still be scrolled by browser focus, dragging the HUD offscreen.
  root: { flex: 1, minHeight: 0, overflow: 'hidden', ...(Platform.OS === 'web' ? { overflow: 'clip' } as object : {}) },
  layer: { position: 'absolute',...(Platform.OS==='web'?{willChange:'transform',backfaceVisibility:'hidden',userSelect:'none'} as object:{}) }, controls: { position: 'absolute', right: 12, top: 12, gap: 6, alignItems: 'flex-end' },
  zoomControls: { position: 'absolute', right: 12, bottom: 12, gap: 6, flexDirection: 'row' },
  compactControls: { width: 105, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  bottomTools:{position:'absolute',bottom:12,left:12,right:12,flexDirection:'row',flexWrap:'nowrap',justifyContent:'flex-end',gap:6},
  overview: { position: 'absolute', left: 12, top: 12,maxWidth:346,gap:4 },
  overviewHeading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:4,paddingHorizontal:6,borderWidth:StyleSheet.hairlineWidth,borderRadius:13,alignSelf:'flex-start'},
  sectorName:{flexDirection:'row',alignItems:'center',gap:5,flexShrink:1,minWidth:0,paddingHorizontal:4,paddingVertical:4},
  minimap: { position: 'absolute', left: 12, bottom: 68,padding:5,borderWidth:1,borderRadius:12,shadowColor:'#173D2D',shadowOpacity:.18,shadowRadius:4,shadowOffset:{width:0,height:2},elevation:3 },
  coordinates: { position: 'absolute', left: 12, bottom: 10, maxWidth: '70%' },
  coordinateFace: { paddingVertical: 5, paddingHorizontal: 10, borderRadius: 12, gap: 1 },
  places: { position: 'absolute', top: 12, right: 66, width: 252, maxWidth: '76%', padding: 12, gap: 7, borderWidth: 1, borderRadius: 16, shadowColor: '#132F29', shadowOpacity: .21, shadowRadius: 7, shadowOffset: { width: 0, height: 3 }, elevation: 4 },
  gestureSurface: Platform.OS === 'web' ? { touchAction: 'none' } as object : {},
  resourcePlaces: { width: 340, maxWidth: '92%' },
  panelHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  layerNotice: { position: 'absolute', left: 12, padding: 8, gap: 4, borderWidth: 1, borderRadius: 6 },
  legend: { gap: 6, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#78929B' },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  swatch: { width: 9, height: 9, borderRadius: 2 },
});
