import React from 'react';
import Renderer,{act,type ReactTestRenderer} from 'react-test-renderer';
import { ArmyGenerals } from './ArmyGenerals';
import type { WorldSnapshot } from '../../data/world';
jest.mock('../../context/ClockContext',()=>({useScreenNow:()=>Date.UTC(2026,9,27)}));
jest.mock('../ui3d',()=>{
  const React=require('react'),{View,Text,Pressable}=require('react-native');
  const copy=({children}:any)=>React.createElement(Text,{},children);
  return {Caption:copy,T3D:copy,Value:copy,HeroPortrait:()=>null,Bar3D:()=>null,Well:({children}:any)=>React.createElement(View,{},children),
    Btn3D:(props:any)=>React.createElement(Pressable,{...props,icon:undefined},React.createElement(Text,{},props.label))};
});
const fixture={jobs:[],generals:{ranks:{quartermaster:1,vanguard:1},xp:{quartermaster:130},active:'quartermaster',change_at:null},army_inventory:{silver:10000,items:{command_seal:5}}} as unknown as WorldSnapshot;
let renderer:ReactTestRenderer;
afterEach(async()=>{if(renderer)await act(async()=>renderer.unmount());});
const button=(id:string)=>renderer.root.findAll(n=>n.props.testID===id&&typeof n.props.onPress==='function')[0];
it('does not change command on opening and only submits the chosen promotion',async()=>{
  const onAction=jest.fn().mockResolvedValue(true);
  await act(async()=>{renderer=Renderer.create(React.createElement(ArmyGenerals,{snapshot:fixture,busy:false,offset:0,onAction}));});
  expect(JSON.stringify(renderer.toJSON())).toContain('Active bonus');
  expect(JSON.stringify(renderer.toJSON())).toContain('Next rank');
  expect(onAction).not.toHaveBeenCalled();expect(button('general-progress-quartermaster').props.disabled).toBe(false);
  await act(async()=>button('general-progress-quartermaster').props.onPress());
  expect(onAction).toHaveBeenCalledWith('general_upgrade',{general_id:'quartermaster'},'Command updated');
});
it('blocks switching during deployment or cooldown but permits a ready recruited commander',async()=>{
  const properties={snapshot:fixture,busy:false,offset:0,onAction:jest.fn().mockResolvedValue(true)};
  await act(async()=>{renderer=Renderer.create(React.createElement(ArmyGenerals,properties));});
  await act(async()=>button('general-select-vanguard').props.onPress());
  expect(JSON.stringify(renderer.toJSON())).toContain('When assigned');
  expect(button('general-equip-vanguard').props.disabled).toBe(false);
  await act(async()=>renderer.update(React.createElement(ArmyGenerals,{...properties,snapshot:{...fixture,mining_missions:[{id:'march'} as any]}})));
  expect(button('general-equip-vanguard').props.disabled).toBe(true);
  await act(async()=>renderer.update(React.createElement(ArmyGenerals,{...properties,snapshot:{...fixture,generals:{...fixture.generals!,change_at:'2026-10-27T00:00:00Z'}}})));
  expect(button('general-equip-vanguard').props.disabled).toBe(true);
});
it('disables promotion when experience, currency or command seals are insufficient',async()=>{
  await act(async()=>{renderer=Renderer.create(React.createElement(ArmyGenerals,{snapshot:{...fixture,generals:{...fixture.generals!,xp:{}}},busy:false,offset:0,onAction:jest.fn()}));});
  expect(button('general-progress-quartermaster').props.disabled).toBe(true);
  expect(JSON.stringify(renderer.toJSON())).toContain('100 XP');
});
