export interface VerifiedBusinessHolding {
  kind: 'property' | 'fleet'; asset_id: string; quantity: number; level: number; revision: number;
}
export interface BusinessAuthoritySnapshot {
  owner_id: string;
  authority_version: 1;
  cutover_ready: false;
  status: 'pending_review' | 'verified'; revision: number; source_save_revision: number | null;
  cash: string; holdings: VerifiedBusinessHolding[];
}
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const integer = (value: unknown, minimum: number, maximum = Number.MAX_SAFE_INTEGER): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum && value <= maximum;

/** Fail closed: this staging contract cannot silently opt a player into a new economy. */
export function businessAuthoritySnapshot(value: unknown): BusinessAuthoritySnapshot {
  if (!object(value) || value.authority_version !== 1 || value.cutover_ready !== false
    || typeof value.owner_id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.owner_id)
    || !['pending_review','verified'].includes(String(value.status)) || !integer(value.revision,0)
    || (value.source_save_revision !== null && !integer(value.source_save_revision,0))
    || typeof value.cash !== 'string' || value.cash.length > 330 || !/^\d+(?:\.\d+)?$/.test(value.cash)
    || !Array.isArray(value.holdings) || value.holdings.length > 128) throw new Error('Business data unavailable. Please refresh.');
  const seen = new Set<string>();
  for (const holding of value.holdings) {
    if (!object(holding) || !['property','fleet'].includes(String(holding.kind))
      || typeof holding.asset_id !== 'string' || holding.asset_id.length < 1 || holding.asset_id.length > 80
      || !integer(holding.quantity,1,1000000) || !integer(holding.level,0,10000) || !integer(holding.revision,1)) {
      throw new Error('Business data unavailable. Please refresh.');
    }
    const key = holding.kind + ':' + holding.asset_id;
    if (seen.has(key)) throw new Error('Business data unavailable. Please refresh.');
    seen.add(key);
  }
  return value as unknown as BusinessAuthoritySnapshot;
}
