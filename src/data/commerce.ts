export const COMMERCE_GOODS = {
  steel: { name: 'Structural Steel', color: '#4F91D1' },
  fuel: { name: 'Synthetic Fuel', color: '#D99B31' },
  chips: { name: 'Microchips', color: '#A065BD' },
  pharma: { name: 'Pharmaceuticals', color: '#37A389' },
} as const;
export type CommerceGood = keyof typeof COMMERCE_GOODS;
export type CommerceAction = 'produce' | 'post' | 'buy' | 'cancel' | 'acquire' | 'collect' | 'fulfil';
export type CommerceApproach = 'preserve' | 'modernize';
export interface CommerceOffer {
  id: string; seller_id: string; seller_name: string; seller_code: string | null;
  good: CommerceGood; remaining: number; price: number; expires_at: string;
}
export interface CommerceVenture {
  id: string; name: string; good: CommerceGood; asking_price: number; hourly_output: number;
  integration_minutes: number; background: string; owner_id: string | null; owner_name: string | null;
  approach: CommerceApproach | null; output: number | null; integrates_at: string | null; ready: number;
}
export interface CommerceSnapshot {
  server_now: string;
  account: null | {
    owner_id: string; world_id: number; credits: number; supplies: number;
    stock: Record<CommerceGood, number>; reserved: Record<CommerceGood, number>; capacity: number;
    eligible: boolean; eligible_at: string; trained_total: number; trade_left: number;
    batch_good: CommerceGood | null; batch_qty: number; batch_due: string | null;
  };
  goods?: { id: CommerceGood; name: string; unit_cost: number; min_price: number; max_price: number; supply_value: number }[];
  offers?: CommerceOffer[]; mine?: CommerceOffer[]; total?: number; ventures?: CommerceVenture[];
  history?: { id: number; good: CommerceGood; quantity: number; price: number; side: 'buy' | 'sell'; counterparty: string; created_at: string }[];
}
export function commerceInteger(text: string, min: number, max: number): number | null {
  if (!/^\d{1,4}$/.test(text.trim())) return null;
  const n = Number(text.trim());
  return n >= min && n <= max ? n : null;
}
export function commerceBuyMax(snapshot: CommerceSnapshot, offer: CommerceOffer): number {
  const a = snapshot.account;
  if (!a || !a.eligible || a.owner_id === offer.seller_id || !Number.isFinite(offer.price) || offer.price <= 0) return 0;
  return Math.max(0, Math.min(offer.remaining, a.trade_left, Math.floor(a.credits / offer.price), a.capacity - a.stock[offer.good] - a.reserved[offer.good]));
}
export function acquisitionTerms(venture: CommerceVenture, approach: CommerceApproach) {
  return { cost: venture.asking_price + (approach === 'modernize' ? 900 : 0),
    minutes: venture.integration_minutes + (approach === 'modernize' ? 30 : 0),
    output: venture.hourly_output + (approach === 'modernize' ? 2 : 0) };
}
