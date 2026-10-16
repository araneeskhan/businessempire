import AsyncStorage from '@react-native-async-storage/async-storage';
import { commerceQueue, readCommerce } from './commerce';
import type { CommerceRequest } from './commerceQueue';
const mockRpc = jest.fn(), mockAbort = jest.fn();
let mockOwner = 'alice';
jest.mock('./supabase', () => ({ supabase: { rpc: (...args:unknown[]) => mockRpc(...args) } }));
jest.mock('../store/authStore', () => ({ useAuthStore: { getState: () => ({ user: { id: mockOwner } }) } }));
const request:CommerceRequest = {action:'buy',id:'token',payload:{owner_id:'alice',id:'offer',quantity:10}};
beforeEach(async()=>{
  jest.clearAllMocks();await AsyncStorage.clear();mockOwner='alice';
  mockRpc.mockImplementation(()=>({abortSignal:mockAbort}));mockAbort.mockResolvedValue({data:{},error:null});
});
it('sends the persisted token and exact owner-bound payload',async()=>{
  await commerceQueue.execute('alice',request);
  expect(mockRpc).toHaveBeenCalledWith('world_commerce_command',{action_name:'buy',payload:request.payload,request_id:'token'});
  expect(await commerceQueue.pending('alice')).toBeNull();
});
it('keeps an ambiguous lock contention retry instead of allowing a second purchase',async()=>{
  mockAbort.mockResolvedValue({data:null,error:{code:'P0001',message:'World economy busy; retry shortly'}});
  await expect(commerceQueue.execute('alice',request)).rejects.toThrow('pending operation');expect(await commerceQueue.pending('alice')).toEqual(request);
});
it('missing response is not successful confirmation',async()=>{
  mockAbort.mockResolvedValue({data:null,error:null});await expect(commerceQueue.execute('alice',request)).rejects.toThrow('confirmation missing');
  expect(await commerceQueue.pending('alice')).toEqual(request);
});
it('network loss preserves the purchase for an exact retry',async()=>{
  mockAbort.mockResolvedValue({data:null,error:{message:'Failed to fetch'}});await expect(commerceQueue.execute('alice',request)).rejects.toThrow('interrupted');
  expect(await commerceQueue.pending('alice')).toEqual(request);
});
it('definitive rejection releases the pending token',async()=>{
  mockAbort.mockResolvedValue({data:null,error:{code:'P0001',message:'Not enough verified credits'}});await expect(commerceQueue.execute('alice',request)).rejects.toThrow('Not enough');
  expect(await commerceQueue.pending('alice')).toBeNull();
});
it('auth changes cannot send another account pending command',async()=>{
  mockOwner='bob';await expect(commerceQueue.execute('alice',request)).rejects.toThrow('Sign in');expect(mockRpc).not.toHaveBeenCalled();
  expect(await commerceQueue.pending('alice')).toEqual(request);
});
it('market reads carry only the bounded filter and offset, not local balances',async()=>{
  await readCommerce('steel',30);expect(mockRpc).toHaveBeenCalledWith('world_commerce_snapshot',{goods_filter:'steel',page_offset:30});
});
