import { businessAuthoritySnapshot } from './businessAuthority';
const snapshot = () => ({ owner_id: '00000000-0000-4000-8000-000000000001', authority_version: 1, cutover_ready: false, status: 'verified', revision: 1, source_save_revision: 4,
  cash: '12500.50', holdings: [{ kind: 'property',asset_id: 'apartment',quantity: 2,level: 1,revision: 1 }] });
it('accepts only the staged owner-scoped contract without enabling cutover', () => {
  expect(businessAuthoritySnapshot(snapshot()).cutover_ready).toBe(false);
  for (const patch of [{ authority_version: 2 },{ cutover_ready: true },{ revision: -1 },{ cash: 'Infinity' },{ source_save_revision: -5 }]) {
    expect(() => businessAuthoritySnapshot({ ...snapshot(),...patch })).toThrow();
  }
});
it('rejects duplicate, negative and invalid holdings rather than treating them as owned', () => {
  const holding = snapshot().holdings[0];
  for (const holdings of [[holding,holding],[{ ...holding,quantity: -1 }],[{ ...holding,kind: 'vault' }],[{ ...holding,quantity: 1.5 }]]) {
    expect(() => businessAuthoritySnapshot({ ...snapshot(),holdings })).toThrow();
  }
});
