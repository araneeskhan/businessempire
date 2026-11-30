import React from 'react';
import Renderer,{act,type ReactTestRenderer} from 'react-test-renderer';
import {IndustryDistrict} from './IndustryDistrict';
import type {IndustryLot} from '../../data/industryDistrict';
const mockState={facilities:{foundry:{level:1,active:true,route:'export'},refinery:{level:1,active:false,route:'export'},semiconductor:{level:1,active:true,route:'domestic'}},warehouseStock:{iron_ore:20},warehouseTier:1,xp:100000,lastIndustryTick:100000,megaProjects:{},getWarehouseCapacity:()=>150,money:{toNumber:()=>5000}};
jest.mock('../../store/gameStore',()=>({useGameStore:(select:any)=>select(mockState)}));
jest.mock('../../context/ClockContext',()=>({useNow:()=>100000}));
jest.mock('../../hooks/useReducedMotion',()=>({useReducedMotion:()=>false}));
jest.mock('react-native-safe-area-context',()=>({useSafeAreaInsets:()=>({top:0,bottom:0,left:0,right:0})}));
jest.mock('./IndustryScene',()=>{
 const React=require('react'),{View}=require('react-native');
 return {IndustryScene:React.forwardRef((props:any,ref:any)=>{
  React.useImperativeHandle(ref,()=>({zoom(){},pan(){},reset(){},highlight(){}}));
  React.useEffect(()=>props.onMarkers(props.lots.map((lot:IndustryLot,index:number)=>({id:lot.id,x:60+index%3*120,y:250+Math.floor(index/3)*55}))),[props.lots]);
  return React.createElement(View,{testID:'industry-scene-mock',...props});
 })};
});
jest.mock('../ui3d',()=>{
 const React=require('react'),{Text,View,Pressable}=require('react-native');
 const text=({children}:any)=>React.createElement(Text,{},children);
 return {T3D:text,Caption:text,
  Btn3D:({label,onPress,testID}:any)=>React.createElement(Pressable,{accessibilityLabel:label,onPress,testID}),
  IconBtn3D:({accessibilityLabel,onPress}:any)=>React.createElement(Pressable,{accessibilityLabel,onPress}),
  Tabs3D:({tabs,onChange}:any)=>React.createElement(View,{},tabs.map((tab:any)=>React.createElement(Pressable,{key:tab.key,accessibilityLabel:tab.label,onPress:()=>onChange(tab.key)}))),
 };
});
let renderer:ReactTestRenderer,onOpenFactory:jest.Mock,onManage:jest.Mock,onFreight:jest.Mock;
const scene=()=>renderer.root.findAll(node=>node.props.testID==='industry-scene-mock')[0];
const button=(label:string)=>renderer.root.findAll(node=>node.props.accessibilityLabel===label&&typeof node.props.onPress==='function')[0];
beforeEach(async()=>{
 onOpenFactory=jest.fn();onManage=jest.fn();onFreight=jest.fn();
 await act(async()=>{renderer=Renderer.create(React.createElement(IndustryDistrict,{active:true,onOpenFactory,onManage,onFreight}));});
 await act(async()=>renderer.root.findAll(node=>node.props.testID==='industry-district-stage'&&node.props.onLayout)[0].props.onLayout({nativeEvent:{layout:{width:430,height:900}}}));
});
afterEach(async()=>{await act(async()=>renderer.unmount());});
it('shows nine factories, warehouse and projects with real state filters',async()=>{
 expect(scene().props.lots).toHaveLength(11);
 for(const [label,id,status]of [['Producing','foundry','running'],['Paused','refinery','paused'],['Blocked','semiconductor','inputs']]){
  await act(async()=>button(label).props.onPress());expect(scene().props.lots).toHaveLength(1);expect(scene().props.lots[0]).toMatchObject({id,status});
 }
});
it('opens every factory, warehouse and project on the first tap without an inspector',async()=>{
 expect(onOpenFactory).not.toHaveBeenCalled();expect(onManage).not.toHaveBeenCalled();
 for(const lot of scene().props.lots as IndustryLot[]){
  const count=onOpenFactory.mock.calls.length+onManage.mock.calls.length;
  await act(async()=>scene().props.onSelect(lot.id));
  expect(onOpenFactory.mock.calls.length+onManage.mock.calls.length).toBe(count+1);
  if(lot.kind==='factory')expect(onOpenFactory).toHaveBeenLastCalledWith(lot.id);
  else expect(onManage).toHaveBeenLastCalledWith(lot.kind==='warehouse'?'warehouse':'projects');
 }
 expect(JSON.stringify(renderer.toJSON())).toContain('0:10');
 await act(async()=>scene().props.onSelect('not-a-building'));expect(onOpenFactory).toHaveBeenCalledTimes(9);expect(onManage).toHaveBeenCalledTimes(2);
 await act(async()=>scene().props.onDeselect());expect(renderer.root.findAll(node=>node.props.testID==='industry-selection')).toHaveLength(0);
});
it('opens the accessible factory label directly',async()=>{
 await act(async()=>renderer.root.findAll(node=>node.props.testID==='industry-lot-foundry'&&node.props.onPress)[0].props.onPress());
 expect(onOpenFactory).toHaveBeenCalledTimes(1);expect(onOpenFactory).toHaveBeenCalledWith('foundry');
});
it('connects storage, freight and projects and offers recovery from blocked production',async()=>{
 for(const [label,tab]of [['Warehouse','warehouse'],['Mega-projects','projects']]){
  await act(async()=>button(label).props.onPress());expect(onManage).toHaveBeenLastCalledWith(tab);
 }
 await act(async()=>button('Freight desk').props.onPress());expect(onFreight).toHaveBeenCalledTimes(1);
 await act(async()=>scene().props.onSelect('semiconductor'));
 expect(onOpenFactory).toHaveBeenLastCalledWith('semiconductor');
 await act(async()=>button('Warehouse').props.onPress());expect(onManage).toHaveBeenLastCalledWith('warehouse');
});
it('keeps management accessible if graphics fail and can retry',async()=>{
 await act(async()=>scene().props.onFailure());
 await act(async()=>button('Factories').props.onPress());expect(onManage).toHaveBeenCalledWith('factories');
 await act(async()=>button('Retry').props.onPress());expect(scene().props.lots).toHaveLength(11);
});
it('offers one production step above the dock and opens that factory',async()=>{
 const next=renderer.root.findAll(node=>node.props.testID==='industry-next'&&typeof node.props.onPress==='function')[0];
 expect(next).toBeDefined();
 await act(async()=>next.props.onPress());
 expect(onOpenFactory).toHaveBeenCalledTimes(1);
});
