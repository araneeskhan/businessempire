import { mainOrder, sideOrders } from './bossOrders';
import { HQ_LEVELS, HQ_MAX_LEVEL, emptyHQSnapshot } from './empireHQ';

const money = (n: number) => `$${n}`;

describe("Boss's Orders", () => {
  it('a brand-new player is told exactly one thing, with a destination', () => {
    const order = mainOrder(1, emptyHQSnapshot(), 0, money);
    expect(order).toMatchObject({ kind: 'requirement', message: 'Own {{v1}} properties', values: { v1: '3' },
      destination: { tab: 'Empire', focus: 'properties' } });
  });

  it('walks requirements in authored order, then cash, then the upgrade itself', () => {
    const snap = { ...emptyHQSnapshot(), properties: 3 };
    expect(mainOrder(1, snap, 0, money).message).toBe('Reach {{v1}} net worth');
    snap.netWorth = 5_000;
    expect(mainOrder(1, snap, 10, money)).toMatchObject({ kind: 'save', values: { v1: '$500' } });
    expect(mainOrder(1, snap, 500, money)).toMatchObject({ kind: 'upgrade', values: { v1: HQ_LEVELS[1].title } });
  });

  it('never runs out of things to say', () => {
    expect(mainOrder(HQ_MAX_LEVEL, emptyHQSnapshot(), 0, money).kind).toBe('complete');
  });

  it('side orders are the OTHER open requirements, never the pinned one', () => {
    const main = mainOrder(2, emptyHQSnapshot(), 0, money);
    const side = sideOrders(2, emptyHQSnapshot(), 0, money);
    expect(side.length).toBeGreaterThan(0);
    expect(side.map(o => o.message)).not.toContain(main.message);
  });

  it('every requirement on the ladder has copy and a fraction in [0,1]', () => {
    for (const def of HQ_LEVELS) {
      const order = mainOrder(Math.max(1, def.level - 1), emptyHQSnapshot(), 0, money);
      expect(order.message.length).toBeGreaterThan(0);
      expect(order.fraction).toBeGreaterThanOrEqual(0);
      expect(order.fraction).toBeLessThanOrEqual(1);
    }
  });

  it('a Vale requirement names his CURRENT objective and where to work on it', () => {
    // HQ 5 → 6 needs Vale chapter 2; give every other requirement so Vale is the open one.
    const snap = { ...emptyHQSnapshot(), netWorth: 1e9, battlesWon: 99, valeChapter: 1 };
    const vale = { chapter: 1, label: 'Own 25 properties', kind: 'properties' as const, current: 12, target: 25, met: false };
    expect(mainOrder(5, snap, 0, money, vale)).toMatchObject({ message: 'Vale, chapter {{v1}}: {{v2}}',
      values: { v1: 1, v2: 'Own 25 properties' }, current: 12, target: 25, destination: { tab: 'Empire', focus: 'properties' } });
    expect(mainOrder(5, snap, 0, money, { ...vale, met: true, current: 25 })).toMatchObject({ destination: { tab: 'Dashboard' } });
  });
});
