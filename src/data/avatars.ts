import type { ImageSourcePropType } from 'react-native';
import type { MaterialName } from '../theme/skin';

/**
 * The glyphs this catalogue is allowed to name.
 *
 * A local literal union rather than importing `GlyphName` from
 * `components/ui3d`, so the data layer keeps pointing at the theme and never
 * at a component — same shape as `CommandGlyph` and `LedgerGlyph`.
 */
export type AvatarGlyph = 'fedora' | 'wolf' | 'briefcase' | 'mask' | 'key' | 'medal';

export interface AvatarDef {
  id: string;
  label: string;
  /** Rank-flavour subtitle, shown under the picker for the current choice. */
  title: string;
  glyph: AvatarGlyph;
  /**
   * The identity's colour, as a named skin material.
   */
  material: MaterialName;
  /** In-game passive flavour — no mechanical effect, just character identity. */
  flavor: string;
  /** Custom 3D character portrait bust asset. */
  image: ImageSourcePropType;
}

export const AVATAR_IMAGES: Record<string, ImageSourcePropType> = {
  don:       require('../../assets/images/avatars/avatar_don.jpg'),
  wolf:      require('../../assets/images/avatars/avatar_wolf.jpg'),
  mogul:     require('../../assets/images/avatars/avatar_mogul.jpg'),
  phantom:   require('../../assets/images/avatars/avatar_phantom.jpg'),
  fixer:     require('../../assets/images/avatars/avatar_fixer.jpg'),
  commander: require('../../assets/images/avatars/avatar_commander.jpg'),
};

export const AVATAR_DEFS: AvatarDef[] = [
  {
    id:       'don',
    label:    'The Don',
    title:    'Crime Patriarch',
    glyph:    'fedora',
    material: 'gold',
    flavor:   'Commands respect. Every empire begins with one bold move.',
    image:    AVATAR_IMAGES.don,
  },
  {
    id:       'wolf',
    label:    'The Wolf',
    title:    'Street Predator',
    glyph:    'wolf',
    material: 'purple',
    flavor:   'Moves fast, strikes faster. The streets fear the wolf.',
    image:    AVATAR_IMAGES.wolf,
  },
  {
    id:       'mogul',
    label:    'The Mogul',
    title:    'Business Titan',
    glyph:    'briefcase',
    material: 'green',
    flavor:   'Turns every deal into an opportunity. Profit is the only language.',
    image:    AVATAR_IMAGES.mogul,
  },
  {
    id:       'phantom',
    label:    'The Phantom',
    title:    'Shadow Operator',
    glyph:    'mask',
    material: 'indigo',
    flavor:   'Never seen, never caught. The ghost of the underworld.',
    image:    AVATAR_IMAGES.phantom,
  },
  {
    id:       'fixer',
    label:    'The Fixer',
    title:    'Problem Solver',
    glyph:    'key',
    material: 'blue',
    flavor:   'No problem too big, no job too dirty. Name your price.',
    image:    AVATAR_IMAGES.fixer,
  },
  {
    id:       'commander',
    label:    'The Commander',
    title:    'Officer of Fortune',
    glyph:    'medal',
    material: 'teal',
    flavor:   'Ran an army before running an empire. Discipline built the fortune.',
    image:    AVATAR_IMAGES.commander,
  },
];

export function getAvatar(id: string): AvatarDef {
  return AVATAR_DEFS.find(a => a.id === id) ?? AVATAR_DEFS[0];
}

export function resolveAvatarId(avatarId?: string | null, name?: string | null): string {
  if (avatarId && AVATAR_DEFS.some(a => a.id === avatarId)) return avatarId;
  if (!name) return 'don';
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  const keys = ['don', 'wolf', 'mogul', 'phantom', 'fixer', 'commander'];
  return keys[hash % keys.length];
}
