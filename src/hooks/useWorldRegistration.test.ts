import React from 'react';
import TestRenderer,{act,type ReactTestRenderer} from 'react-test-renderer';
import {useWorldRegistration} from './useWorldRegistration';
import {useAuthStore} from '../store/authStore';
import {enrollWorldEstate} from '../lib/world';
jest.mock('../store/authStore',()=>({useAuthStore:require('zustand').create(()=>({user:{id:'alice'}}))}));
jest.mock('../lib/world',()=>({enrollWorldEstate:jest.fn()}));
function Probe(){useWorldRegistration();return null;}
let renderer:ReactTestRenderer|undefined;
beforeEach(()=>{jest.useFakeTimers();jest.spyOn(console,'error').mockImplementation(()=>{});
  useAuthStore.setState({user:{id:'alice'} as any});(enrollWorldEstate as jest.Mock).mockReset().mockResolvedValue(null);});
afterEach(async()=>{if(renderer)await act(async()=>renderer!.unmount());renderer=undefined;jest.restoreAllMocks();jest.useRealTimers();});
it('registers once without requiring a map visit or repeated heartbeat mutations',async()=>{
  await act(async()=>{renderer=TestRenderer.create(React.createElement(Probe));});
  await act(async()=>jest.advanceTimersByTime(600000));expect(enrollWorldEstate).toHaveBeenCalledTimes(1);
});
it('retries a transient failure and cancels the old account retry when identity changes',async()=>{
  (enrollWorldEstate as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  await act(async()=>{renderer=TestRenderer.create(React.createElement(Probe));});
  await act(async()=>useAuthStore.setState({user:{id:'bob'} as any}));
  await act(async()=>jest.advanceTimersByTime(60000));expect(enrollWorldEstate).toHaveBeenCalledTimes(2);
});
it('does not enroll guests',async()=>{
  useAuthStore.setState({user:null});await act(async()=>{renderer=TestRenderer.create(React.createElement(Probe));});
  expect(enrollWorldEstate).not.toHaveBeenCalled();
});
