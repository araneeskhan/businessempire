/**
 * buildings — one SVG silhouette per property tier.
 *
 * ── Rules inherited from Icon3D ────────────────────────────────────────────
 * Same 5-layer thinking as every other raised surface in this app: a solid is
 * a FRONT face, a RIGHT face one shade darker, and a TOP face one shade
 * lighter, with the extrusion always in the face's OWN hue — never neutral
 * navy. `Block` is the only thing in this file that knows how to draw a solid,
 * so no tier can invent its own lighting direction.
 *
 * The light comes from the upper-left, matching `CanvasBackdrop`'s radial key
 * light. That is why the top face is the bright one and the right face is the
 * dark one, in every glyph, without exception.
 *
 * ── Authoring a tier ───────────────────────────────────────────────────────
 * A renderer receives a placed `CityLot` (centre x, ground-line baseY, w, h)
 * and must draw entirely inside that footprint — the layout has already
 * guaranteed the footprint does not collide with its neighbours, and anything
 * drawn outside it will. Use `lot.seed` via `rand01`/`randInt` for variation;
 * never `Math.random()`, or the building twitches on every income tick.
 */
import React from 'react';
import { G, Rect, Polygon, Circle, Ellipse, Path, Line } from 'react-native-svg';
import { rand01, type CityLot } from './cityLayout';

/** Extrusion depth in grid units, up and to the right. */
const D = 3.4;

// ─────────────────────────────────────────────────────────────────────────────
// Colour
//
// No colour helper existed in theme/, and buildings need shade ramps off each
// property's own `color`. Kept local and tiny rather than adding a general
// colour utility nobody else asked for.
// ─────────────────────────────────────────────────────────────────────────────

function clamp255(n: number) { return Math.max(0, Math.min(255, Math.round(n))); }

function parseHex(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function toHex(r: number, g: number, b: number) {
  return `#${[r, g, b].map(v => clamp255(v).toString(16).padStart(2, '0')).join('')}`;
}

/** `amt` > 0 lightens toward white, < 0 darkens toward black. */
export function shade(hex: string, amt: number): string {
  const [r, g, b] = parseHex(hex);
  if (amt >= 0) return toHex(r + (255 - r) * amt, g + (255 - g) * amt, b + (255 - b) * amt);
  return toHex(r * (1 + amt), g * (1 + amt), b * (1 + amt));
}

/** Blend two hexes, `t` = 0 → a, 1 → b. */
export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  return toHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

export interface Palette {
  face: string;
  right: string;
  top: string;
  /** Window glass when dark, and generic inset detail. */
  glass: string;
  /** Window glass when lit. */
  lit: string;
  /** Neon / sign accent. */
  neon: string;
}

/**
 * Night does not merely dim the palette — it desaturates it toward the canvas
 * blue AND raises the lit-window contrast, which is what actually sells "it is
 * night" rather than "someone turned the brightness down".
 */
export function paletteFor(color: string, night: number): Palette {
  const dusk = mix(color, '#0B1026', night * 0.62);
  return {
    face:  dusk,
    right: shade(dusk, -0.34),
    top:   shade(dusk, 0.20),
    glass: mix(shade(dusk, -0.5), '#050814', night * 0.5),
    lit:   mix('#FDE68A', '#FBBF24', 0.35),
    neon:  mix(shade(color, 0.28), '#FFFFFF', night * 0.25),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Solids
// ─────────────────────────────────────────────────────────────────────────────

/** One extruded box. `y` is its TOP edge, `y + h` its ground line. */
function Block({
  x, y, w, h, pal, depth = D,
}: { x: number; y: number; w: number; h: number; pal: Palette; depth?: number }) {
  return (
    <G>
      <Polygon
        points={`${x},${y} ${x + w},${y} ${x + w + depth},${y - depth} ${x + depth},${y - depth}`}
        fill={pal.top}
      />
      <Polygon
        points={`${x + w},${y} ${x + w + depth},${y - depth} ${x + w + depth},${y + h - depth} ${x + w},${y + h}`}
        fill={pal.right}
      />
      <Rect x={x} y={y} width={w} height={h} fill={pal.face} />
    </G>
  );
}

/**
 * A grid of windows on a front face.
 *
 * `litBias` shifts how many are on at full night — a hotel is livelier than an
 * office block at 3am, and that difference is most of what gives each tier a
 * personality after dark.
 */
function Windows({
  x, y, w, h, pal, seed, night, cols, rows, litBias = 0,
}: {
  x: number; y: number; w: number; h: number; pal: Palette;
  seed: number; night: number; cols: number; rows: number; litBias?: number;
}) {
  if (cols < 1 || rows < 1) return null;
  const padX = w * 0.14;
  const padY = h * 0.10;
  const gw = (w - padX * 2) / cols;
  const gh = (h - padY * 2) / rows;
  const ww = gw * 0.58;
  const wh = Math.min(gh * 0.52, 3.2);
  if (ww < 0.6 || wh < 0.6) return null;

  const litChance = Math.min(0.92, night * (0.62 + litBias));
  const out: React.ReactNode[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const on = rand01(seed, 100 + i) < litChance;
      out.push(
        <Rect
          key={i}
          x={x + padX + gw * c + (gw - ww) / 2}
          y={y + padY + gh * r + (gh - wh) / 2}
          width={ww}
          height={wh}
          rx={Math.min(0.5, ww / 4)}
          fill={on ? pal.lit : pal.glass}
          opacity={on ? 0.92 : 0.75}
        />,
      );
    }
  }
  return <G>{out}</G>;
}

// ─────────────────────────────────────────────────────────────────────────────
// Tier renderers
// ─────────────────────────────────────────────────────────────────────────────

export interface GlyphProps {
  lot: CityLot;
  pal: Palette;
  night: number;
}

type Geom = { L: number; R: number; B: number; T: number; w: number; h: number };

function geom(lot: CityLot): Geom {
  return {
    L: lot.x - lot.w / 2,
    R: lot.x + lot.w / 2,
    B: lot.baseY,
    T: lot.baseY - lot.h,
    w: lot.w,
    h: lot.h,
  };
}

/** 🏠 Apartment — low, domestic, pitched roof. The first thing you ever own. */
function Apartment({ lot, pal, night }: GlyphProps) {
  const { L, B, T, w, h } = geom(lot);
  const bodyT = T + h * 0.26;
  return (
    <G>
      {/* pitched roof, drawn as its own solid so it catches the top light */}
      <Polygon points={`${L - 1},${bodyT} ${L + w / 2},${T} ${L + w + 1},${bodyT}`} fill={pal.top} />
      <Polygon points={`${L + w / 2},${T} ${L + w + 1},${bodyT} ${L + w + 1 + D},${bodyT - D} ${L + w / 2 + D},${T - D}`} fill={pal.right} />
      <Block x={L} y={bodyT} w={w} h={B - bodyT} pal={pal} />
      <Windows x={L} y={bodyT} w={w} h={B - bodyT} pal={pal} seed={lot.seed} night={night} cols={3} rows={2} litBias={0.22} />
      {/* door */}
      <Rect x={L + w / 2 - 2} y={B - 6} width={4} height={6} rx={1.4} fill={pal.glass} />
    </G>
  );
}

/** 🏢 Office — plain slab, dense grid. Deliberately the least characterful. */
function Office({ lot, pal, night }: GlyphProps) {
  const { L, B, T, w, h } = geom(lot);
  return (
    <G>
      <Block x={L} y={T} w={w} h={h} pal={pal} />
      <Windows x={L} y={T} w={w} h={h} pal={pal} seed={lot.seed} night={night} cols={3} rows={Math.max(3, Math.round(h / 8))} litBias={-0.14} />
      <Rect x={L + w * 0.2} y={T - 1.4} width={w * 0.6} height={1.6} fill={pal.top} />
    </G>
  );
}

/** 🏬 Shopping Mall — wide, low, arched entrance and a rooftop unit. */
function Mall({ lot, pal, night }: GlyphProps) {
  const { L, B, T, w, h } = geom(lot);
  const archW = w * 0.26;
  return (
    <G>
      <Block x={L} y={T} w={w} h={h} pal={pal} />
      {/* rooftop plant unit — reads as "big box" from a distance */}
      <Block x={L + w * 0.62} y={T - h * 0.26} w={w * 0.24} h={h * 0.26} pal={pal} depth={2} />
      <Windows x={L} y={T} w={w * 0.55} h={h * 0.6} pal={pal} seed={lot.seed} night={night} cols={4} rows={2} litBias={0.3} />
      {/* glazed arch entrance */}
      <Path
        d={`M ${L + w * 0.62} ${B} L ${L + w * 0.62} ${B - h * 0.34} A ${archW / 2} ${archW / 2} 0 0 1 ${L + w * 0.62 + archW} ${B - h * 0.34} L ${L + w * 0.62 + archW} ${B} Z`}
        fill={night > 0.35 ? pal.lit : pal.glass}
        opacity={night > 0.35 ? 0.85 : 0.8}
      />
    </G>
  );
}

/** 🏙️ Skyscraper — setbacks + a mast. The tier that first makes the city read as a city. */
function Skyscraper({ lot, pal, night }: GlyphProps) {
  const { L, B, T, w, h } = geom(lot);
  const midT = T + h * 0.16;
  const baseT = T + h * 0.42;
  const inset = w * 0.16;
  return (
    <G>
      {/* three stacked setbacks, widest at the bottom */}
      <Block x={L} y={baseT} w={w} h={B - baseT} pal={pal} />
      <Block x={L + inset * 0.5} y={midT} w={w - inset} h={baseT - midT} pal={pal} depth={D * 0.8} />
      <Block x={L + inset} y={T + h * 0.06} w={w - inset * 2} h={midT - T - h * 0.06} pal={pal} depth={D * 0.6} />
      <Windows x={L} y={baseT} w={w} h={B - baseT} pal={pal} seed={lot.seed} night={night} cols={3} rows={Math.max(3, Math.round((B - baseT) / 7))} />
      <Windows x={L + inset * 0.5} y={midT} w={w - inset} h={baseT - midT} pal={pal} seed={lot.seed + 1} night={night} cols={2} rows={4} />
      {/* mast + aircraft-warning light */}
      <Rect x={lot.x - 0.5} y={T - h * 0.10} width={1} height={h * 0.10} fill={pal.top} />
      <Circle cx={lot.x} cy={T - h * 0.10} r={1.2} fill="#EF4444" opacity={0.35 + night * 0.6} />
    </G>
  );
}

/** 🏨 Luxury Hotel — canopy, balconies, warmest windows in the city. */
function Hotel({ lot, pal, night }: GlyphProps) {
  const { L, B, T, w, h } = geom(lot);
  const rows = Math.max(3, Math.round(h / 9));
  return (
    <G>
      <Block x={L} y={T} w={w} h={h} pal={pal} />
      <Windows x={L} y={T} w={w} h={h * 0.82} pal={pal} seed={lot.seed} night={night} cols={3} rows={rows} litBias={0.30} />
      {/* balcony bands */}
      {Array.from({ length: rows }).map((_, i) => (
        <Rect key={i} x={L} y={T + (h * 0.82 / rows) * (i + 1) - 0.7} width={w} height={0.7} fill={pal.top} opacity={0.5} />
      ))}
      {/* entrance canopy */}
      <Rect x={L - 1.5} y={B - h * 0.14} width={w + 3} height={1.8} rx={0.9} fill={pal.neon} opacity={0.9} />
      <Rect x={L + w / 2 - 3} y={B - h * 0.14 + 1.8} width={6} height={h * 0.14 - 1.8} fill={night > 0.3 ? pal.lit : pal.glass} opacity={0.85} />
    </G>
  );
}

/** 🎰 Casino — the loudest thing on the street. Neon arch + marquee bulbs. */
function Casino({ lot, pal, night }: GlyphProps) {
  const { L, B, T, w, h } = geom(lot);
  const bodyT = T + h * 0.32;
  const glow = 0.4 + night * 0.6;
  return (
    <G>
      <Block x={L} y={bodyT} w={w} h={B - bodyT} pal={pal} />
      {/* neon arch sign */}
      <Path
        d={`M ${L + w * 0.16} ${bodyT} A ${w * 0.34} ${h * 0.3} 0 0 1 ${L + w * 0.84} ${bodyT}`}
        stroke={pal.neon}
        strokeWidth={2.2}
        fill="none"
        opacity={glow}
      />
      {/* marquee bulbs — the flicker is seeded, so it is stable per building */}
      {Array.from({ length: 7 }).map((_, i) => {
        const t = i / 6;
        const cx = L + w * 0.16 + w * 0.68 * t;
        const cy = bodyT - Math.sin(Math.PI * t) * h * 0.28;
        const on = rand01(lot.seed, 40 + i) > 0.25;
        return <Circle key={i} cx={cx} cy={cy} r={1.1} fill={on ? pal.lit : pal.glass} opacity={on ? glow : 0.5} />;
      })}
      <Windows x={L} y={bodyT} w={w} h={B - bodyT} pal={pal} seed={lot.seed} night={night} cols={4} rows={2} litBias={0.4} />
      <Rect x={L + w * 0.36} y={B - 7} width={w * 0.28} height={7} rx={1} fill={night > 0.3 ? pal.lit : pal.glass} opacity={0.9} />
    </G>
  );
}

/** ✈️ Airport — control tower + low terminal + a runway light strip. */
function Airport({ lot, pal, night }: GlyphProps) {
  const { L, B, T, w, h } = geom(lot);
  const termT = B - h * 0.52;
  const towerX = L + w * 0.74;
  const towerW = w * 0.13;
  return (
    <G>
      {/* terminal, with a barrel roof implied by the top face */}
      <Block x={L} y={termT} w={w * 0.68} h={B - termT} pal={pal} />
      <Windows x={L} y={termT} w={w * 0.68} h={B - termT} pal={pal} seed={lot.seed} night={night} cols={6} rows={2} litBias={0.25} />
      {/* control tower */}
      <Block x={towerX} y={T + h * 0.16} w={towerW} h={B - T - h * 0.16} pal={pal} depth={2.2} />
      <Block x={towerX - towerW * 0.42} y={T} w={towerW * 1.84} h={h * 0.2} pal={pal} depth={2.2} />
      <Rect
        x={towerX - towerW * 0.32}
        y={T + h * 0.05}
        width={towerW * 1.64}
        height={h * 0.09}
        fill={night > 0.3 ? pal.lit : pal.glass}
        opacity={0.9}
      />
      {/* approach lights */}
      {Array.from({ length: 5 }).map((_, i) => (
        <Circle key={i} cx={L + 2 + i * (w * 0.6 / 4)} cy={B + 1.6} r={0.8} fill={pal.lit} opacity={0.25 + night * 0.55} />
      ))}
    </G>
  );
}

/** 🚀 Space Station — the only thing in the sky. Ring on a spine, tiny and far. */
function SpaceStation({ lot, pal, night }: GlyphProps) {
  const { B, T, w, h } = geom(lot);
  const cy = (T + B) / 2;
  const cx = lot.x;
  return (
    <G opacity={0.55 + night * 0.45}>
      {/* solar wings */}
      <Rect x={cx - w * 0.5} y={cy - h * 0.12} width={w * 0.26} height={h * 0.24} rx={1} fill={pal.right} />
      <Rect x={cx + w * 0.24} y={cy - h * 0.12} width={w * 0.26} height={h * 0.24} rx={1} fill={pal.right} />
      <Line x1={cx - w * 0.26} y1={cy} x2={cx + w * 0.26} y2={cy} stroke={pal.top} strokeWidth={1.2} />
      {/* habitation ring, seen at a shallow angle */}
      <Ellipse cx={cx} cy={cy} rx={w * 0.22} ry={h * 0.34} fill="none" stroke={pal.face} strokeWidth={2.4} />
      <Ellipse cx={cx} cy={cy} rx={w * 0.22} ry={h * 0.34} fill="none" stroke={pal.neon} strokeWidth={0.8} opacity={0.8} />
      <Circle cx={cx} cy={cy} r={2.2} fill={pal.top} />
      <Circle cx={cx} cy={cy} r={0.9} fill={pal.lit} opacity={0.4 + night * 0.6} />
    </G>
  );
}

/** 🛥️ Megayacht — hull, superstructure, and a reflection on the water. */
function Megayacht({ lot, pal, night }: GlyphProps) {
  const { L, B, T, w, h } = geom(lot);
  const deck = B - h * 0.42;
  return (
    <G>
      {/* hull — raked bow to the right so a row of them reads as a marina */}
      <Path
        d={`M ${L} ${deck} L ${L + w * 0.86} ${deck} L ${L + w} ${deck + h * 0.2} L ${L + w * 0.82} ${B} L ${L + w * 0.06} ${B} Z`}
        fill={pal.face}
      />
      <Path d={`M ${L} ${deck} L ${L + w * 0.86} ${deck} L ${L + w * 0.86} ${deck + 1.4} L ${L} ${deck + 1.4} Z`} fill={pal.top} />
      {/* superstructure */}
      <Path
        d={`M ${L + w * 0.16} ${deck} L ${L + w * 0.16} ${T + h * 0.1} L ${L + w * 0.5} ${T} L ${L + w * 0.62} ${deck} Z`}
        fill={pal.top}
      />
      {Array.from({ length: 4 }).map((_, i) => (
        <Rect
          key={i}
          x={L + w * 0.22 + i * (w * 0.09)}
          y={deck - h * 0.24}
          width={w * 0.055}
          height={1.8}
          rx={0.6}
          fill={rand01(lot.seed, 60 + i) < night * 0.8 ? pal.lit : pal.glass}
        />
      ))}
      {/* reflection — cheap, but it is what makes the water read as water */}
      <Path
        d={`M ${L + w * 0.06} ${B} L ${L + w * 0.82} ${B} L ${L + w * 0.7} ${B + h * 0.3} L ${L + w * 0.16} ${B + h * 0.3} Z`}
        fill={pal.face}
        opacity={0.22}
      />
    </G>
  );
}

/** 🏝️ Private Island — landmass, palms, a villa. Owning one should feel absurd. */
function PrivateIsland({ lot, pal, night }: GlyphProps) {
  const { L, B, T, w, h } = geom(lot);
  const sand = mix(pal.top, '#F5D9A0', 0.55);
  const foliage = mix(pal.face, '#16A34A', 0.5);
  const shoreY = B - h * 0.2;
  return (
    <G>
      <Ellipse cx={lot.x} cy={shoreY} rx={w * 0.5} ry={h * 0.24} fill={sand} />
      <Ellipse cx={lot.x} cy={shoreY - h * 0.06} rx={w * 0.38} ry={h * 0.18} fill={foliage} opacity={0.9} />
      {/* palms */}
      {Array.from({ length: 3 }).map((_, i) => {
        const px = L + w * (0.22 + i * 0.26) + rand01(lot.seed, 70 + i) * 3;
        const ph = h * (0.42 + rand01(lot.seed, 80 + i) * 0.2);
        return (
          <G key={i}>
            <Path d={`M ${px} ${shoreY - h * 0.08} Q ${px + 1.2} ${shoreY - ph * 0.6} ${px + 0.4} ${shoreY - ph}`} stroke={shade(foliage, -0.4)} strokeWidth={1} fill="none" />
            <Ellipse cx={px + 0.4} cy={shoreY - ph} rx={3.4} ry={1.5} fill={foliage} />
          </G>
        );
      })}
      {/* villa */}
      <Rect x={lot.x + w * 0.12} y={shoreY - h * 0.36} width={w * 0.2} height={h * 0.28} rx={1} fill={pal.face} />
      <Polygon
        points={`${lot.x + w * 0.09},${shoreY - h * 0.36} ${lot.x + w * 0.22},${shoreY - h * 0.5} ${lot.x + w * 0.35},${shoreY - h * 0.36}`}
        fill={pal.top}
      />
      <Rect x={lot.x + w * 0.16} y={shoreY - h * 0.28} width={w * 0.06} height={h * 0.1} fill={night > 0.3 ? pal.lit : pal.glass} />
      <Ellipse cx={lot.x} cy={B + h * 0.06} rx={w * 0.44} ry={h * 0.1} fill={pal.face} opacity={0.18} />
    </G>
  );
}

/** 🛢️ Oil Empire — a derrick lattice on the far ridge, with a gas flare. */
function OilEmpire({ lot, pal, night }: GlyphProps) {
  const { L, B, T, w, h } = geom(lot);
  const topW = w * 0.22;
  const legL = L + w * 0.12;
  const legR = L + w * 0.62;
  const apexL = lot.x - topW / 2 - w * 0.06;
  const apexR = lot.x + topW / 2 - w * 0.06;
  const derrickT = T + h * 0.1;
  return (
    <G>
      {/* storage tanks at the foot — gives the ridge some mass */}
      <Block x={L + w * 0.66} y={B - h * 0.2} w={w * 0.3} h={h * 0.2} pal={pal} depth={2} />
      <Ellipse cx={L + w * 0.81} cy={B - h * 0.2} rx={w * 0.15} ry={h * 0.035} fill={pal.top} />
      {/* derrick */}
      <Polygon points={`${legL},${B} ${apexL},${derrickT} ${apexR},${derrickT} ${legR},${B}`} fill={pal.face} opacity={0.28} />
      <Line x1={legL} y1={B} x2={apexL} y2={derrickT} stroke={pal.top} strokeWidth={1.4} />
      <Line x1={legR} y1={B} x2={apexR} y2={derrickT} stroke={pal.top} strokeWidth={1.4} />
      {Array.from({ length: 5 }).map((_, i) => {
        const t = (i + 1) / 6;
        const y = B + (derrickT - B) * t;
        const xl = legL + (apexL - legL) * t;
        const xr = legR + (apexR - legR) * t;
        return (
          <G key={i}>
            <Line x1={xl} y1={y} x2={xr} y2={y} stroke={pal.right} strokeWidth={0.9} />
            <Line x1={xl} y1={y} x2={xr} y2={y - (B - derrickT) / 6} stroke={pal.right} strokeWidth={0.6} opacity={0.7} />
          </G>
        );
      })}
      {/* flare */}
      <Path
        d={`M ${apexR + 1} ${derrickT} Q ${apexR + 4} ${derrickT - 5} ${apexR + 2} ${derrickT - 9} Q ${apexR + 6} ${derrickT - 5} ${apexR + 1} ${derrickT}`}
        fill="#F59E0B"
        opacity={0.45 + night * 0.5}
      />
    </G>
  );
}

/** 🧠 Tech Megacorp — curved glass campus. The endgame silhouette. */
function TechMegacorp({ lot, pal, night }: GlyphProps) {
  const { L, B, T, w, h } = geom(lot);
  const towerW = w * 0.34;
  const podiumT = B - h * 0.26;
  return (
    <G>
      {/* podium */}
      <Block x={L} y={podiumT} w={w} h={B - podiumT} pal={pal} depth={2.6} />
      {/* twin curved towers, taller one on the left where the key light is */}
      <Path
        d={`M ${L + w * 0.08} ${podiumT} L ${L + w * 0.08} ${T + h * 0.12} Q ${L + w * 0.08 + towerW / 2} ${T - h * 0.04} ${L + w * 0.08 + towerW} ${T + h * 0.12} L ${L + w * 0.08 + towerW} ${podiumT} Z`}
        fill={pal.face}
      />
      <Path
        d={`M ${L + w * 0.08 + towerW} ${T + h * 0.12} L ${L + w * 0.08 + towerW + D} ${T + h * 0.12 - D} L ${L + w * 0.08 + towerW + D} ${podiumT - D} L ${L + w * 0.08 + towerW} ${podiumT} Z`}
        fill={pal.right}
      />
      <Path
        d={`M ${L + w * 0.56} ${podiumT} L ${L + w * 0.56} ${T + h * 0.34} Q ${L + w * 0.56 + towerW / 2} ${T + h * 0.2} ${L + w * 0.56 + towerW} ${T + h * 0.34} L ${L + w * 0.56 + towerW} ${podiumT} Z`}
        fill={shade(pal.face, -0.1)}
      />
      <Windows x={L + w * 0.08} y={T + h * 0.16} w={towerW} h={podiumT - T - h * 0.16} pal={pal} seed={lot.seed} night={night} cols={3} rows={Math.max(4, Math.round(h / 10))} litBias={0.1} />
      <Windows x={L + w * 0.56} y={T + h * 0.38} w={towerW} h={podiumT - T - h * 0.38} pal={pal} seed={lot.seed + 3} night={night} cols={3} rows={Math.max(3, Math.round(h / 12))} litBias={0.1} />
      {/* logo band on the podium — the only place a hero colour is allowed */}
      <Rect x={L + w * 0.1} y={podiumT + h * 0.08} width={w * 0.34} height={2} rx={1} fill={pal.neon} opacity={0.5 + night * 0.5} />
    </G>
  );
}

export const GLYPHS: Record<string, React.FC<GlyphProps>> = {
  apartment: Apartment,
  office: Office,
  mall: Mall,
  skyscraper: Skyscraper,
  hotel: Hotel,
  casino: Casino,
  airport: Airport,
  space_station: SpaceStation,
  megayacht: Megayacht,
  private_island: PrivateIsland,
  oil_empire: OilEmpire,
  tech_megacorp: TechMegacorp,
};

/** Renders one placed lot. Unknown tiers fall back to a plain slab. */
export function Building({ lot, pal, night }: GlyphProps) {
  const Glyph = GLYPHS[lot.tier] ?? Office;
  return <Glyph lot={lot} pal={pal} night={night} />;
}
