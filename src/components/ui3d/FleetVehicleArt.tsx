import React from 'react';
import { View, Image, StyleSheet, type ViewStyle } from 'react-native';
import Svg, {
  G, Path, Rect, Circle, Ellipse, Polygon, Defs, LinearGradient, Stop, ClipPath,
} from 'react-native-svg';
import { resolveMaterial, type MaterialName, type Material } from '../../theme/skin';
import { FLEET_IMAGES, type FleetCategory } from '../../data/transportation';

const VB = 64;

let _fleetArtCounter = 0;

type VehicleSvgFn = (c: string, d: string, hi: string, accent: string) => React.ReactNode;

/**
 * Hand-authored bespoke 3D vector vehicle illustrations for fleets.
 * Designed on a 64x64 isometric grid with 3-tone lighting and category color accents.
 */
export const FLEET_SVGS: Record<string, VehicleSvgFn> = {
  // ── SEA FLEETS ─────────────────────────────────────────────────────────────
  ferry: (c, d, hi, acc) => (
    <G transform="translate(4, 8) scale(0.88)">
      {/* Ocean Wake / Water Ripple */}
      <Ellipse cx={32} cy={48} rx={28} ry={7} fill={d} opacity={0.35} />
      <Ellipse cx={32} cy={48} rx={22} ry={4.5} fill={hi} opacity={0.2} />
      {/* Lower Hull */}
      <Path d="M4 36 L12 45 L52 45 L60 36 Z" fill={c} />
      <Path d="M4 36 L12 45 L20 45 L14 36 Z" fill={d} opacity={0.6} />
      {/* Upper Hull Deck */}
      <Path d="M6 34 L12 36 L52 36 L58 34 Q62 28 56 28 L8 28 Q2 28 6 34 Z" fill={hi} />
      {/* Mid Passenger Cabins */}
      <Rect x={14} y={19} width={36} height={10} rx={2.5} fill="#F8FAFC" />
      <Rect x={18} y={22} width={5} height={4} rx={1} fill={d} />
      <Rect x={26} y={22} width={5} height={4} rx={1} fill={d} />
      <Rect x={34} y={22} width={5} height={4} rx={1} fill={d} />
      <Rect x={42} y={22} width={5} height={4} rx={1} fill={d} />
      {/* Bridge / Top Observation Deck */}
      <Rect x={22} y={11} width={20} height={9} rx={2} fill={acc} />
      <Rect x={25} y={13} width={14} height={4} rx={1} fill="#E2E8F0" />
      {/* Twin Exhaust Funnels */}
      <Rect x={17} y={13} width={3.5} height={6} rx={1} fill={c} />
      <Rect x={17} y={11} width={3.5} height={2} rx={0.5} fill={acc} />
    </G>
  ),

  cargo_ship: (c, d, hi, acc) => (
    <G transform="translate(3, 8) scale(0.9)">
      {/* Ocean Wake */}
      <Ellipse cx={32} cy={48} rx={29} ry={6.5} fill={d} opacity={0.3} />
      {/* Massive Cargo Hull */}
      <Path d="M4 34 L10 46 L54 46 L60 34 Z" fill="#0F172A" />
      <Path d="M4 34 L60 34 L58 30 L6 30 Z" fill="#DC2626" />
      {/* Stacked Cargo Containers (Color Blocks) */}
      {/* Bottom row */}
      <Rect x={10} y={24} width={10} height={6} rx={0.8} fill="#3B82F6" />
      <Rect x={21} y={24} width={10} height={6} rx={0.8} fill="#F59E0B" />
      <Rect x={32} y={24} width={10} height={6} rx={0.8} fill="#10B981" />
      {/* Mid row */}
      <Rect x={12} y={18} width={10} height={6} rx={0.8} fill="#EF4444" />
      <Rect x={23} y={18} width={10} height={6} rx={0.8} fill="#8B5CF6" />
      <Rect x={34} y={18} width={8} height={6} rx={0.8} fill="#3B82F6" />
      {/* Top row */}
      <Rect x={15} y={12} width={10} height={6} rx={0.8} fill="#F59E0B" />
      <Rect x={26} y={12} width={10} height={6} rx={0.8} fill="#10B981" />
      {/* Rear Bridge Tower */}
      <Rect x={44} y={10} width={12} height={20} rx={2} fill="#F8FAFC" />
      <Rect x={46} y={13} width={8} height={3} rx={0.5} fill="#0284C7" />
      <Rect x={50} y={4} width={3} height={6} rx={1} fill="#DC2626" />
      {/* Front Mast & Bulb */}
      <Path d="M8 29 L8 18" stroke="#94A3B8" strokeWidth={1.5} />
    </G>
  ),

  supertanker: (c, d, hi, acc) => (
    <G transform="translate(2, 10) scale(0.92)">
      {/* Deep Ocean Wake */}
      <Ellipse cx={32} cy={46} rx={30} ry={6} fill={d} opacity={0.35} />
      {/* Colossal Tanker Hull */}
      <Path d="M3 33 L8 45 L56 45 L61 33 Z" fill="#1E293B" />
      <Path d="M3 33 L61 33 L59 29 L5 29 Z" fill="#B91C1C" />
      {/* Tanker Deck Plates & Pipe Manifolds */}
      <Rect x={8} y={25} width={40} height={5} rx={1} fill="#475569" />
      <Rect x={12} y={23} width={32} height={2.5} rx={0.5} fill="#94A3B8" />
      {/* Dome Hatches */}
      <Circle cx={16} cy={24} r={2} fill="#F59E0B" />
      <Circle cx={24} cy={24} r={2} fill="#F59E0B" />
      <Circle cx={32} cy={24} r={2} fill="#F59E0B" />
      <Circle cx={40} cy={24} r={2} fill="#F59E0B" />
      {/* Aft Superstructure Castle */}
      <Rect x={47} y={12} width={11} height={17} rx={1.5} fill="#F1F5F9" />
      <Rect x={49} y={14} width={7} height={3} rx={0.5} fill="#0369A1" />
      <Rect x={53} y={6} width={3.5} height={6} rx={1} fill="#B91C1C" />
      {/* Helipad Symbol */}
      <Circle cx={11} cy={26} r={2.5} fill="#CBD5E1" />
      <Path d="M10 25 L10 27 M12 25 L12 27 M10 26 L12 26" stroke="#0F172A" strokeWidth={0.6} />
    </G>
  ),

  // ── AIR FLEETS ─────────────────────────────────────────────────────────────
  charter: (c, d, hi, acc) => (
    <G transform="translate(4, 4) scale(0.88)">
      {/* Shadow */}
      <Ellipse cx={32} cy={52} rx={22} ry={5} fill="rgba(0,0,0,0.25)" />
      {/* Swept Wings */}
      <Polygon points="32,24 60,34 56,38 32,30 8,38 4,34" fill={c} />
      <Polygon points="32,26 56,34 54,36 32,30 10,36 8,34" fill={hi} opacity={0.6} />
      {/* Winglets */}
      <Polygon points="59,33 61,28 57,35" fill="#F59E0B" />
      <Polygon points="5,33 3,28 7,35" fill="#F59E0B" />
      {/* Sleek Aerodynamic Fuselage */}
      <Path d="M32 6 Q36 14 36 36 Q36 46 32 50 Q28 46 28 36 Q28 14 32 6 Z" fill="#F8FAFC" />
      {/* Tinted Cockpit Glass */}
      <Path d="M32 10 Q34.5 14 34.5 17 L29.5 17 Q29.5 14 32 10 Z" fill="#0284C7" />
      {/* Executive Gold Cheatline */}
      <Path d="M32 18 L32 46" stroke="#F59E0B" strokeWidth={1.8} />
      {/* Twin Rear Turbofans */}
      <Rect x={22} y={32} width={5} height={10} rx={2.5} fill="#64748B" />
      <Rect x={37} y={32} width={5} height={10} rx={2.5} fill="#64748B" />
      {/* T-Tail */}
      <Polygon points="32,46 42,50 22,50" fill={c} />
    </G>
  ),

  airline: (c, d, hi, acc) => (
    <G transform="translate(3, 4) scale(0.9)">
      {/* Shadow */}
      <Ellipse cx={32} cy={54} rx={24} ry={5.5} fill="rgba(0,0,0,0.25)" />
      {/* Swept Main Wings */}
      <Polygon points="32,26 62,38 58,42 32,32 6,42 2,38" fill="#E2E8F0" />
      {/* Massive Jet Engines */}
      <Rect x={18} y={32} width={6} height={12} rx={3} fill="#0284C7" />
      <Rect x={40} y={32} width={6} height={12} rx={3} fill="#0284C7" />
      <Circle cx={21} cy={34} r={2} fill="#0F172A" />
      <Circle cx={43} cy={34} r={2} fill="#0F172A" />
      {/* Fuselage */}
      <Path d="M32 4 Q37 14 37 40 Q37 50 32 54 Q27 50 27 40 Q27 14 32 4 Z" fill="#F8FAFC" />
      {/* Flight Deck Window Strip */}
      <Path d="M32 8 Q35 12 35 15 L29 15 Q29 12 32 8 Z" fill="#0369A1" />
      {/* Passenger Window Lines */}
      {Array.from({ length: 7 }, (_, i) => (
        <React.Fragment key={i}>
          <Circle cx={30} cy={20 + i * 3.6} r={0.9} fill="#0284C7" />
          <Circle cx={34} cy={20 + i * 3.6} r={0.9} fill="#0284C7" />
        </React.Fragment>
      ))}
      {/* Vertical Tail Fin & Stabilizers */}
      <Polygon points="32,48 44,54 20,54" fill="#0284C7" />
      <Path d="M32 44 L32 54" stroke="#F59E0B" strokeWidth={2} />
    </G>
  ),

  cargo_airline: (c, d, hi, acc) => (
    <G transform="translate(3, 4) scale(0.9)">
      {/* Shadow */}
      <Ellipse cx={32} cy={54} rx={26} ry={6} fill="rgba(0,0,0,0.25)" />
      {/* Heavy High-Wings with 4 Engines */}
      <Polygon points="32,24 63,35 59,40 32,30 5,40 1,35" fill="#334155" />
      {/* 4 Jet Turbines */}
      <Rect x={14} y={32} width={4.5} height={10} rx={2} fill="#F59E0B" />
      <Rect x={21} y={30} width={4.5} height={10} rx={2} fill="#F59E0B" />
      <Rect x={38} y={30} width={4.5} height={10} rx={2} fill="#F59E0B" />
      <Rect x={45} y={32} width={4.5} height={10} rx={2} fill="#F59E0B" />
      {/* Heavy Cargo Fuselage */}
      <Path d="M32 4 Q39 12 39 38 Q39 50 32 55 Q25 50 25 38 Q25 12 32 4 Z" fill="#F8FAFC" />
      {/* Cockpit on Top Hump */}
      <Path d="M32 7 Q35.5 10 35.5 13 L28.5 13 Q28.5 10 32 7 Z" fill="#0F172A" />
      {/* Cargo Livery Stripes & Door */}
      <Rect x={27} y={20} width={10} height={18} rx={1} fill="#E2E8F0" />
      <Path d="M25 24 L39 24" stroke="#F59E0B" strokeWidth={2} />
      <Path d="M25 28 L39 28" stroke="#0F172A" strokeWidth={2} />
      {/* Heavy T-Tail */}
      <Polygon points="32,49 46,55 18,55" fill="#334155" />
    </G>
  ),
};

export interface FleetVehicleArtProps {
  fleetId: string;
  size?: number;
  category?: FleetCategory;
  material?: MaterialName | Material;
  style?: ViewStyle;
}

export function FleetVehicleArt({
  fleetId,
  size = 48,
  category = 'road',
  material = 'teal',
  style,
}: FleetVehicleArtProps) {
  const m = resolveMaterial(material);
  const imageSource = FLEET_IMAGES[fleetId];
  const svgFn = FLEET_SVGS[fleetId];

  const [id] = React.useState(() => ++_fleetArtCounter);
  const glowId = `fva_g_${fleetId}_${id}`;
  const clipId = `fva_c_${fleetId}_${id}`;

  const c = m.stroke;
  const d = m.edge;
  const hi = m.face[0];
  const acc = m.rim;

  // If a high-res 3D generated image is registered for this fleet, render it with crisp fit
  if (imageSource) {
    return (
      <View
        style={[
          {
            width: size,
            height: size,
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          },
          style,
        ]}
      >
        <Image
          source={imageSource}
          style={{
            width: size,
            height: size,
          }}
          resizeMode="cover"
        />
      </View>
    );
  }

  // Otherwise render our hand-crafted 3D vector SVG vehicle
  if (svgFn) {
    return (
      <View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]} pointerEvents="none">
        <Svg width={size} height={size} viewBox={`0 0 ${VB} ${VB}`}>
          <Defs>
            <LinearGradient id={glowId} x1="0" y1="0" x2="0" y2={VB} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={m.face[0]} stopOpacity={0.2} />
              <Stop offset="1" stopColor={m.face[1]} stopOpacity={0.05} />
            </LinearGradient>
            <ClipPath id={clipId}>
              <Rect x={0} y={0} width={VB} height={VB} rx={12} />
            </ClipPath>
          </Defs>

          {/* Soft background ambient glow */}
          <Rect x={0} y={0} width={VB} height={VB} fill={`url(#${glowId})`} />

          {/* Vehicle Art */}
          <G clipPath={`url(#${clipId})`}>
            {svgFn(c, d, hi, acc)}
          </G>
        </Svg>
      </View>
    );
  }

  // Fallback
  return null;
}

export default FleetVehicleArt;
