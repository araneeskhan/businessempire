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
   *
   * Was a raw hex (`color`) plus a pre-baked `bgColor`/`borderColor` pair, run
   * through `materialForColor()` at the call site. That helper exists to carry
   * UNMIGRATED screens across; naming the material directly is what the skin
   * asks new code to do, and it drops two fields nothing ever read.
   *
   * All six are saturated and distinct. None is `slate` or `dim`: in this skin
   * a neutral means "you cannot pick this", and every identity is free.
   */
  material: MaterialName;
  /** In-game passive flavour — no mechanical effect, just character identity. */
  flavor: string;
}

export const AVATAR_DEFS: AvatarDef[] = [
  {
    id:       'don',
    label:    'The Don',
    title:    'Crime Patriarch',
    glyph:    'fedora',
    material: 'gold',
    flavor:   'Commands respect. Every empire begins with one bold move.',
  },
  {
    id:       'wolf',
    label:    'The Wolf',
    title:    'Street Predator',
    glyph:    'wolf',
    material: 'purple',
    flavor:   'Moves fast, strikes faster. The streets fear the wolf.',
  },
  {
    id:       'mogul',
    label:    'The Mogul',
    title:    'Business Titan',
    glyph:    'briefcase',
    material: 'green',
    flavor:   'Turns every deal into an opportunity. Profit is the only language.',
  },
  {
    id:       'phantom',
    label:    'The Phantom',
    title:    'Shadow Operator',
    glyph:    'mask',
    material: 'indigo',
    flavor:   'Never seen, never caught. The ghost of the underworld.',
  },
  {
    id:       'fixer',
    label:    'The Fixer',
    title:    'Problem Solver',
    glyph:    'key',
    material: 'blue',
    flavor:   'No problem too big, no job too dirty. Name your price.',
  },
  {
    id:       'commander',
    label:    'The Commander',
    title:    'Officer of Fortune',
    glyph:    'medal',
    material: 'teal',
    flavor:   'Ran an army before running an empire. Discipline built the fortune.',
  },
];

export function getAvatar(id: string): AvatarDef {
  return AVATAR_DEFS.find(a => a.id === id) ?? AVATAR_DEFS[0];
}
