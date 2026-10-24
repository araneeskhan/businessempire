/**
 * ui3d — the 3D game skin primitive kit.
 *
 * Import from here, never from the individual files:
 *   import { Panel, Btn3D, T3D, Title } from '../components/ui3d';
 *
 * These sit alongside `components/ui/` (the v3 flat kit) during the migration.
 * New screens use ui3d exclusively. See `theme/skin.ts` for the materials.
 */

export { Screen3D } from './Screen3D';
export { CanvasBackdrop } from './CanvasBackdrop';
export type { Screen3DProps } from './Screen3D';

export { Surface3D, Well } from './Surface3D';
export { Divider3D } from './SurfaceContext';
export type { Surface3DProps, WellProps } from './Surface3D';

export { Tabs3D } from './Tabs3D';
export type { Tabs3DProps, Tab3DItem } from './Tabs3D';

export { Header3D } from './Header3D';
export type { Header3DProps } from './Header3D';

export { Panel } from './Panel';
export type { PanelProps } from './Panel';

export { Btn3D } from './Btn3D';
export type { Btn3DProps, Btn3DSize } from './Btn3D';

export { IconBtn3D } from './IconBtn3D';
export type { IconBtn3DProps } from './IconBtn3D';

export { Bar3D } from './Bar3D';
export type { Bar3DProps } from './Bar3D';

export { Chip3D } from './Chip3D';
export type { Chip3DProps } from './Chip3D';

export { Slot3D, RARITY_MATERIAL } from './Slot3D';
export type { Slot3DProps, Rarity } from './Slot3D';

export { Badge3D } from './Badge3D';
export type { Badge3DProps } from './Badge3D';

export { Icon3D, GLYPHS } from './Icon3D';
export type { Icon3DProps, GlyphName } from './Icon3D';

export { HeroPortrait, PORTRAITS } from './HeroPortrait';
export { ExecutivePortrait } from './ExecutivePortrait';
export type { HeroPortraitProps, PortraitName, PortraitFlourish } from './HeroPortrait';
export { AvatarEmblem, AvatarCircle, EMBLEMS } from './AvatarEmblem';
export type { AvatarEmblemProps, EmblemName } from './AvatarEmblem';
export { TroopPortrait, TROOP_BUSTS } from './TroopPortrait';
export type { TroopPortraitProps, TroopBustName, TroopFlourish } from './TroopPortrait';
export { FleetVehicleArt, FLEET_SVGS } from './FleetVehicleArt';
export type { FleetVehicleArtProps } from './FleetVehicleArt';

export { Modal3D } from './Modal3D';
export type { Modal3DProps } from './Modal3D';

export { Input3D } from './Input3D';
export type { Input3DProps } from './Input3D';
export {SearchField3D} from './SearchField3D';
export type {SearchField3DProps} from './SearchField3D';

export {
  T3D,
  Display, Title, Heading, Hero, Value, ValueSm, Body, BodyBold, Caption, Label, Money,
} from './T3D';
export type { T3DProps } from './T3D';

export { SurfaceProvider, useSurface, useTone, useInk } from './SurfaceContext';

// Re-export the skin so screens need only one import for styling.
export {
  skin, materials, canvas, depth, strokeWidth, round, controlHeight,
  type3d, ink, inkOnDark, inkOnLight, inkFor, cast, press, glowOf, resolveMaterial, materialForColor,
  glyphOn, INK_MATERIAL,
} from '../../theme/skin';
export type { Material, MaterialName, Tone, InkRole } from '../../theme/skin';
