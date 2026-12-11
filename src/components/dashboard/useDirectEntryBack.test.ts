import React from 'react';
import Renderer,{act,type ReactTestRenderer} from 'react-test-renderer';
import {useDirectEntryBack} from '../../hooks/useDirectEntryBack';

const mockNavigate=jest.fn(),mockSetParams=jest.fn();
let mockParams:{townEntry?:string}={};
jest.mock('@react-navigation/native',()=>({
  useNavigation:()=>({navigate:mockNavigate,setParams:mockSetParams}),
  useRoute:()=>({params:mockParams}),
  useFocusEffect:()=>{},
}));
let invoke:()=>void=()=>{};
function Probe({onHub}:{onHub:()=>void}){invoke=useDirectEntryBack(onHub);return null;}
afterEach(()=>{mockParams={};jest.clearAllMocks();});
it('always returns to the city (round 50: one map, no district hubs)',async()=>{
  const hub=jest.fn();let renderer:ReactTestRenderer;
  mockParams={townEntry:'reports'};
  await act(async()=>{renderer=Renderer.create(React.createElement(Probe,{onHub:hub}));});
  invoke();expect(mockNavigate).toHaveBeenCalledWith('Dashboard',{view:'town'});
  mockParams={};await act(async()=>renderer!.update(React.createElement(Probe,{onHub:hub})));
  invoke();expect(mockNavigate).toHaveBeenCalledTimes(2);expect(mockNavigate).toHaveBeenLastCalledWith('Dashboard',{view:'town'});
  expect(hub).not.toHaveBeenCalled();
  await act(async()=>renderer!.unmount());
});
