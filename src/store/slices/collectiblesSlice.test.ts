import { useGameStore } from '../gameStore';
import { D } from '../../lib/num';
import { COLLECTIBLES_CATALOG, isAwardOnly } from '../../data/collectibles';

const store = () => useGameStore.getState();
const trophies = Object.values(COLLECTIBLES_CATALOG).filter(def => def.category === 'trophy').map(def => def.id);

beforeEach(() => {
  useGameStore.setState({ money: D(1e15), ownedCollectibles: {}, activeVipAuction: null, lastVipAuctionEnd: 0 });
});

it('marks every season trophy (and anything without a price) as award-only', () => {
  expect(trophies.length).toBeGreaterThan(0);
  for (const id of trophies) expect(isAwardOnly(COLLECTIBLES_CATALOG[id])).toBe(true);
  const priced = Object.values(COLLECTIBLES_CATALOG).filter(def => def.category !== 'trophy');
  expect(priced.length).toBeGreaterThan(0);
  for (const def of priced) expect(isAwardOnly(def)).toBe(false);
  expect(isAwardOnly({ category: 'fine_art', baseCost: 0 })).toBe(true);
});

it('never sells a season trophy through the brokerage, even for $0', () => {
  for (const id of trophies) {
    expect(store().buyCollectibleDirect(id).success).toBe(false);
    expect(store().ownedCollectibles[id]).toBeUndefined();
  }
});

it('never opens a VIP auction for a season trophy', () => {
  for (let i = 0; i < 60; i++) {
    useGameStore.setState({ activeVipAuction: null, lastVipAuctionEnd: 0 });
    store().startVipAuction();
    const lot = store().activeVipAuction;
    if (lot) expect(trophies).not.toContain(lot.collectibleId);
  }
  // asking for one by name falls back to a priced lot
  useGameStore.setState({ activeVipAuction: null, lastVipAuctionEnd: 0 });
  store().startVipAuction(trophies[0]);
  expect(trophies).not.toContain(store().activeVipAuction?.collectibleId);
});

it('withdraws a trophy lot an older build opened, and refuses bids on it', () => {
  const now = Date.now();
  useGameStore.setState({ activeVipAuction: { id: 'old', collectibleId: trophies[0], startBid: 0, currentBid: 0, playerBid: 0,
    bidLeader: 'npc', leadBidderName: 'Rival', npcMaxBid: 0, endsAt: now + 60_000, bidLog: [] }, lastVipAuctionEnd: now });
  expect(store().placeVipBid(1).success).toBe(false);
  store().tickVipAuction();
  expect(store().activeVipAuction).toBeNull();
  expect(store().ownedCollectibles[trophies[0]]).toBeUndefined();
});
