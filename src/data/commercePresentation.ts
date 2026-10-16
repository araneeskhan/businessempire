import { COMMERCE_GOODS, acquisitionTerms, commerceInteger, type CommerceApproach, type CommerceGood, type CommerceOffer, type CommerceSnapshot, type CommerceVenture } from './commerce';

type Account = NonNullable<CommerceSnapshot['account']>;

export function commerceWait(until: string, now: number): string {
  const remaining = Date.parse(until) - now;
  if (!Number.isFinite(remaining)) return 'Awaiting server update';
  if (remaining <= 0) return 'Ready for server update';
  const minutes = Math.ceil(remaining / 60_000);
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60}m` : ''}` : `${minutes}m`;
}

export function commerceUnlock(account: Account, now: number) {
  const timeReady = Date.parse(account.eligible_at) <= now;
  return { timeReady, troopsReady: account.trained_total >= 20, wait: commerceWait(account.eligible_at, now),
    settling: !account.eligible && timeReady && account.trained_total >= 20 };
}

export function offerBlock(snapshot: CommerceSnapshot, offer: CommerceOffer, now: number): string | null {
  const a = snapshot.account;
  if (!a) return 'Shared-world account unavailable';
  if (offer.seller_id === a.owner_id) return 'Your own offer';
  if (!a.eligible) return 'Trading requirements not complete';
  if (Date.parse(offer.expires_at) <= now || offer.remaining <= 0) return 'Offer expired or sold out';
  if (a.trade_left <= 0) return 'Daily trading allowance used';
  if (a.credits < offer.price) return 'Not enough world credits';
  if (a.capacity - a.stock[offer.good] - a.reserved[offer.good] <= 0) return 'Storage full for this good';
  return null;
}

export function sellQuote(snapshot: CommerceSnapshot, good: CommerceGood, quantity: string, price: string) {
  const a = snapshot.account, rule = snapshot.goods?.find(g => g.id === good);
  const qty = commerceInteger(quantity, 1, 200), unitPrice = rule ? commerceInteger(price, rule.min_price, rule.max_price) : null;
  const reason = !a ? 'Shared-world account unavailable' : !a.eligible ? 'Trading requirements not complete'
    : !rule ? 'Price limits unavailable. Refresh the exchange.' : !qty ? 'Enter a whole quantity from 1 to 200'
    : !unitPrice ? `Price must be ${rule.min_price}-${rule.max_price} credits per unit`
    : qty > a.stock[good] ? `Only ${a.stock[good]} ${COMMERCE_GOODS[good].name} available`
    : (snapshot.mine?.length ?? 0) >= 10 ? 'Withdraw an offer first. Maximum 10 open offers.' : null;
  return { qty, unitPrice, total: (qty ?? 0) * (unitPrice ?? 0), reason };
}

export function productionBlock(snapshot: CommerceSnapshot, good: CommerceGood, batch: number): string | null {
  const a = snapshot.account, rule = snapshot.goods?.find(g => g.id === good);
  if (!a || !rule) return 'Production quote unavailable';
  if (a.batch_good) return 'One production batch is already running';
  if (![10, 50, 100].includes(batch)) return 'Choose a batch of 10, 50 or 100';
  if (a.stock[good] + a.reserved[good] + batch > a.capacity) return 'Not enough storage for this batch';
  if (a.credits < rule.unit_cost * batch) return `Need ${(rule.unit_cost * batch - a.credits).toLocaleString()} more world credits`;
  return null;
}

export function acquisitionBlock(snapshot: CommerceSnapshot, venture: CommerceVenture, approach: CommerceApproach): string | null {
  const a = snapshot.account;
  if (!a) return 'Shared-world account unavailable';
  if (venture.owner_id) return 'Company already acquired';
  if (!a.eligible) return 'Trading requirements not complete';
  if ((snapshot.ventures?.filter(v => v.owner_id === a.owner_id).length ?? 0) >= 2) return 'Your estate already owns 2 companies';
  const shortfall = acquisitionTerms(venture, approach).cost - a.credits;
  return shortfall > 0 ? `Need ${shortfall.toLocaleString()} more world credits` : null;
}
