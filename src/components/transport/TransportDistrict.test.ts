import React from 'react';
import Renderer,{act,type ReactTestRenderer} from 'react-test-renderer';
import {TransportDistrict} from './TransportDistrict';
import type {TransportLot} from '../../data/transportDistrict';
const mockState={ownedFleets:{taxi:{count:2,level:1}},unlockedRegions:[],fleetUpgradeJobs:{taxi:{completesAt:130000}},seizedFleets:[],money:{toNumber:()=>5000},transportIncomePerSec:()=>4,fuelReserve:100,fuelCapacity:1000,hiredAdvisors:[],completedResearch:[],activeBoosts:{}};
jest.mock('../../store/gameStore',()=>({useGameStore:(select:any)=>select(mockState)}));
jest.mock('../../context/ClockContext',()=>({useNow:()=>100000}));
jest.mock('react-native-safe-area-context',()=>({useSafeAreaInsets:()=>({top:0,bottom:0,left:0,right:0})}));
jest.mock('./TransportScene',()=>{
 const React=require('react'),{View}=require('react-native');
 return {TransportScene:React.forwardRef((props:any,ref:any)=>{
  React.useImperativeHandle(ref,()=>({zoom(){},pan(){},reset(){},highlight(){}}));
  React.useEffect(()=>props.onMarkers(props.lots.map((lot:TransportLot,index:number)=>({id:lot.id,x:60+index%3*120,y:250+Math.floor(index/3)*55}))),[props.lots]);
  return React.createElement(View,{testID:'transport-scene-mock',...props});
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
let renderer:ReactTestRenderer,onOpenFleet:jest.Mock,onManage:jest.Mock;
const scene=()=>renderer.root.findAll(node=>node.props.testID==='transport-scene-mock')[0];
const button=(label:string)=>renderer.root.findAll(node=>node.props.accessibilityLabel===label&&typeof node.props.onPress==='function')[0];
beforeEach(async()=>{
 mockState.fuelReserve=100;
 onOpenFleet=jest.fn();onManage=jest.fn();
 await act(async()=>{renderer=Renderer.create(React.createElement(TransportDistrict,{active:true,onOpenFleet,onManage}));});
 await act(async()=>renderer.root.findAll(node=>node.props.testID==='transport-district-stage'&&node.props.onLayout)[0].props.onLayout({nativeEvent:{layout:{width:430,height:900}}}));
});
afterEach(async()=>{await act(async()=>renderer.unmount());});
it('shows all thirteen real fleets and filters to distinct transport facilities',async()=>{
 expect(scene().props.lots).toHaveLength(13);
 expect(scene().props.lots.find((lot:TransportLot)=>lot.id==='taxi')).toMatchObject({count:2,level:1,working:true,locked:false});
 for(const [label,category] of [['Road','road'],['Rail','rail'],['Air','air'],['Sea','sea']]){
  await act(async()=>button(label).props.onPress());
  expect(scene().props.lots.every((lot:TransportLot)=>lot.category===category)).toBe(true);
 }
});
it('opens each fleet detail flow on the first tap without an inspector',async()=>{
 expect(onOpenFleet).not.toHaveBeenCalled();
 for(const [index,lot]of (scene().props.lots as TransportLot[]).entries()){
  await act(async()=>scene().props.onSelect(lot.id));expect(onOpenFleet).toHaveBeenCalledTimes(index+1);expect(onOpenFleet).toHaveBeenLastCalledWith(lot.id);
 }
 await act(async()=>scene().props.onSelect('not-a-building'));expect(onOpenFleet).toHaveBeenCalledTimes(13);
 expect(JSON.stringify(renderer.toJSON())).toContain('0:30');
 await act(async()=>scene().props.onDeselect());
 expect(renderer.root.findAll(node=>node.props.testID==='transport-selection')).toHaveLength(0);
});
it('opens the accessible fleet label directly',async()=>{
 await act(async()=>renderer.root.findAll(node=>node.props.testID==='transport-lot-taxi'&&node.props.onPress)[0].props.onPress());
 expect(onOpenFleet).toHaveBeenCalledTimes(1);expect(onOpenFleet).toHaveBeenCalledWith('taxi');
});
it('keeps fuel, routes, drivers, regions and fleet management connected',async()=>{
 for(const [label,tab] of [['Fuel','overview'],['Routes','routes'],['Drivers','drivers'],['Regions','regions']]){
  await act(async()=>button(label).props.onPress());expect(onManage).toHaveBeenLastCalledWith(tab);
 }
 expect(scene().props.width).toBe(430);expect(scene().props.height).toBe(900);
});
it('warns when fuel is empty, opens the fuel market, and clears the warning after refueling',async()=>{
 const refresh=async(fuel:number)=>{
  mockState.fuelReserve=fuel;
  await act(async()=>renderer.update(React.createElement(TransportDistrict,{active:true,onOpenFleet,onManage:(tab)=>onManage(tab)})));
 };
 const warning=(id:string)=>renderer.root.findAll(node=>node.props.testID===`transport-fuel-warning-${id}`&&node.props.pointerEvents==='none')[0];
 expect(button('Out of fuel')).toBeUndefined(); expect(warning('taxi')).toBeUndefined();
 await refresh(0);
 expect(button('Out of fuel')).toBeDefined(); expect(warning('taxi')).toBeDefined();
 expect(warning('rideshare')).toBeUndefined();
 const label=renderer.root.findAll(node=>node.props.testID==='transport-lot-taxi'&&node.props.onPress)[0];
 expect(label.props.accessibilityHint).toBe('Out of fuel');
 await act(async()=>button('Out of fuel').props.onPress()); expect(onManage).toHaveBeenLastCalledWith('overview');
 await refresh(.1);
 expect(button('Out of fuel')).toBeUndefined(); expect(warning('taxi')).toBeUndefined();
 expect(button('Low fuel')).toBeDefined();
 await act(async()=>button('Low fuel').props.onPress());expect(onManage).toHaveBeenLastCalledWith('overview');
 await refresh(200);expect(button('Low fuel')).toBeUndefined();
 expect(onOpenFleet).not.toHaveBeenCalled();
});
it('offers a management fallback and retries if graphics are unavailable',async()=>{
 await act(async()=>scene().props.onFailure());expect(JSON.stringify(renderer.toJSON())).toContain('3D view unavailable');
 await act(async()=>button('Fleet').props.onPress());expect(onManage).toHaveBeenCalledWith('fleet');
 await act(async()=>button('Retry').props.onPress());expect(scene().props.lots).toHaveLength(13);
});
it('offers one vehicle step above the dock only when one is open and affordable, and opens it',async()=>{
 expect(renderer.root.findAll(node=>node.props.testID==='transport-next').length).toBe(0); // fuel is low here (10%), and the fuel warning outranks growth
 const before=mockState.money,regions=mockState.unlockedRegions;mockState.money={toNumber:()=>1e12};mockState.fuelReserve=1000;(mockState as any).unlockedRegions=['a','b','c','d','e','f'];
 // memo'd and the store is a plain mock, so remount to read the new state
 await act(async()=>{renderer.unmount();renderer=Renderer.create(React.createElement(TransportDistrict,{active:true,onOpenFleet,onManage}));});
 mockState.money=before;(mockState as any).unlockedRegions=regions;
 const next=renderer.root.findAll(node=>node.props.testID==='transport-next'&&typeof node.props.onPress==='function')[0];
 expect(next).toBeDefined();
 await act(async()=>next.props.onPress());
 expect(onOpenFleet).toHaveBeenCalledTimes(1);
 expect(onOpenFleet.mock.calls[0][0]).not.toBe('taxi');
});
