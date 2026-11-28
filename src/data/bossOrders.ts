/**
 * Boss's Orders — ONE pinned objective, always.
 *
 * The root complaint was "the player doesn't know what to do". The answer is
 * not another panel listing everything; it is a single order derived from the
 * HQ spine: the first unfinished requirement of the next HQ level, then the
 * upgrade itself. Finishing an order always leads to the next one, and the
 * order names the screen that acts on it.
 *
 * Pure and store-free (bossOrders.test.ts). Text is English source copy routed
 * through the app's translator at render time; money is formatted by the
 * caller so this module never imports the theme layer.
 */
import {
  HQ_MAX_LEVEL, METRIC_DESTINATION, METRIC_SIDE, hqProgress,
  type HQDestination, type HQMetric, type HQRequirement, type HQSide, type HQSnapshot,
} from './empireHQ';

export type OrderKind = 'requirement' | 'upgrade' | 'save' | 'complete';

export interface BossOrder {
  kind: OrderKind;
  /** English source text with {{v1}} placeholders, plus its values. */
  message: string;
  values: Record<string, string | number>;
  current: number;
  target: number;
  fraction: number;
  side: HQSide | 'hq';
  destination: HQDestination | null;
}

type Money = (n: number) => string;

const COUNT = (n: number) => Math.floor(n).toLocaleString('en-US');

/** "Own {{v1}} properties" and friends — one sentence per metric, exhaustive. */
const REQUIREMENT_COPY: Record<HQMetric, (target: number, money: Money) => [string, Record<string, string | number>]> = {
  properties: t => ['Own {{v1}} properties', { v1: COUNT(t) }],
  propertyTypes: t => ['Own {{v1}} different property types', { v1: COUNT(t) }],
  netWorth: (t, m) => ['Reach {{v1}} net worth', { v1: m(t) }],
  fleet: t => [t === 1 ? 'Buy your first vehicle' : 'Own {{v1}} vehicles', { v1: COUNT(t) }],
  troops: t => ['Train {{v1}} troops', { v1: COUNT(t) }],
  battlesWon: t => [t === 1 ? 'Win your first battle' : 'Win {{v1}} battles', { v1: COUNT(t) }],
  districts: t => [t === 1 ? 'Take control of a district' : 'Control {{v1}} districts', { v1: COUNT(t) }],
  valeChapter: t => [t >= 7 ? 'Defeat Cassian Vale' : 'Reach chapter {{v1}} against Vale', { v1: COUNT(t) }],
};

export function requirementMessage(req: HQRequirement, money: Money) {
  const [message, values] = REQUIREMENT_COPY[req.metric](req.target, money);
  return { message, values };
}

/** The pinned order. Requirements first (in authored order), then cash, then the upgrade. */
export function mainOrder(level: number, snap: HQSnapshot, cash: number, money: Money): BossOrder {
  const p = hqProgress(level, snap, cash);
  if (!p.next || level >= HQ_MAX_LEVEL) {
    return { kind: 'complete', message: 'Your empire is at the top. Prestige to build it again, stronger.',
      values: {}, current: 1, target: 1, fraction: 1, side: 'hq', destination: { tab: 'HQ' } };
  }
  const open = p.requirements.find(r => !r.met);
  if (open) {
    const { message, values } = requirementMessage(open, money);
    return { kind: 'requirement', message, values, current: open.current, target: open.target,
      fraction: open.fraction, side: METRIC_SIDE[open.metric], destination: METRIC_DESTINATION[open.metric] };
  }
  if (!p.affordable) {
    return { kind: 'save', message: 'Save {{v1}} to upgrade your HQ', values: { v1: money(p.next.cost) },
      current: Math.max(0, cash), target: p.next.cost, fraction: Math.min(1, Math.max(0, cash) / p.next.cost),
      side: 'hq', destination: null };
  }
  return { kind: 'upgrade', message: 'Upgrade your HQ to {{v1}}', values: { v1: p.next.title },
    current: 1, target: 1, fraction: 1, side: 'hq', destination: null };
}

/** Up to `limit` other open requirements, so the player can see the whole next step. */
export function sideOrders(level: number, snap: HQSnapshot, cash: number, money: Money, limit = 2): BossOrder[] {
  const p = hqProgress(level, snap, cash);
  return p.requirements.filter(r => !r.met).slice(1, 1 + limit).map(r => {
    const { message, values } = requirementMessage(r, money);
    return { kind: 'requirement' as const, message, values, current: r.current, target: r.target,
      fraction: r.fraction, side: METRIC_SIDE[r.metric], destination: METRIC_DESTINATION[r.metric] };
  });
}
