const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const finite = (value: unknown) => typeof value === 'number' && Number.isFinite(value);

/** Fail closed on irreparable entities; never turn a corrupt empire into an empty one. */
export function validateSaveRecords(state: Record<string, unknown>, arrayFields: readonly string[]) {
  const invalid = (field: string): never => { throw new Error(`Saved ${field} data is invalid. The original save has not been removed.`); };
  for (const field of arrayFields) {
    if ((state[field] as unknown[]).some(value => value == null || typeof value === 'number' && !Number.isFinite(value))) invalid(field);
  }
  const maps: Record<string, string[]> = {
    ownedProperties: ['count', 'upgradeLevel', 'upgradeCost', 'nextCost'],
    ownedSubBusinesses: ['level'], ownedFleets: ['count', 'level'],
    ownedHeroes: ['level'], facilities: ['level'],
    shortHoldings: ['shares', 'entryPrice', 'collateral'],
  };
  for (const [field, numbers] of Object.entries(maps)) {
    for (const value of Object.values(state[field] as Record<string, unknown>)) {
      if (!record(value) || numbers.some(key => !finite(value[key]) || (value[key] as number) < 0)) invalid(field);
    }
  }
  for (const value of Object.values(state.stockPrices as Record<string, unknown>)) {
    if (!record(value) || !finite(value.price) || (value.price as number) <= 0
      || !Array.isArray(value.history) || value.history.some(price => !finite(price))) invalid('stockPrices');
  }
  const classes = ['infantry', 'ranged', 'raider', 'guard', 'spy', 'heavy', 'air'];
  for (const [field, time] of [['trainingQueue', 'completesAt'], ['activeHealing', 'readyAt']] as const) {
    for (const value of state[field] as unknown[]) {
      if (!record(value) || !classes.includes(String(value.classId)) || !Number.isSafeInteger(value.count)
        || (value.count as number) < 1 || !finite(value[time])) invalid(field);
    }
  }
  for (const field of ['troops', 'hospital', 'warehouseStock', 'stockHoldings', 'stockAvgCost']) {
    const values = state[field];
    if (!record(values) || Object.values(values).some(value => !finite(value) || (value as number) < 0)) invalid(field);
  }
  for (const value of state.loans as unknown[]) {
    if (!record(value) || typeof value.id !== 'string' || ['principal', 'totalDue', 'takenAt'].some(key => !finite(value[key]))) invalid('loans');
  }
}
