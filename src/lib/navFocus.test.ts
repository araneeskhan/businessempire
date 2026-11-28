import React from 'react';
import Renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { __resetNavFocus, requestFocus, useFocusSection } from './navFocus';
import type { NotifFocus, NotifTab } from '../data/notifications';

function Probe({tab,onSection,onHub}:{tab:NotifTab;onSection:(focus:NotifFocus)=>void;onHub:()=>void}) {
  useFocusSection(tab,onSection,onHub);
  return null;
}

afterEach(()=>__resetNavFocus());

it('opens the hub when the destination is mounted after the request',async()=>{
  const onSection=jest.fn(),onHub=jest.fn(); let renderer:ReactTestRenderer;
  requestFocus({tab:'Crime'});
  await act(async()=>{renderer=Renderer.create(React.createElement(Probe,{tab:'Crime',onSection,onHub}));});
  expect(onHub).toHaveBeenCalledTimes(1);expect(onSection).not.toHaveBeenCalled();
  await act(async()=>renderer!.unmount());
});

it('opens the requested section for notifications, and resets a previously open hub on a later visit',async()=>{
  const onSection=jest.fn(),onHub=jest.fn();let renderer:ReactTestRenderer;
  await act(async()=>{renderer=Renderer.create(React.createElement(Probe,{tab:'Legal',onSection,onHub}));});
  await act(async()=>requestFocus({tab:'Legal',focus:'vault'}));
  expect(onSection).toHaveBeenCalledWith('vault');expect(onHub).not.toHaveBeenCalled();
  await act(async()=>requestFocus({tab:'Legal'}));
  expect(onHub).toHaveBeenCalledTimes(1);expect(onSection).toHaveBeenCalledTimes(1);
  await act(async()=>renderer!.unmount());
});

it('does not consume a request in a different mounted district',async()=>{
  const onSection=jest.fn(),onHub=jest.fn();let renderer:ReactTestRenderer,other:ReactTestRenderer;
  await act(async()=>{renderer=Renderer.create(React.createElement(Probe,{tab:'Crime',onSection,onHub}));});
  await act(async()=>requestFocus({tab:'Army',focus:'world_training'}));
  expect(onSection).not.toHaveBeenCalled();expect(onHub).not.toHaveBeenCalled();
  await act(async()=>{other=Renderer.create(React.createElement(Probe,{tab:'Army',onSection,onHub}));});
  expect(onSection).toHaveBeenCalledWith('world_training');
  await act(async()=>{renderer!.unmount();other!.unmount();});
});
