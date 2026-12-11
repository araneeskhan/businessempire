/**
 * Icon3D — extruded vector icons drawn from the material system.
 *
 * ── Why this exists ────────────────────────────────────────────────────────
 * The nav icons used to be PNG art piped through `createImageGameIcon`, which
 * draws the bitmap at `size × scaleMultiplier` inside a `size × size` box with
 * `resizeMode: contain`. That makes the RENDERED glyph size a function of each
 * PNG's own aspect ratio and baked-in transparent margin — and the eight tab
 * assets ranged from ratio 0.98 to 1.57. A 1.57 asset fits by width and lands
 * at ~64% of the box height; a 0.98 asset fits by height and fills it. Same
 * `size` prop, wildly different optical weight. That is the whole reason the
 * bar read as "some small, some big", and no amount of per-icon multiplier
 * tuning fixes it, because the next asset re-introduces the problem.
 *
 * Here consistency is STRUCTURAL, not a tuning exercise:
 *   · every glyph is authored in the same 32×32 viewBox, on the same optical
 *     grid, with its mass inside the same safe area;
 *   · every glyph gets the exact same 5-layer treatment, in viewBox units, so
 *     extrusion depth and outline weight scale WITH the icon automatically;
 *   · colour never comes from the artwork — it comes from a `Material`, the
 *     same one the buttons and panels use. An icon cannot drift from the skin
 *     because it has no colours of its own to drift with.
 *
 * ── The 5 layers ───────────────────────────────────────────────────────────
 * Deliberately the same sandwich `theme/skin.ts` describes for every raised
 * surface, so an icon is built like a button rather than merely sitting on one:
 *
 *      outline   scaled-up silhouette in `stroke`  (keyline, both passes)
 *      edge      the glyph, offset down by DEPTH, in `edge`  (HARD extrusion)
 *      face      the glyph, filled with the `face` gradient
 *      detail    inset cut-outs, in `edge` — reads as seeing through the face
 *      gloss     white sweep over the top ~60%
 *
 * Rule 1 from skin.ts holds here too: the extrusion is the face's own hue,
 * never neutral navy.
 *
 * ── Adding a glyph ─────────────────────────────────────────────────────────
 * Add an entry to GLYPHS. A glyph is `(c, d) => ReactNode` where `c` is the
 * main fill and `d` the inset-detail fill; it must never hard-code a colour,
 * and must keep its mass inside x:[2,30] y:[3,27.5] so the extrusion and
 * outline have room. Everything else is handled for you.
 */
import React from 'react';
import { View, type ViewStyle } from 'react-native';
import Svg, { G, Path, Rect, Circle, Ellipse, Polygon, Defs, LinearGradient, Stop } from 'react-native-svg';
import { resolveMaterial, type MaterialName, type Material } from '../../theme/skin';
import { GLYPH_EMBLEMS } from '../../data/illustratedSkin';
import { IllustratedEmblem } from './IllustratedEmblem';

/** Authoring grid. Every glyph is drawn in these units. */
const VB = 32;
/** Extrusion depth, in viewBox units — scales with the icon, always. */
const DEPTH = 2.2;
/** Outline weight, as a scale-up of the silhouette about its centre. */
const OUTLINE = 1.055;

type GlyphFn = (c: string, d: string) => React.ReactNode;

// ─────────────────────────────────────────────────────────────────────────────
// GLYPHS
//
// Primitives (Rect/Circle/Polygon) over hand-written path data wherever the
// shape allows it: the numbers stay readable, the optical grid stays checkable
// by eye, and there is no chance of a malformed `d` string rendering as
// nothing. Paths are used only where a curve genuinely earns it.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * One sword, drawn around its own origin so the pair can be rotated in place.
 *
 * Blade length vs. hilt mass is the whole ballgame at this size: a short blade
 * on a fat hilt with a big round pommel reads as SCISSORS, not a sword. Hence
 * the long tapered blade, the narrow guard, and a pommel small enough that it
 * can't be mistaken for a finger hole.
 */
const sword: GlyphFn = (c, d) => (
  <>
    <Path d="M0 -15.4 L2.3 -10.6 V2 H-2.3 V-10.6 Z" fill={c} />
    <Rect x={-5.4} y={1.8} width={10.8} height={2.4} rx={1.2} fill={c} />
    <Rect x={-1.5} y={4} width={3} height={4} rx={1.3} fill={d} />
    <Circle cx={0} cy={9.2} r={1.6} fill={c} />
  </>
);

/**
 * Positions + rotates a group about a point.
 *
 * Uses the standard SVG `transform` STRING, which is the only form
 * react-native-svg passes through correctly on both native and web. The
 * shorthand props are all traps here: `originX`/`originY` become a
 * `transform-origin` DOM attribute React rejects, and `translateX`/`translateY`
 * /`rotation`/`scale` leak through under those exact names and get rejected
 * too. A transform list is also applied right-to-left, so this reads as
 * "rotate in place, then move" — which is why the glyph can be authored
 * around its own origin.
 */
const At = ({ x, y, rotate = 0, children }: {
  x: number; y: number; rotate?: number; children: React.ReactNode;
}) => (
  <G transform={`translate(${x},${y}) rotate(${rotate})`}>{children}</G>
);

export const GLYPHS = {
  /** Dashboard — a house. */
  home: (c, d) => (
    <>
      <Rect x={20.4} y={5} width={3.6} height={7} rx={1.3} fill={c} />
      <Polygon points="16,3.4 29.8,15.2 27.4,17.8 4.6,17.8 2.2,15.2" fill={c} />
      <Rect x={6.4} y={15} width={19.2} height={12.4} rx={2.2} fill={c} />
      <Rect x={13.1} y={19.4} width={5.8} height={8} rx={1.4} fill={d} />
    </>
  ),

  /** Empire — a three-tower skyline, window bands rather than single windows
   *  (a 1.6-unit window renders sub-pixel at tab size and turns to mush). */
  empire: (c, d) => (
    <>
      <Rect x={3.6} y={13.4} width={7.6} height={14} rx={1.8} fill={c} />
      <Rect x={20.8} y={11} width={7.6} height={16.4} rx={1.8} fill={c} />
      <Rect x={11.8} y={5.6} width={8.4} height={21.8} rx={1.9} fill={c} />
      <Rect x={13.9} y={9} width={4.2} height={1.9} rx={0.95} fill={d} />
      <Rect x={13.9} y={13.4} width={4.2} height={1.9} rx={0.95} fill={d} />
      <Rect x={5.5} y={16.6} width={3.8} height={1.9} rx={0.95} fill={d} />
      <Rect x={22.7} y={14.4} width={3.8} height={1.9} rx={0.95} fill={d} />
    </>
  ),

  /** Portfolio — ascending bars on a plinth. */
  portfolio: (c) => (
    <>
      <Rect x={4.4} y={16.4} width={6.4} height={9.4} rx={1.8} fill={c} />
      <Rect x={12.8} y={11.2} width={6.4} height={14.6} rx={1.8} fill={c} />
      <Rect x={21.2} y={5.6} width={6.4} height={20.2} rx={1.8} fill={c} />
      <Rect x={2.6} y={24.8} width={26.8} height={2.8} rx={1.4} fill={c} />
    </>
  ),

  /** HQ — a domed civic headquarters. Curves and columns, where `empire` is
   *  flat-topped rectangles: the two must never be confused at a glance, and
   *  silhouette is the only thing that separates them at this size. */
  hq: (c, d) => (
    <>
      <Circle cx={16} cy={5} r={1.5} fill={c} />
      <Path d="M7.4 16.4 A8.6 8.6 0 0 1 24.6 16.4 Z" fill={c} />
      <Rect x={5} y={16} width={22} height={2.7} rx={1.3} fill={c} />
      <Rect x={7} y={19} width={2.9} height={5.8} rx={1} fill={c} />
      <Rect x={12} y={19} width={2.9} height={5.8} rx={1} fill={c} />
      <Rect x={17} y={19} width={2.9} height={5.8} rx={1} fill={c} />
      <Rect x={22} y={19} width={2.9} height={5.8} rx={1} fill={c} />
      <Rect x={4.2} y={24.4} width={23.6} height={3} rx={1.5} fill={c} />
      <Ellipse cx={16} cy={13} rx={2.5} ry={2.9} fill={d} />
    </>
  ),

  /** Crime — a bandit mask: one continuous band with a dip at the bridge and
   *  angled eye slits. The earlier two-lozenge build read as GOGGLES, because
   *  round holes far apart on separate lenses is exactly what goggles are. */
  crime: (c, d) => (
    <>
      <Path
        d="M3.4 12.4 Q3.4 9.6 6.4 9.6 H25.6 Q28.6 9.6 28.6 12.4 V15.4 Q28.6 21.6 23.2 21.6 Q18.6 21.6 17.2 18.5 Q16 16.2 14.8 18.5 Q13.4 21.6 8.8 21.6 Q3.4 21.6 3.4 15.4 Z"
        fill={c}
      />
      <At x={9.6} y={14.6} rotate={-9}>
        <Rect x={-3.5} y={-1.6} width={7} height={3.2} rx={1.6} fill={d} />
      </At>
      <At x={22.4} y={14.6} rotate={9}>
        <Rect x={-3.5} y={-1.6} width={7} height={3.2} rx={1.6} fill={d} />
      </At>
    </>
  ),

  /** Army — crossed swords at 42°, the angle that reads as an X rather than
   *  as a V or a pair of parallel blades. */
  army: (c, d) => (
    <>
      <At x={16} y={15.4} rotate={-42}>{sword(c, d)}</At>
      <At x={16} y={15.4} rotate={42}>{sword(c, d)}</At>
    </>
  ),

  /** Legal — scales of justice. Each pan is an exact semicircle (chord 12,
   *  r 6), so both hang identically however the beam is tuned. */
  legal: (c) => (
    <>
      <Circle cx={16} cy={5.4} r={2.3} fill={c} />
      <Rect x={14.9} y={6} width={2.2} height={17.8} rx={1.1} fill={c} />
      <Rect x={4.2} y={8.6} width={23.6} height={2.4} rx={1.2} fill={c} />
      <Rect x={9.1} y={10.4} width={1.2} height={3.4} rx={0.6} fill={c} />
      <Rect x={21.7} y={10.4} width={1.2} height={3.4} rx={0.6} fill={c} />
      <Path d="M3.7 13.6 H15.7 A6 6 0 0 1 3.7 13.6 Z" fill={c} />
      <Path d="M16.3 13.6 H28.3 A6 6 0 0 1 16.3 13.6 Z" fill={c} />
      <Rect x={9.2} y={23.4} width={13.6} height={3.2} rx={1.6} fill={c} />
    </>
  ),

  /** UI Kit — a four-point sparkle with a companion. */
  sparkle: (c) => (
    <>
      <Path
        d="M16 3.4 C17.35 11.1 19.9 13.65 27.6 15 C19.9 16.35 17.35 18.9 16 26.6 C14.65 18.9 12.1 16.35 4.4 15 C12.1 13.65 14.65 11.1 16 3.4 Z"
        fill={c}
      />
      <Path
        d="M25.2 19.8 C25.68 22.5 26.5 23.32 29.2 23.8 C26.5 24.28 25.68 25.1 25.2 27.8 C24.72 25.1 23.9 24.28 21.2 23.8 C23.9 23.32 24.72 22.5 25.2 19.8 Z"
        fill={c}
      />
    </>
  ),

  // ── Economy ──────────────────────────────────────────────────────────────
  /**
   * Money — a banknote, tilted with a stroked border and $ mark.
   *
   * The original was an edge-to-edge Rect with two filled dots for detail —
   * a big axis-aligned blob whose silhouette nearly TRACES its own Slot3D
   * container (also an axis-aligned rounded rect). On a saturated material
   * the face/slot colour gap carries it, but on `dim` the icon's fill and its
   * container's fill are the identical two-stop gradient, and a filled circle
   * detail is barely darker than that — the note all but vanishes into its
   * own slot (confirmed on the Daily Bonus calendar and the Wealth Milestones
   * row, both of which show this glyph at `dim`). The fix is structural, not
   * a colour tweak: tilt the note off the container's axis so the outlines
   * stop coinciding, add a STROKED border ring, and trade the filled dots for
   * a stroked $ — open linework reads via its outline even when fill and
   * background are the same tone, the same reason `crown`/`trophy` survive
   * `dim` and this didn't.
   */
  money: (c, d) => (
    <G transform="translate(16,16) rotate(-7) translate(-16,-16)">
      <Rect x={6} y={10.6} width={20} height={12.6} rx={2.4} fill={c} />
      <Rect x={6} y={10.6} width={20} height={12.6} rx={2.4} fill="none" stroke={d} strokeWidth={1.3} />
      <Path
        d="M16 12.6 V21.4 M13.6 14 Q13.6 12.6 16 12.6 Q18.4 12.6 18.4 14.4 Q18.4 16 16 16 Q13.6 16 13.6 17.6 Q13.6 19.4 16 19.4 Q18.4 19.4 18.4 18"
        fill="none" stroke={d} strokeWidth={1.4} strokeLinecap="round"
      />
    </G>
  ),

  /**
   * Coins — a tilted stack with a $ mark on the top coin.
   *
   * Same fix as `money` and for the same reason: three full-width lozenges
   * are a blob wide enough to trace the slot's own rounded-rect silhouette,
   * so the dark gap lines (barely darker than the fill on `dim`) weren't
   * enough separation on their own. Narrower coins, a tilt off the
   * container's axis, and a stroked mark on top fix it the same way.
   */
  coins: (c, d) => (
    <G transform="translate(16,16) rotate(6) translate(-16,-16)">
      <Rect x={7} y={19} width={18} height={6} rx={3} fill={c} />
      <Rect x={7} y={19} width={18} height={1.3} rx={0.65} fill={d} />
      <Rect x={7} y={12.8} width={18} height={6} rx={3} fill={c} />
      <Rect x={7} y={12.8} width={18} height={1.3} rx={0.65} fill={d} />
      <Rect x={7} y={6.6} width={18} height={6} rx={3} fill={c} />
      <Path d="M16 8 V11.2" stroke={d} strokeWidth={1.3} strokeLinecap="round" />
      <Circle cx={16} cy={9.6} r={1.7} fill="none" stroke={d} strokeWidth={1.1} />
    </G>
  ),

  /** Income — a rising line with a corner bracket at the tip. Stroked, so the
   *  line keeps an even weight; the extrusion pass repaints stroke and fill
   *  from one colour and it extrudes like every solid glyph. */
  trending: (c) => (
    <>
      <Path
        d="M4 22.5 L13 13.5 L18.5 19 L27.5 10"
        fill="none" stroke={c} strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round"
      />
      <Path
        d="M20.5 10 H27.5 V17"
        fill="none" stroke={c} strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round"
      />
    </>
  ),

  /**
   * A falling line with the arrowhead in the BOTTOM-right — the mirror of
   * `trending` through the horizontal axis, so the pair reads as one gauge
   * pointing two ways.
   *
   * ⚠️ Authored because the business-cycle row had no down-mark: five phases
   * that are literally an up-and-down cycle were drawing five unrelated
   * `EmojiIcon` bitmaps, so the one thing a player reads off that row —
   * am I climbing or falling — was carried by nothing.
   */
  trendingDown: (c) => (
    <>
      <Path
        d="M4 9.5 L13 18.5 L18.5 13 L27.5 22"
        fill="none" stroke={c} strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round"
      />
      <Path
        d="M20.5 22 H27.5 V15"
        fill="none" stroke={c} strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round"
      />
    </>
  ),

  /**
   * Bell — notifications.
   *
   * The dome is a single arc closing onto a flat rim, with the clapper OUTSIDE
   * the body. A bell drawn as one closed blob loses the rim at 18px and reads
   * as a mushroom; separating the rim bar is what keeps it a bell.
   */
  bell: (c, d) => (
    <>
      <Rect x={14.4} y={3} width={3.2} height={3} rx={1.5} fill={c} />
      <Path d="M16 4.6 A8.6 8.6 0 0 1 24.6 13.2 V19 L26.8 22.4 H5.2 L7.4 19 V13.2 A8.6 8.6 0 0 1 16 4.6 Z" fill={c} />
      <Path d="M8.9 18.6 H23.1 L25.4 22.4 H6.6 Z" fill={d} />
      <Path d="M12.9 24.2 H19.1 A3.1 3.1 0 0 1 12.9 24.2 Z" fill={c} />
    </>
  ),

  /**
   * Gear — settings.
   *
   * Six teeth, not eight: at 18px an eight-tooth gear's gaps fall below a pixel
   * and the outline fills in to a circle. The hub is `d` so the ring reads as a
   * ring rather than a lumpy disc.
   */
  gear: (c, d) => (
    <>
      {[0, 60, 120, 180, 240, 300].map(a => (
        <Rect
          key={a}
          x={13.6} y={1.8} width={4.8} height={28.4} rx={1.8}
          fill={c} transform={`rotate(${a} 16 16)`}
        />
      ))}
      <Circle cx={16} cy={16} r={9.6} fill={c} />
      <Circle cx={16} cy={16} r={4.3} fill={d} />
    </>
  ),

  /**
   * Dice — the daily spin.
   *
   * A die, not a wheel: `wheel` is already the Automotive/fleet mark, and two
   * circles-with-spokes side by side on the same Dashboard would collide. Four
   * pips, because five or six at 22px merge into a smear.
   */
  dice: (c, d) => (
    <>
      <Rect x={4.4} y={4.4} width={23.2} height={23.2} rx={5} fill={c} />
      <Circle cx={11.4} cy={11.4} r={2.5} fill={d} />
      <Circle cx={20.6} cy={11.4} r={2.5} fill={d} />
      <Circle cx={11.4} cy={20.6} r={2.5} fill={d} />
      <Circle cx={20.6} cy={20.6} r={2.5} fill={d} />
    </>
  ),

  /** Clock — recessed face so the hands read against it. */
  clock: (c, d) => (
    <>
      <Circle cx={16} cy={16.4} r={11.6} fill={c} />
      <Circle cx={16} cy={16.4} r={8.6} fill={d} />
      <Rect x={15.1} y={9.4} width={1.9} height={7.8} rx={0.95} fill={c} />
      <Rect x={15.6} y={15.5} width={6.2} height={1.9} rx={0.95} fill={c} />
      <Circle cx={16} cy={16.4} r={1.5} fill={c} />
    </>
  ),

  /** Star — a true 5-point star (R 13 / r 5.6 about centre), not a rounded blob. */
  star: (c) => (
    <Path
      d="M16 3.5 L19.29 11.97 L28.37 12.48 L21.33 18.23 L23.64 27.02 L16 22.1 L8.36 27.02 L10.67 18.23 L3.63 12.48 L12.71 11.97 Z"
      fill={c}
    />
  ),

  /** Trophy — cup, handles, stem, base. */
  trophy: (c) => (
    <>
      <Path
        d="M8.5 6.6 H5.6 A3.4 3.4 0 0 0 9 13.5"
        fill="none" stroke={c} strokeWidth={2.3} strokeLinecap="round"
      />
      <Path
        d="M23.5 6.6 H26.4 A3.4 3.4 0 0 1 23 13.5"
        fill="none" stroke={c} strokeWidth={2.3} strokeLinecap="round"
      />
      <Path d="M8.5 4.6 H23.5 V12.6 A7.5 7.5 0 0 1 8.5 12.6 Z" fill={c} />
      <Rect x={14.5} y={19.6} width={3} height={3.8} rx={1.2} fill={c} />
      <Rect x={8.6} y={23} width={14.8} height={3.2} rx={1.6} fill={c} />
    </>
  ),

  /** Gift — day-one daily bonus. */
  gift: (c, d) => (
    <>
      <Ellipse cx={11.6} cy={6.8} rx={3.8} ry={3.1} fill={c} />
      <Ellipse cx={20.4} cy={6.8} rx={3.8} ry={3.1} fill={c} />
      <Rect x={3.4} y={8.8} width={25.2} height={5.6} rx={1.8} fill={c} />
      <Rect x={5.4} y={14.4} width={21.2} height={13.2} rx={1.8} fill={c} />
      <Rect x={14.2} y={8.8} width={3.6} height={18.8} rx={0.6} fill={d} />
    </>
  ),

  /** Gem — the mid-week daily reward. Girdle + facet lines are what make a
   *  flat polygon read as CUT rather than as a plain diamond outline. */
  gem: (c, d) => (
    <>
      <Path d="M8.6 4.8 H23.4 L29.4 12 L16 28.4 L2.6 12 Z" fill={c} />
      <Rect x={2.6} y={11.2} width={26.8} height={1.6} fill={d} />
      <Path d="M9.4 12.8 L16 28.4" stroke={d} strokeWidth={1.6} fill="none" />
      <Path d="M22.6 12.8 L16 28.4" stroke={d} strokeWidth={1.6} fill="none" />
    </>
  ),

  /** Crown — prestige. */
  crown: (c, d) => (
    <>
      <Path d="M5 20 V9.4 L11 15 L16 7.4 L21 15 L27 9.4 V20 Z" fill={c} />
      <Rect x={5} y={19.4} width={22} height={5} rx={1.8} fill={c} />
      <Circle cx={11} cy={21.9} r={1.3} fill={d} />
      <Circle cx={16} cy={21.9} r={1.3} fill={d} />
      <Circle cx={21} cy={21.9} r={1.3} fill={d} />
    </>
  ),

  /** Store — sub-businesses. Awning over a shopfront. */
  store: (c, d) => (
    <>
      <Rect x={2.8} y={7.6} width={26.4} height={5.6} rx={1.8} fill={c} />
      <Rect x={5.6} y={13} width={20.8} height={13.6} rx={1.8} fill={c} />
      <Rect x={7.8} y={8.2} width={3.2} height={4.4} rx={0.6} fill={d} />
      <Rect x={14.4} y={8.2} width={3.2} height={4.4} rx={0.6} fill={d} />
      <Rect x={21} y={8.2} width={3.2} height={4.4} rx={0.6} fill={d} />
      <Rect x={12.9} y={17.8} width={6.2} height={8.8} rx={1.2} fill={d} />
    </>
  ),

  /** Globe — regions. Latitude bar + longitude ellipse read as a globe far
   *  more reliably than continent shapes, which turn to noise at this size. */
  globe: (c, d) => (
    <>
      <Circle cx={16} cy={16} r={11.6} fill={c} />
      <Ellipse cx={16} cy={16} rx={4.6} ry={11.6} fill="none" stroke={d} strokeWidth={1.8} />
      <Rect x={4.6} y={15.1} width={22.8} height={1.8} rx={0.9} fill={d} />
    </>
  ),

  /** Person — advisors / crew. */
  user: (c) => (
    <>
      <Circle cx={16} cy={11} r={5.8} fill={c} />
      <Path d="M4.8 27.4 A11.2 11.2 0 0 1 27.2 27.4 Z" fill={c} />
    </>
  ),

  /**
   * The Nemesis — a suited bust, for Cassian Vale.
   *
   * He shipped as the raw 🕴️ CHARACTER inside a `T3D`, which is the one thing
   * this kit exists to stop: the antagonist's face was whatever the device's
   * emoji font happened to draw, at whatever weight and colour that font chose.
   *
   * What names Vale is the SUIT, so the shoulders are a hard rectangle with a
   * lapel V and a tie rather than `user`'s soft arc, and there is no hat —
   * `spy` is already a fedora over a faceless head, and the player's own
   * `fedora` avatar sits two cards away on the same screen.
   */
  nemesis: (c, d) => (
    <>
      <Circle cx={16} cy={9.2} r={5.4} fill={c} />
      <Path
        d="M5.8 28.4 V22.6 A7.8 7.8 0 0 1 11.6 15.2 L16 20.8 L20.4 15.2 A7.8 7.8 0 0 1 26.2 22.6 V28.4 Z"
        fill={c}
      />
      <Path d="M16 20.8 L18.3 22.6 L17.1 28.4 H14.9 L13.7 22.6 Z" fill={d} />
    </>
  ),

  /** Research — a conical flask with fill. */
  research: (c, d) => (
    <>
      <Rect x={12.4} y={3.6} width={7.2} height={2.6} rx={1.3} fill={c} />
      <Path d="M13 5.4 H19 V12.4 L26.4 24.2 A2.6 2.6 0 0 1 24.2 28 H7.8 A2.6 2.6 0 0 1 5.6 24.2 Z" fill={c} />
      <Path d="M8.7 21.2 H23.3 L26.4 24.2 A2.6 2.6 0 0 1 24.2 28 H7.8 A2.6 2.6 0 0 1 5.6 24.2 Z" fill={d} />
    </>
  ),

  /**
   * Close — dismiss a modal or a sheet.
   *
   * DIAGONAL, never an upright plus: a vertical bar crossed by a horizontal one
   * is a medic mark, which Dana Volkov's portrait and the Warden's shield
   * emblem both already have to avoid. The two strokes are drawn as one path so
   * the extrusion reads as a single object rather than two crossing sticks.
   */
  close: (c) => (
    <>
      <Rect x={14.4} y={4.6} width={3.2} height={22.8} rx={1.6} fill={c}
        transform="rotate(45 16 16)" />
      <Rect x={14.4} y={4.6} width={3.2} height={22.8} rx={1.6} fill={c}
        transform="rotate(-45 16 16)" />
    </>
  ),

  /** Warning — debt, danger, irreversible actions. */
  warning: (c, d) => (
    <>
      <Path d="M16 3.8 L29.4 26.4 A2.2 2.2 0 0 1 27.5 29.6 H4.5 A2.2 2.2 0 0 1 2.6 26.4 Z" fill={c} />
      <Rect x={14.6} y={12.2} width={2.8} height={8.4} rx={1.4} fill={d} />
      <Circle cx={16} cy={24.2} r={1.8} fill={d} />
    </>
  ),

  /** A single owned building — distinct from `empire`'s multi-tower skyline. */
  property: (c, d) => (
    <>
      <Rect x={7} y={5.6} width={18} height={22} rx={2.2} fill={c} />
      <Rect x={10.2} y={9.4} width={4.4} height={3} rx={0.9} fill={d} />
      <Rect x={17.4} y={9.4} width={4.4} height={3} rx={0.9} fill={d} />
      <Rect x={10.2} y={14.2} width={4.4} height={3} rx={0.9} fill={d} />
      <Rect x={17.4} y={14.2} width={4.4} height={3} rx={0.9} fill={d} />
      <Rect x={13.4} y={20.6} width={5.2} height={7} rx={1.2} fill={d} />
    </>
  ),

  /** Locked — the gated-tab state. Stroked shackle; the extrusion pass paints
   *  stroke and fill from the same colour, so it extrudes like everything else. */
  locked: (c, d) => (
    <>
      <Path
        d="M11.2 14.4 V11.6 a4.8 4.8 0 0 1 9.6 0 V14.4"
        fill="none"
        stroke={c}
        strokeWidth={3.2}
        strokeLinecap="round"
      />
      <Rect x={7} y={13.6} width={18} height={13.8} rx={3.2} fill={c} />
      <Circle cx={16} cy={19.2} r={2.1} fill={d} />
      <Rect x={14.9} y={19.6} width={2.2} height={4.4} rx={1.1} fill={d} />
    </>
  ),
  // ── Empire sector glyphs ──────────────────────────────────────────────────
  // These nine sit in a 3-wide GRID and are read against each other, which is
  // the exact case the emoji path cannot serve: `createImageGameIcon` sizes a
  // bitmap by its own aspect ratio, and the system emoji font differs per
  // device, so "🕵️" and "⚡" arrive at wildly different optical weights.
  // Authored here, silhouette is the only variable and it is under our control.

  /** Transportation — a jet from above. Swept wings read at 26px; a side-on
   *  plane collapses into a smear at this size. */
  plane: (c, d) => (
    <>
      <Polygon points="16,10 30,20.6 30,23.6 16,19.6 2,23.6 2,20.6" fill={c} />
      <Polygon points="16,21 22.4,26.6 22.4,28.2 16,26.4 9.6,28.2 9.6,26.6" fill={c} />
      <Path d="M 16 3 Q 18.6 7.4 18.6 13.4 L 18.6 25 Q 16 27.8 13.4 25 L 13.4 13.4 Q 13.4 7.4 16 3 Z" fill={c} />
      <Circle cx={16} cy={11.6} r={1.7} fill={d} />
    </>
  ),

  /** Contracts — a clipboard. The clip is drawn last so it reads ON the board
   *  rather than behind it. */
  contract: (c, d) => (
    <>
      <Rect x={5.4} y={5.4} width={21.2} height={22} rx={2.8} fill={c} />
      <Rect x={9.4} y={12.4} width={13.2} height={2.1} rx={1.05} fill={d} />
      <Rect x={9.4} y={17.2} width={13.2} height={2.1} rx={1.05} fill={d} />
      <Rect x={9.4} y={22} width={8} height={2.1} rx={1.05} fill={d} />
      <Rect x={11.6} y={3} width={8.8} height={5} rx={2} fill={c} />
      <Rect x={13.4} y={4.6} width={5.2} height={1.9} rx={0.95} fill={d} />
    </>
  ),

  /** Ventures — a rocket. Fins first, body over them, flame in the detail
   *  colour so it reads as a cut-out rather than a second object. */
  rocket: (c, d) => (
    <>
      <Polygon points="10.6,19.4 6.2,25.6 10.6,24.6" fill={c} />
      <Polygon points="21.4,19.4 25.8,25.6 21.4,24.6" fill={c} />
      <Path d="M 16 3 Q 21.6 9.6 21.6 17.8 L 21.6 24.2 L 10.4 24.2 L 10.4 17.8 Q 10.4 9.6 16 3 Z" fill={c} />
      <Circle cx={16} cy={12.6} r={2.9} fill={d} />
      <Polygon points="13.4,24.8 18.6,24.8 16,29.4" fill={d} />
    </>
  ),

  /** Black Market — a fedora over a faceless head. Head first, hat over it;
   *  the band across the eyes is what stops it reading as `user`. */
  spy: (c, d) => (
    <>
      <Path d="M 6.6 27.4 Q 6.6 17.4 16 17.4 Q 25.4 17.4 25.4 27.4 Z" fill={c} />
      <Path d="M 9.6 12 Q 9.6 4 16 4 Q 22.4 4 22.4 12 Z" fill={c} />
      <Rect x={3.2} y={11.4} width={25.6} height={3} rx={1.5} fill={c} />
      <Rect x={8.8} y={15.4} width={14.4} height={2.7} rx={1.35} fill={d} />
    </>
  ),

  /** Auction House — a lightning bolt, for live/timed bidding. */
  bolt: (c, d) => (
    <>
      <Polygon points="19.4,3 7.8,17.6 14.6,17.6 12.6,29 24.2,14.4 17.4,14.4" fill={c} />
      <Polygon points="17.8,7.6 12,15.4 15.4,15.4" fill={d} />
    </>
  ),

  /** History — a receipt. Deliberately NOT bars or a line: `portfolio` is
   *  already ascending bars and `trending` is already a line, and three
   *  chart-shaped glyphs in one grid are indistinguishable at a glance. */
  ledger: (c, d) => (
    <>
      <Path
        d="M 6.4 4.2 L 25.6 4.2 L 25.6 28.8 L 22.4 26.4 L 19.2 28.8 L 16 26.4 L 12.8 28.8 L 9.6 26.4 L 6.4 28.8 Z"
        fill={c}
      />
      <Rect x={9.8} y={9} width={12.4} height={2.1} rx={1.05} fill={d} />
      <Rect x={9.8} y={14} width={12.4} height={2.1} rx={1.05} fill={d} />
      <Rect x={9.8} y={19} width={7.6} height={2.1} rx={1.05} fill={d} />
    </>
  ),

  // ── Section-tab glyphs ────────────────────────────────────────────────────
  // These ride at ~15px inside `Tabs3D`, which is half the size the sector
  // grid uses. At that scale detail is a liability: anything finer than a
  // ~2px stroke in viewBox units turns to mush once the extrusion and outline
  // passes are drawn over it. Each of these is deliberately 2–4 large shapes.

  /** Goals / war-room targets — concentric rings. Radii match `globe` so the
   *  two sit at the same optical weight when a bar shows both. */
  target: (c, d) => (
    <>
      <Circle cx={16} cy={16} r={11.6} fill={c} />
      <Circle cx={16} cy={16} r={8.1} fill={d} />
      <Circle cx={16} cy={16} r={4.7} fill={c} />
      <Circle cx={16} cy={16} r={1.9} fill={d} />
    </>
  ),

  /** Fleet — a box truck. Side-on with a stepped cab: the step is what
   *  separates it from `store`, which is also a big rounded rectangle. */
  truck: (c, d) => (
    <>
      <Rect x={2.6} y={8.4} width={16} height={12.4} rx={2} fill={c} />
      <Path d="M18.6 12.4 H24.4 L29.4 17.2 V20.8 H18.6 Z" fill={c} />
      <Rect x={5.4} y={11.4} width={10.4} height={2.2} rx={1.1} fill={d} />
      <Circle cx={9} cy={23.4} r={3.6} fill={c} />
      <Circle cx={9} cy={23.4} r={1.5} fill={d} />
      <Circle cx={23.6} cy={23.4} r={3.6} fill={c} />
      <Circle cx={23.6} cy={23.4} r={1.5} fill={d} />
    </>
  ),

  /**
   * Road fleet — a car, side-on.
   *
   * Separated from `truck` by its SHAPE, not its size: a swept greenhouse over a
   * low body, where the truck is two stacked boxes with a step. Both wear the
   * same wheels on purpose — that is the shared "this is a road vehicle" note,
   * and the roofline is what tells them apart at 20px.
   */
  car: (c, d) => (
    <>
      <Path d="M4 20.4 V16.6 L8.6 10.4 Q9.4 9.4 10.8 9.4 H21.2 Q22.6 9.4 23.4 10.4 L28 16.6 V20.4 Z" fill={c} />
      <Path d="M10.6 12 H15.2 V16.2 H7.6 Z" fill={d} />
      <Path d="M16.8 12 H20.8 L23.8 16.2 H16.8 Z" fill={d} />
      <Circle cx={9.6} cy={21.4} r={3.8} fill={c} />
      <Circle cx={9.6} cy={21.4} r={1.6} fill={d} />
      <Circle cx={22.4} cy={21.4} r={3.8} fill={c} />
      <Circle cx={22.4} cy={21.4} r={1.6} fill={d} />
    </>
  ),

  /**
   * Delivery fleet — a panel van.
   *
   * One unbroken box with a sloped nose, sitting between `car` (swept roof) and
   * `truck` (separate cab and trailer). The single side window at the front is
   * what stops it reading as a plain rounded rectangle on wheels.
   */
  van: (c, d) => (
    <>
      <Path d="M3.4 20.6 V9.6 Q3.4 8.2 4.8 8.2 H20.4 Q21.6 8.2 22.4 9 L28.2 15.4 Q28.8 16 28.8 16.8 V20.6 Z" fill={c} />
      <Path d="M20.4 11 H21.8 L25.6 15.2 H20.4 Z" fill={d} />
      <Rect x={6.4} y={11} width={11} height={4.2} rx={1.2} fill={d} />
      <Circle cx={10} cy={21.4} r={3.6} fill={c} />
      <Circle cx={10} cy={21.4} r={1.5} fill={d} />
      <Circle cx={23} cy={21.4} r={3.6} fill={c} />
      <Circle cx={23} cy={21.4} r={1.5} fill={d} />
    </>
  ),

  /**
   * Rail fleet — a locomotive head-on.
   *
   * Head-on rather than side-on: a side-on train at 20px is a long rectangle,
   * which is what every other vehicle here already is. From the front it is a
   * tall rounded body with a windscreen band and two rail sleepers under it —
   * a silhouette nothing else in the set shares.
   */
  train: (c, d) => (
    <>
      <Path d="M7.4 25.4 V10.2 Q7.4 3.6 16 3.6 Q24.6 3.6 24.6 10.2 V25.4 Z" fill={c} />
      <Rect x={10.2} y={8.6} width={11.6} height={6} rx={1.8} fill={d} />
      <Rect x={10.2} y={17} width={4.4} height={4} rx={1.4} fill={d} />
      <Rect x={17.4} y={17} width={4.4} height={4} rx={1.4} fill={d} />
      <Rect x={4} y={26.4} width={24} height={2.4} rx={1.2} fill={c} />
    </>
  ),

  /**
   * Sea fleet — a ship's hull with a funnel.
   *
   * The hull is a flat-bottomed trapezoid with a waterline notch under it, not a
   * crescent: a crescent hull is a banana at this size. The single funnel and
   * the bridge block are what make it a working ship rather than a boat.
   */
  ship: (c, d) => (
    <>
      <Rect x={12.4} y={5} width={5} height={7.6} rx={1.4} fill={c} />
      <Rect x={13.6} y={6.6} width={2.6} height={2.4} rx={0.9} fill={d} />
      <Rect x={7.2} y={12.2} width={17.6} height={5.6} rx={1.6} fill={c} />
      <Rect x={9.6} y={14} width={3.4} height={2.4} rx={0.9} fill={d} />
      <Rect x={15} y={14} width={3.4} height={2.4} rx={0.9} fill={d} />
      <Path d="M3 18.6 H29 L25.4 25.6 Q24.8 26.8 23.4 26.8 H8.6 Q7.2 26.8 6.6 25.6 Z" fill={c} />
      <Rect x={7.6} y={20.4} width={16.8} height={2} rx={1} fill={d} />
    </>
  ),

  /** Crime training — a dumbbell. Two plates a side, not one: a single plate
   *  each end reads as a bone. */
  dumbbell: (c, d) => (
    <>
      <Rect x={9} y={14.4} width={14} height={3.2} rx={1.6} fill={c} />
      <Rect x={2.8} y={9.6} width={4.8} height={12.8} rx={1.9} fill={c} />
      <Rect x={24.4} y={9.6} width={4.8} height={12.8} rx={1.9} fill={c} />
      <Rect x={7.4} y={11.8} width={3.6} height={8.4} rx={1.5} fill={c} />
      <Rect x={21} y={11.8} width={3.6} height={8.4} rx={1.5} fill={c} />
      <Rect x={8.2} y={14.6} width={2} height={2.8} rx={1} fill={d} />
      <Rect x={21.8} y={14.6} width={2} height={2.8} rx={1} fill={d} />
    </>
  ),

  /** Upgrades — a double chevron, NOT a wrench. A wrench needs a jaw, a shaft
   *  and a head to be legible, and all three are sub-pixel at 15px; two thick
   *  strokes survive any size and already mean "level this up" everywhere. */
  upgrade: (c) => (
    <>
      <Path
        d="M6.4 17.4 L16 8.2 L25.6 17.4"
        fill="none" stroke={c} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round"
      />
      <Path
        d="M6.4 25.6 L16 16.4 L25.6 25.6"
        fill="none" stroke={c} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round"
      />
    </>
  ),

  /** Routes — a map pin. `globe` already carries "regions"; a pin is the
   *  destination, which is what a route actually is. */
  pin: (c, d) => (
    <>
      <Path
        d="M16 4 A8.8 8.8 0 0 1 24.8 12.8 C24.8 19 16 27.4 16 27.4 S7.2 19 7.2 12.8 A8.8 8.8 0 0 1 16 4 Z"
        fill={c}
      />
      <Circle cx={16} cy={12.8} r={3.6} fill={d} />
    </>
  ),

  // ── Avatar identities ─────────────────────────────────────────────────────
  // Six glyphs that sit in a 3×2 PICKER GRID and are chosen between — the
  // textbook case for vector over bitmap. The six PNGs they replace ran
  // through `createImageGameIcon`, which fits each source image with
  // `resizeMode: contain`, so their on-screen weight was set by each file's own
  // aspect ratio; and it ignores `color` outright, so the `#FFFFFF` the picker
  // passed never applied.
  //
  // They are SYMBOLS, not portraits. A face rendered at 24px is three dark
  // smudges — what survives at that size is a silhouette, so each identity gets
  // the one object that names it. No two share an outline.

  /** The Don — a fedora. Brim first so the crown sits ON it, band last so it
   *  reads as wrapping the hat rather than as a stripe behind it. */
  fedora: (c, d) => (
    <>
      <Ellipse cx={16} cy={20.4} rx={13.6} ry={4.4} fill={c} />
      <Path d="M9.4 19.2 C9.4 9.8 12.4 6.2 16 6.2 C19.6 6.2 22.6 9.8 22.6 19.2 Z" fill={c} />
      <Rect x={9.4} y={16.2} width={13.2} height={2.9} fill={d} />
    </>
  ),

  /** The Wolf — an angular head. Straight edges throughout: a curved muzzle
   *  reads as a dog, and the whole point of this one is the predator. */
  wolf: (c, d) => (
    <>
      <Polygon points="6.6,3.8 13,10.6 6.6,13.6" fill={c} />
      <Polygon points="25.4,3.8 19,10.6 25.4,13.6" fill={c} />
      <Polygon points="7.2,10.6 24.8,10.6 22.6,21.4 16,27.2 9.4,21.4" fill={c} />
      <Circle cx={12.4} cy={15} r={1.9} fill={d} />
      <Circle cx={19.6} cy={15} r={1.9} fill={d} />
      <Polygon points="16,20.4 13.4,23.6 18.6,23.6" fill={d} />
    </>
  ),

  /** The Mogul — a briefcase. */
  briefcase: (c, d) => (
    <>
      <Rect x={11.4} y={5} width={9.2} height={5.2} rx={1.8} fill={c} />
      <Rect x={13.8} y={7.2} width={4.4} height={3} rx={1.2} fill={d} />
      <Rect x={2.8} y={9.6} width={26.4} height={17.4} rx={2.8} fill={c} />
      <Rect x={2.8} y={16} width={26.4} height={3} fill={d} />
      <Rect x={13.6} y={14.4} width={4.8} height={6.2} rx={1.4} fill={d} />
    </>
  ),

  /** The Phantom — a domino mask. Distinct from `spy`, which is a hat over a
   *  whole head; this is the mask alone. */
  mask: (c, d) => (
    <>
      <Path d="M4 10.4 Q16 6.6 28 10.4 Q28 22.4 16 26.4 Q4 22.4 4 10.4 Z" fill={c} />
      <Ellipse cx={11} cy={15.2} rx={3.4} ry={2.6} fill={d} />
      <Ellipse cx={21} cy={15.2} rx={3.4} ry={2.6} fill={d} />
    </>
  ),

  /** The Fixer — a key. Bow sized to carry the glyph's width; a key drawn to
   *  scale is a thin vertical line and reads as much smaller than its
   *  neighbours in the grid. */
  key: (c, d) => (
    <>
      <Circle cx={16} cy={10.2} r={7.2} fill={c} />
      <Circle cx={16} cy={10.2} r={2.9} fill={d} />
      <Rect x={14.2} y={15.4} width={3.6} height={12} rx={1.2} fill={c} />
      <Rect x={17.8} y={19} width={4.8} height={2.8} rx={1.2} fill={c} />
      <Rect x={17.8} y={23.2} width={3.6} height={2.8} rx={1.2} fill={c} />
    </>
  ),

  /** The Commander — a medal. Deliberately NOT chevrons: `upgrade` is already
   *  a stacked chevron pair and rank stripes would be the same silhouette with
   *  a different count, which is not a difference you can see at 24px. */
  medal: (c, d) => (
    <>
      <Polygon points="9.4,3.4 15,3.4 18.6,12.6 13,12.6" fill={c} />
      <Polygon points="22.6,3.4 17,3.4 13.4,12.6 19,12.6" fill={c} />
      <Circle cx={16} cy={19.8} r={7.8} fill={c} />
      <Circle cx={16} cy={19.8} r={4.4} fill={d} />
    </>
  ),

  // ── Crime: stats and crew roles ───────────────────────────────────────────
  // Both sets are read COMPARATIVELY — four stats side by side in the header,
  // six roles down the crew list — and both were bitmaps or emoji.
  //
  // The two stats NOT authored here are deliberate: `theme/icons.ts` has always
  // mapped agility→bolt and (via the crime screen) strength→dumbbell, and the
  // player has been reading those for the whole game. Where the app already has
  // a symbol for a concept, matching it beats inventing a second one — so
  // agility reuses `bolt`, and `mixed` reuses `star`.

  /** Strength. A fist rather than `dumbbell`, which now means "training" on the
   *  Crime tab bar — the STAT and the ACTIVITY need separate symbols or the
   *  strength courses in the training list are indistinguishable from the list
   *  itself. */
  fist: (c, d) => (
    <>
      <Rect x={6.4} y={10.4} width={19.2} height={15.6} rx={4.4} fill={c} />
      <Circle cx={10.2} cy={10.8} r={3.1} fill={c} />
      <Circle cx={16} cy={9.8} r={3.3} fill={c} />
      <Circle cx={21.8} cy={10.8} r={3.1} fill={c} />
      <Rect x={3.6} y={14.2} width={4.8} height={7} rx={2.4} fill={c} />
      <Rect x={9} y={16.6} width={14} height={2} rx={1} fill={d} />
    </>
  ),

  /** IQ — two lobes split by a fissure. The fissure is what stops it reading as
   *  a cloud; without it, a two-bump outline is exactly a cloud. */
  brain: (c, d) => (
    <>
      <Path d="M15 5.2 C10 4.4 5.4 7.6 5.4 12 C3.2 13.6 3.2 17.6 5.6 19 C5.6 23.4 9.4 26.6 15 25.8 Z" fill={c} />
      <Path d="M17 5.2 C22 4.4 26.6 7.6 26.6 12 C28.8 13.6 28.8 17.6 26.4 19 C26.4 23.4 22.6 26.6 17 25.8 Z" fill={c} />
      <Rect x={15.1} y={5} width={1.8} height={21} fill={d} />
    </>
  ),

  /** Charisma — a speech bubble, matching the `comment-dots` this stat has
   *  always used. */
  speech: (c, d) => (
    <>
      <Rect x={3} y={5.6} width={26} height={17.4} rx={4.6} fill={c} />
      <Polygon points="9.6,21.8 17.4,21.8 11.6,27.4" fill={c} />
      <Circle cx={10.6} cy={14.3} r={2.1} fill={d} />
      <Circle cx={16} cy={14.3} r={2.1} fill={d} />
      <Circle cx={21.4} cy={14.3} r={2.1} fill={d} />
    </>
  ),

  /** Crew: the lookout. */
  eye: (c, d) => (
    <>
      <Path d="M2.6 16 C7 9.4 11.4 6.6 16 6.6 C20.6 6.6 25 9.4 29.4 16 C25 22.6 20.6 25.4 16 25.4 C11.4 25.4 7 22.6 2.6 16 Z" fill={c} />
      <Circle cx={16} cy={16} r={5.4} fill={d} />
    </>
  ),

  /** Crew: the hacker. A prompt chevron, not a keyboard — a keyboard at 20px is
   *  a grey rectangle with noise in it. */
  terminal: (c, d) => (
    <>
      <Rect x={2.8} y={5.4} width={26.4} height={19.2} rx={3} fill={c} />
      <Rect x={11.4} y={24} width={9.2} height={3.4} rx={1.2} fill={c} />
      <Path
        d="M8 11.6 L12.4 15.2 L8 18.8"
        fill="none" stroke={d} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"
      />
      <Rect x={15} y={17.4} width={8.4} height={2.4} rx={1.2} fill={d} />
    </>
  ),

  // ── Army: the five troop classes ──────────────────────────────────────────
  // These five are the strongest case in the app for vector: they are read
  // side by side in the recruit list, in four queue bays at ~24px, and in the
  // battle-report composition rows — and they were five PNGs
  // (`icon_troop_*.png`) whose rendered weight came from their own aspect
  // ratios. Silhouettes are deliberately maximally unlike each other, because
  // at 12px in a queue bay the outline is the ONLY thing left.

  /** Enforcer — a helmet. Heavy, closed, front-line. */
  helmet: (c, d) => (
    <>
      <Path d="M5.6 20.4 V14.6 A10.4 10.4 0 0 1 26.4 14.6 V20.4 Z" fill={c} />
      <Rect x={4.6} y={19.6} width={22.8} height={4.2} rx={1.6} fill={c} />
      <Rect x={14.4} y={7.4} width={3.2} height={13} rx={1} fill={d} />
      <Rect x={7.4} y={15.4} width={5.4} height={3.4} rx={1.2} fill={d} />
      <Rect x={19.2} y={15.4} width={5.4} height={3.4} rx={1.2} fill={d} />
    </>
  ),

  /** Sharpshooter — a crosshair. An OUTLINE ring with hairs crossing beyond it,
   *  which is what separates it from `target`'s stack of filled discs. */
  crosshair: (c, d) => (
    <>
      <Circle cx={16} cy={16} r={11.6} fill={c} />
      <Circle cx={16} cy={16} r={8.4} fill={d} />
      <Rect x={14.6} y={2.8} width={2.8} height={9.6} rx={1} fill={c} />
      <Rect x={14.6} y={19.6} width={2.8} height={9.6} rx={1} fill={c} />
      <Rect x={2.8} y={14.6} width={9.6} height={2.8} rx={1} fill={c} />
      <Rect x={19.6} y={14.6} width={9.6} height={2.8} rx={1} fill={c} />
      <Circle cx={16} cy={16} r={2.4} fill={c} />
    </>
  ),

  /** Raider — a single dagger, tilted. `army` is CROSSED swords, so one blade
   *  at an angle stays distinct from it even at queue-bay size. */
  dagger: (c, d) => (
    <At x={16} y={16} rotate={38}>
      <Path d="M0 -13.6 L2.1 -9.4 V3.4 H-2.1 V-9.4 Z" fill={c} />
      <Rect x={-5} y={3.2} width={10} height={2.2} rx={1.1} fill={c} />
      <Rect x={-1.4} y={5.2} width={2.8} height={6.4} rx={1.2} fill={d} />
      <Circle cx={0} cy={12.2} r={1.5} fill={c} />
    </At>
  ),

  /** Warden — a shield. Nothing else in the set is a downward point. */
  shield: (c, d) => (
    <>
      <Path d="M16 3.4 L27.4 7 V16 C27.4 21.8 22 25.8 16 27.4 C10 25.8 4.6 21.8 4.6 16 V7 Z" fill={c} />
      <Path d="M16 7.4 L23.4 9.8 V15.8 C23.4 19.4 20 22 16 23.4 C12 22 8.6 19.4 8.6 15.8 V9.8 Z" fill={d} />
    </>
  ),

  /** Industrial — a factory. Saw-tooth roof plus two stacks; the saw-tooth is
   *  what separates it from `store` and `property`, which are both plain
   *  rectangles with holes in them. */
  factory: (c, d) => (
    <>
      <Rect x={5.4} y={4.6} width={4} height={10} rx={1.2} fill={c} />
      <Rect x={11} y={6.8} width={3.4} height={8} rx={1.2} fill={c} />
      <Path d="M3 27.4 V14.6 L10 19.4 V14.6 L17 19.4 V14.6 L24 19.4 V14.6 L29 14.6 V27.4 Z" fill={c} />
      <Rect x={6.4} y={21} width={3.6} height={6.4} rx={0.8} fill={d} />
      <Rect x={14.2} y={21} width={3.6} height={6.4} rx={0.8} fill={d} />
      <Rect x={22} y={21} width={3.6} height={6.4} rx={0.8} fill={d} />
    </>
  ),

  /** Army: the city wall — a crenellated rampart with an arched gate. Five
   *  merlons on a flat top is the one silhouette no roof glyph shares. */
  wall: (c, d) => (
    <>
      <Path d="M3 27.4 V9 H7.6 V12.4 H10.8 V9 H14.4 V12.4 H17.6 V9 H21.2 V12.4 H24.4 V9 H29 V27.4 Z" fill={c} />
      <Path d="M12.4 27.4 V21.4 A3.6 3.6 0 0 1 19.6 21.4 V27.4 Z" fill={d} />
      <Rect x={4.6} y={15.6} width={5.4} height={1.6} rx={0.6} fill={d} />
      <Rect x={22} y={15.6} width={5.4} height={1.6} rx={0.6} fill={d} />
    </>
  ),

  /** Crew: the wheelman. */
  wheel: (c, d) => (
    <>
      <Circle cx={16} cy={16} r={11.6} fill={c} />
      <Circle cx={16} cy={16} r={8.2} fill={d} />
      <Circle cx={16} cy={16} r={3.6} fill={c} />
      <At x={16} y={16} rotate={0}><Rect x={-1.3} y={-10.6} width={2.6} height={7.6} fill={c} /></At>
      <At x={16} y={16} rotate={120}><Rect x={-1.3} y={-10.6} width={2.6} height={7.6} fill={c} /></At>
      <At x={16} y={16} rotate={240}><Rect x={-1.3} y={-10.6} width={2.6} height={7.6} fill={c} /></At>
    </>
  ),
  /** Forward — the trailing mark on a "Next" button. A solid head plus a
   *  separate shaft rather than one stroked polyline: at the 18px this is used
   *  at, a stroked arrow's join goes sub-pixel and the head stops reading as a
   *  triangle. */
  arrowRight: (c) => (
    <>
      <Rect x={4.2} y={14.2} width={15} height={3.6} rx={1.8} fill={c} />
      <Path d="M17.2 8.4 L27.4 16 L17.2 23.6 Z" fill={c} />
    </>
  ),
  /** Add — an empty slot waiting to be filled. Literally `close` un-rotated,
   *  which is deliberate: the two marks are read as opposites and drawing them
   *  from the same two bars is what keeps their weight and cap radius matched
   *  at the small sizes both run at. */
  /** Construction: a hammer, handle bottom-left to head top-right. */
  hammer: (c, d) => (
    <>
      <Path d="M4.6 25 L17.6 12 L20.2 14.6 L7.2 27.6 Z" fill={c} />
      <Path d="M28.1 13.8 L23.8 18.1 L13.9 8.2 L18.2 3.9 Z" fill={c} />
      <Path d="M25.5 13.8 L23.8 15.5 L16.5 8.2 L18.2 6.5 Z" fill={d} />
    </>
  ),

  plus: (c) => (
    <>
      <Rect x={14.4} y={4.6} width={3.2} height={22.8} rx={1.6} fill={c} />
      <Rect x={4.6} y={14.4} width={22.8} height={3.2} rx={1.6} fill={c} />
    </>
  ),
  // A video, i.e. "this button plays something". The screen is the outline and
  // the triangle is the detail tone, so at 15px on a button the two separate
  // rather than merging into one filled blob the way a solid play head does.
  play: (c, d) => (
    <>
      <Rect x={3} y={5.5} width={26} height={21} rx={4.5} fill={c} />
      <Rect x={5.6} y={8.1} width={20.8} height={15.8} rx={2.6} fill={d} />
      <Path d="M13.4 11.6 L21.6 16 L13.4 20.4 Z" fill={c} />
    </>
  ),
  // An envelope, i.e. "we sent something and it is not in this app". The flap
  // is a separate V in the detail tone rather than a stroke on the body: at the
  // 20px this runs at in a banner, an outlined flap merges with the envelope
  // edge and the whole thing reads as a plain rectangle. `speech` is the
  // conversation mark and could not be reused here for the no-two-share-a-
  // silhouette rule.
  /** Food — a sheaf: three grain heads on a tied stalk bundle. */
  wheat: (c, d) => (
    <>
      <Path d="M14.6 27.4 L15.2 14 H16.8 L17.4 27.4 Z" fill={c} />
      <Ellipse cx={16} cy={8.4} rx={3} ry={5.4} fill={c} />
      <Ellipse cx={10.4} cy={12.6} rx={2.7} ry={4.8} fill={c} transform="rotate(-28 10.4 12.6)" />
      <Ellipse cx={21.6} cy={12.6} rx={2.7} ry={4.8} fill={c} transform="rotate(28 21.6 12.6)" />
      <Path d="M11.6 16.8 L15.4 20.6 M20.4 16.8 L16.6 20.6" stroke={c} strokeWidth={2} strokeLinecap="round" />
      <Rect x={12.4} y={20.4} width={7.2} height={2.4} rx={1} fill={d} />
      <Path d="M16 4.6 V12.2" stroke={d} strokeWidth={1.1} strokeLinecap="round" />
    </>
  ),
  /** Fuel — an oil drum with two hoops and a cap. */
  barrel: (c, d) => (
    <>
      <Path d="M8 6.4 Q16 3.6 24 6.4 V25.6 Q16 28.4 8 25.6 Z" fill={c} />
      <Path d="M8 12.2 Q16 14.6 24 12.2 V14.4 Q16 16.8 8 14.4 Z" fill={d} />
      <Path d="M8 19.4 Q16 21.8 24 19.4 V21.6 Q16 24 8 21.6 Z" fill={d} />
      <Rect x={18.2} y={3.8} width={3.4} height={2.4} rx={0.8} fill={d} />
    </>
  ),
  mail: (c, d) => (
    <>
      <Rect x={2.5} y={6.5} width={27} height={19} rx={3.4} fill={c} />
      <Rect x={5} y={9} width={22} height={14} rx={1.8} fill={d} />
      <Path d="M5 9.6 L16 18 L27 9.6 L27 12.4 L16 20.8 L5 12.4 Z" fill={c} />
    </>
  ),
} satisfies Record<string, GlyphFn>;

export type GlyphName = keyof typeof GLYPHS;

export interface Icon3DProps {
  name: GlyphName;
  size?: number;
  /** Any skin material. The icon's whole palette derives from it. */
  material?: MaterialName | Material;
  /** Drop the gloss sweep — for icons on an already-glossy cap. */
  flat?: boolean;
  style?: ViewStyle;
}

export function Icon3D({ name, size = 26, material = 'slate', flat = false, style }: Icon3DProps) {
  const m = resolveMaterial(material);
  const glyph = GLYPHS[name] ?? GLYPHS.home;

  // Gradient ids must be unique per instance: on web these land in the DOM's
  // single global id namespace, so a shared id would make every icon on screen
  // resolve to whichever one mounted first.
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const emblem = GLYPH_EMBLEMS[name];
  // Tiny directional/status glyphs stay vector-sharp; larger game objects use painted art.
  if (emblem && size >= 22) return <IllustratedEmblem name={emblem} size={size} style={style} />;
  const faceId = `i3f${uid}`;
  const glossId = `i3g${uid}`;

  return (
    <View style={[{ width: size, height: size }, style]} pointerEvents="none">
      <Svg width={size} height={size} viewBox={`0 0 ${VB} ${VB}`}>
        <Defs>
          {/* userSpaceOnUse, not the objectBoundingBox default: one light
              direction across the WHOLE icon. Per-shape gradients would light
              every tower of a skyline identically regardless of its height,
              which instantly reads as fake. */}
          <LinearGradient id={faceId} x1="0" y1="0" x2="0" y2={VB} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={m.face[0]} />
            <Stop offset="1" stopColor={m.face[1]} />
          </LinearGradient>
          <LinearGradient id={glossId} x1="0" y1="0" x2="0" y2={VB} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.5 + m.gloss * 0.4} />
            <Stop offset="0.42" stopColor="#FFFFFF" stopOpacity={0.1} />
            <Stop offset="0.6" stopColor="#FFFFFF" stopOpacity={0} />
          </LinearGradient>
        </Defs>

        {/* 1 — outline. Covers BOTH passes, so the extrusion gets a keyline too
            and the icon reads as one solid object rather than a face that
            happens to have a shadow behind it. The transform list scales about
            the centre; see `At` for why it's a string and not shorthand props. */}
        <G opacity={0.9} transform={`translate(${VB / 2},${VB / 2}) scale(${OUTLINE}) translate(${-VB / 2},${-VB / 2})`}>
          <G transform={`translate(0,${DEPTH})`}>{glyph(m.stroke, m.stroke)}</G>
          {glyph(m.stroke, m.stroke)}
        </G>

        {/* 2 — the hard extrusion, in the face's own hue. */}
        <G transform={`translate(0,${DEPTH})`}>{glyph(m.edge, m.edge)}</G>

        {/* 3/4 — face + inset details. Details take `edge`, so a cut-out reads
            as seeing down into the extrusion rather than as a painted-on mark. */}
        {glyph(`url(#${faceId})`, m.edge)}

        {/* 5 — gloss. Detail fill is `none` so cut-outs stay recessed. */}
        {!flat && glyph(`url(#${glossId})`, 'none')}
      </Svg>
    </View>
  );
}

export default Icon3D;
