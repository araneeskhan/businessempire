import React from 'react';
import Renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { DashboardInventory } from './DashboardInventory';

const mockSession: any = { userId:'user', snapshot:{account:{}}, busy:false, serverOffset:0, error:'', loading:false,
  run:jest.fn().mockResolvedValue(true), getCommandError:()=>'', refresh:jest.fn() };
jest.mock('../../hooks/useWorldSession',()=>({useWorldSession:()=>mockSession}));
jest.mock('../ui/Toast',()=>({useToast:()=>({show:jest.fn()})}));
jest.mock('../ui3d',()=>{const React=require('react');const {View,Text,Pressable}=require('react-native');return {
  Modal3D:({children,...props}:any)=>React.createElement(View,props,children), Caption:Text, Btn3D:Pressable,
};});
jest.mock('../army/ArmyExpeditions',()=>({ArmyInventory:()=>null}));

it('opens the inventory directly and forwards item actions to the world session',async()=>{
  let renderer:ReactTestRenderer;
  await act(async()=>{renderer=Renderer.create(React.createElement(DashboardInventory,{onClose:jest.fn(),onOpenProfile:jest.fn(),onGenerals:jest.fn()}));});
  const inventory=renderer!.root.findAll(node=>node.type===require('../army/ArmyExpeditions').ArmyInventory)[0];
  await act(async()=>{expect(await inventory.props.onAction('use_item',{item_id:'peace'},'Item used')).toBe(true);});
  expect(mockSession.run).toHaveBeenCalledWith('use_item',{item_id:'peace'});
  await act(async()=>renderer!.unmount());
});

it('offers sign-in to guests without navigating to Army',async()=>{
  mockSession.userId=null;
  const onOpenProfile=jest.fn();let renderer:ReactTestRenderer;
  await act(async()=>{renderer=Renderer.create(React.createElement(DashboardInventory,{onClose:jest.fn(),onOpenProfile,onGenerals:jest.fn()}));});
  const button=renderer!.root.findAll(node=>node.props.label==='Sign in'&&typeof node.props.onPress==='function')[0];
  await act(async()=>button.props.onPress());expect(onOpenProfile).toHaveBeenCalled();
  await act(async()=>renderer!.unmount());mockSession.userId='user';
});
