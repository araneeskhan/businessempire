import { readBusinessAuthority } from './businessAuthority';
const alice = '00000000-0000-4000-8000-000000000001';
const mockAuth: any = { user: { id: alice } };
const mockCall = jest.fn();
jest.mock('../store/authStore', () => ({ useAuthStore: { getState: () => mockAuth } }));
jest.mock('./world', () => ({ callWorld: (...args: any[]) => mockCall(...args) }));
const snapshot = { owner_id: alice,authority_version: 1,cutover_ready: false,status: 'pending_review',revision: 0,source_save_revision: null,cash: '0',holdings: [] };
beforeEach(() => { jest.clearAllMocks(); mockAuth.user = { id: alice }; mockCall.mockResolvedValue(snapshot); });
it('reads only the authenticated snapshot, never a client-supplied migration manifest', async () => {
  expect(await readBusinessAuthority()).toEqual(snapshot);
  expect(mockCall).toHaveBeenCalledWith('business_authority_snapshot');
});
it('rejects stale responses after an account switch', async () => {
  mockCall.mockImplementation(async () => { mockAuth.user = { id: 'other' }; return snapshot; });
  await expect(readBusinessAuthority()).rejects.toThrow();
});
it('does not call the server for a guest or accept another owner snapshot', async () => {
  mockAuth.user = null; await expect(readBusinessAuthority()).rejects.toThrow('Sign in'); expect(mockCall).not.toHaveBeenCalled();
  mockAuth.user = { id: alice }; mockCall.mockResolvedValue({ ...snapshot, owner_id: '00000000-0000-4000-8000-000000000002' });
  await expect(readBusinessAuthority()).rejects.toThrow();
});
