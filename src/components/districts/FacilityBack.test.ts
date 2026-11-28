import React from 'react';
import Renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { BackHandler } from 'react-native';
import { useFacilityBack } from '../../hooks/useFacilityBack';

jest.mock('@react-navigation/native',()=>({useIsFocused:()=>true}));

it('handles Android Back in the nested page before returning from its parent',async()=>{
  const handlers:(()=>boolean|null|undefined)[]=[];
  const add=jest.spyOn(BackHandler,'addEventListener').mockImplementation((_event,handler)=>{
    handlers.push(handler);return {remove:()=>{const i=handlers.indexOf(handler);if(i>=0)handlers.splice(i,1);}};
  });
  const parent=jest.fn(),child=jest.fn();let renderer:ReactTestRenderer;
  function Child(){useFacilityBack(true,child);return null;}
  function Screen({nested}:{nested:boolean}){useFacilityBack(true,parent);return nested?React.createElement(Child):null;}
  await act(async()=>{renderer=Renderer.create(React.createElement(Screen,{nested:false}));});
  await act(async()=>renderer!.update(React.createElement(Screen,{nested:true})));
  expect(handlers[handlers.length-1]?.()).toBe(true);expect(child).toHaveBeenCalledTimes(1);expect(parent).not.toHaveBeenCalled();
  await act(async()=>renderer!.update(React.createElement(Screen,{nested:false})));
  expect(handlers[handlers.length-1]?.()).toBe(true);expect(parent).toHaveBeenCalledTimes(1);
  await act(async()=>renderer!.unmount());expect(handlers).toHaveLength(0);add.mockRestore();
});
