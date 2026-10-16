import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { useCommerce } from '../hooks/useCommerce';
import type { CommerceSnapshot } from '../data/commerce';
let mockOwner = 'alice';
const mockRead = jest.fn(), mockPending = jest.fn(), mockExecute = jest.fn();
jest.mock('react-native', () => ({ AppState: { currentState: 'active', addEventListener: () => ({ remove: jest.fn() }) } }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('../context/ClockContext', () => ({ useScreenNow: () => 1000 }));
jest.mock('../store/authStore', () => ({ useAuthStore: Object.assign((selector:any) => selector({user:{id:mockOwner}}), {getState:()=>({user:{id:mockOwner}})}) }));
jest.mock('./commerce', () => ({ readCommerce: (...args:any[]) => mockRead(...args), commerceQueue: {pending:(...args:any[])=>mockPending(...args),execute:(...args:any[])=>mockExecute(...args)} }));
jest.mock('./world', () => ({ worldRequestId: () => 'request-token' }));
let current:ReturnType<typeof useCommerce>, renderer:ReactTestRenderer, quiet:jest.SpyInstance;
function Harness({page=0}:{page?:number}) { current=useCommerce('steel',page); return null; }
const snapshot = (owner:string):CommerceSnapshot => ({server_now:new Date().toISOString(),account:{owner_id:owner,world_id:1,credits:5000,supplies:300,stock:{steel:50,fuel:0,chips:0,pharma:0},reserved:{steel:0,fuel:0,chips:0,pharma:0},capacity:2000,eligible:true,eligible_at:'',trained_total:20,trade_left:200,batch_good:null,batch_qty:0,batch_due:null}});
const render = async () => { await act(async()=>{renderer=TestRenderer.create(React.createElement(Harness));}); };
beforeEach(()=>{jest.clearAllMocks();mockOwner='alice';mockRead.mockResolvedValue(snapshot('alice'));mockPending.mockResolvedValue(null);mockExecute.mockResolvedValue(undefined);quiet=jest.spyOn(console,'error').mockImplementation(()=>{});});
afterEach(async()=>{if(renderer)await act(async()=>renderer.unmount());quiet.mockRestore();});
it('reads verified balances and submits owner-bound commands',async()=>{
  await render();expect(current.data?.account?.credits).toBe(5000);
  await act(async()=>{await current.command('produce',{good:'steel',quantity:10});});
  expect(mockExecute).toHaveBeenCalledWith('alice',expect.objectContaining({id:'request-token',action:'produce',payload:expect.objectContaining({owner_id:'alice',good:'steel',quantity:10})}));
  expect(current.receipt).toBe('Production commissioned');
});
it('ignores a previous owner snapshot that finishes after sign-in changes',async()=>{
  let resolve!:(s:CommerceSnapshot)=>void;mockRead.mockImplementationOnce(()=>new Promise(r=>{resolve=r;}));await render();
  mockOwner='bob';mockRead.mockResolvedValue(snapshot('bob'));await act(async()=>{renderer.update(React.createElement(Harness));});
  await act(async()=>{resolve(snapshot('alice'));});expect(current.data?.account?.owner_id).toBe('bob');
});
it('ignores a stale page response after pagination changes',async()=>{
  let resolve!:(s:CommerceSnapshot)=>void;mockRead.mockImplementationOnce(()=>new Promise(r=>{resolve=r;}));await render();
  mockRead.mockResolvedValue({...snapshot('alice'),total:77});await act(async()=>{renderer.update(React.createElement(Harness,{page:1}));});
  await act(async()=>{resolve({...snapshot('alice'),total:1});});expect(current.data?.total).toBe(77);expect(mockRead).toHaveBeenLastCalledWith('steel',30);
});
it('hydrates a pending command and retries without allocating a replacement token',async()=>{
  const request={id:'old-token',action:'buy',payload:{owner_id:'alice'}};mockPending.mockResolvedValue(request);await render();expect(current.pending).toEqual(request);
  await act(async()=>{await current.command();});expect(mockExecute).toHaveBeenCalledWith('alice',undefined);
});
it('uninstalled backend stops automatic reads but allows an explicit retry',async()=>{
  mockRead.mockRejectedValue(new Error('The world server has not been installed yet.'));await render();expect(current.error).toContain('not been installed');
  await act(async()=>{await current.refresh();});expect(mockRead).toHaveBeenCalledTimes(2);
});
it('confirmed purchase stays confirmed when the subsequent balance refresh times out',async()=>{
  await render();mockRead.mockRejectedValue(new Error('World connection timed out. You can safely retry the same action.'));
  await act(async()=>{await current.command('buy',{id:'offer',quantity:10});});
  expect(current.receipt).toBe('Purchase confirmed');expect(current.error).toContain('refresh timed out');expect(current.error).not.toContain('retry the same action');
});
