/**
 * Where everything on the city map goes. Pure, store-free and React-free so the
 * one rule that matters — nothing overlaps at any phone size — is a unit test
 * (cityPlan.test.ts), not something checked by eye.
 *
 *   ring  → Empire HQ in the middle, six plots on an ellipse around it.
 *   grid  → short or narrow screens: HQ in the middle, three plots above and
 *           three below, the landmarks in a column on the right edge. Used
 *           only when no ring size fits.
 *
 * In the ring the four landmarks sit in the corners; the builder chip has a strip above
 * the map, so the HUD (header above, rail on the left, function bar and task
 * card below) is always outside the area this lays out.
 */
export const CITY_PLOT_COUNT = 6;
/** Height reserved for a building's name tag and timer under its art. */
export const LABEL_H = 22;
/** Height of the builder chip strip above the map. */
export const BADGE_H = 26;
const GAP = 6;
/** Name tags are at least this wide; the narrower width is tried only when the wider cannot fit. */
const LABEL_WIDTHS = [84, 64] as const;

export interface CityInsets { top: number; bottom: number; left: number }
export interface Point { x: number; y: number }
export interface CityPlan {
  mode: 'ring' | 'grid';
  /** Plot art size; the HQ is `hq` and the landmarks `mark`. */
  size: number; hq: number; mark: number;
  cx: number; cy: number; rx: number; ry: number;
  spots: Point[];
  corners: { tl: Point; tr: Point; bl: Point; br: Point };
  /** Centre of the builder chip. */
  badge: Point;
  /** Minimum name-tag width this plan reserved (hit areas use it too). */
  labelW: number;
  /** True when nothing overlaps and everything is inside the map area. */
  fits: boolean;
}
interface Rect { l: number; t: number; r: number; b: number }

const rectFor = (p: Point, size: number, lw: number): Rect => {
  const w = Math.max(size, lw);
  return { l: p.x - w / 2, t: p.y - size / 2, r: p.x + w / 2, b: p.y + size / 2 + LABEL_H };
};
const overlaps = (a: Rect, b: Rect) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

function frame(width: number, height: number, ins: CityInsets) {
  const top = ins.top + BADGE_H + GAP, bottom = height - ins.bottom - GAP;
  const left = ins.left, right = width - 8;
  return { top, bottom, left, right, areaH: bottom - top, usableW: right - left };
}

function corners(f: ReturnType<typeof frame>, mark: number, lw: number) {
  const xL = f.left + Math.max(mark, lw) / 2, xR = f.right - Math.max(mark, lw) / 2;
  const yT = f.top + mark / 2, yB = f.bottom - mark / 2 - LABEL_H;
  return { tl: { x: xL, y: yT }, tr: { x: xR, y: yT }, bl: { x: xL, y: yB }, br: { x: xR, y: yB } };
}

function ring(width: number, height: number, ins: CityInsets, size: number, lw: number): Omit<CityPlan, 'fits'> {
  const f = frame(width, height, ins);
  const hq = size * 1.4, mark = Math.round(size * 0.74);
  const cx = f.left + f.usableW / 2, cy = f.top + (f.areaH - LABEL_H) / 2;
  const rx = Math.max(size * 1.05, Math.min(f.usableW / 2 - Math.max(size, lw) / 2, size * 1.9));
  // The top and bottom plots must clear the HQ and its name tag.
  const clearHQ = hq / 2 + LABEL_H + GAP + size / 2;
  const ry = Math.max(clearHQ, Math.min((f.areaH - LABEL_H) / 2 - size / 2, size * 1.6));
  const spots = Array.from({ length: CITY_PLOT_COUNT }, (_, i) => {
    const angle = (-90 + 60 * i) * Math.PI / 180;
    return { x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) };
  });
  return { mode: 'ring', size, hq, mark, cx, cy, rx, ry, spots, labelW: lw, corners: corners(f, mark, lw), badge: { x: cx, y: ins.top + BADGE_H / 2 + 2 } };
}

function grid(width: number, height: number, ins: CityInsets, size: number, lw: number): Omit<CityPlan, 'fits'> {
  const f = frame(width, height, ins);
  const hq = size * 1.3;
  // The landmarks leave the corners and stand in one column on the right edge,
  // so the three plot columns keep the full width beside it.
  const markCol = lw;
  const mark = Math.max(28, Math.min(Math.round(size * 0.8), Math.floor(f.areaH / 4 - LABEL_H - GAP)));
  const cx = f.left + (f.usableW - markCol) / 2, cy = f.top + (f.areaH - LABEL_H) / 2;
  const col = Math.max(size, lw) + GAP;
  const dy = hq / 2 + LABEL_H + GAP + size / 2;
  const spots = Array.from({ length: CITY_PLOT_COUNT }, (_, i) => ({
    x: cx + ((i % 3) - 1) * col,
    y: i < 3 ? cy - dy : cy + dy,
  }));
  const x = f.right - lw / 2, step = f.areaH / 4;
  const at = (i: number) => ({ x, y: f.top + step * i + (step - LABEL_H) / 2 });
  return { mode: 'grid', size, hq, mark, cx, cy, rx: col, ry: dy, spots, labelW: lw,
    corners: { tl: at(0), tr: at(1), bl: at(2), br: at(3) }, badge: { x: f.left + f.usableW / 2, y: ins.top + BADGE_H / 2 + 2 } };
}

/** Every rect on the map, for the collision check. */
function rects(plan: Omit<CityPlan, 'fits'>, withLandmarks: boolean): Rect[] {
  const lw = plan.labelW;
  const out = [rectFor({ x: plan.cx, y: plan.cy }, plan.hq, lw), ...plan.spots.map(p => rectFor(p, plan.size, lw))];
  if (withLandmarks) out.push(...Object.values(plan.corners).map(p => rectFor(p, plan.mark, lw)));
  return out;
}

export function planFits(plan: Omit<CityPlan, 'fits'>, width: number, height: number, ins: CityInsets, withLandmarks: boolean): boolean {
  const f = frame(width, height, ins);
  const all = rects(plan, withLandmarks);
  const inside = all.every(r => r.l >= f.left - 0.5 && r.r <= f.right + 0.5 && r.t >= f.top - 0.5 && r.b <= f.bottom + 0.5);
  if (!inside) return false;
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (overlaps(all[i], all[j])) return false;
  return true;
}

/**
 * The largest layout that fits: the ring first (shrinking 8% at a time), then
 * the grid. Returns the smallest grid tried, with `fits: false`, when even that
 * does not fit (a split-screen window), so the map still draws.
 */
export function layoutCity(width: number, height: number, ins: CityInsets, withLandmarks = true): CityPlan {
  const f = frame(width, height, ins);
  const start = Math.max(40, Math.min(118, Math.min(f.usableW, f.areaH) * 0.25));
  let last: Omit<CityPlan, 'fits'> | null = null;
  for (const lw of LABEL_WIDTHS) {
    for (let size = start, i = 0; i < 6 && size >= 56; i++, size *= 0.92) {
      const plan = ring(width, height, ins, size, lw);
      if (planFits(plan, width, height, ins, withLandmarks)) return { ...plan, fits: true };
    }
    for (let size = Math.min(start, 90); size >= 34; size *= 0.92) {
      last = grid(width, height, ins, size, lw);
      if (planFits(last, width, height, ins, withLandmarks)) return { ...last, fits: true };
    }
  }
  return { ...(last ?? grid(width, height, ins, 34, LABEL_WIDTHS[LABEL_WIDTHS.length - 1])), fits: false };
}
