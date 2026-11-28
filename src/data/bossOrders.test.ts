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
});
