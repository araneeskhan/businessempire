import React from 'react';
import Renderer,{act,type ReactTestRenderer} from 'react-test-renderer';
import {EmpireCapital} from './EmpireCapital';
import {CAPITAL_SITES,type EmpireDestination,type CapitalLot} from '../../data/empireCapital';
import {setLanguage,t} from '../../i18n';
const destinations=Object.keys(CAPITAL_SITES).map(id=>({id:id as EmpireDestination,title:id==='properties'?'Real Estate':id==='transport'?'Transportation':id,desc:'Business Empire',material:'teal' as const}));
const stats=Object.fromEntries(destinations.map(def=>[def.id,[{val:'12',lbl:'Owned',ink:'good'}]])) as any;
const mockCamera={zoom:jest.fn(),pan:jest.fn(),reset:jest.fn(),highlight:jest.fn()};
let mockReduced=false;
jest.mock('../../hooks/useReducedMotion',()=>({useReducedMotion:()=>mockReduced}));
jest.mock('react-native-safe-area-context',()=>({useSafeAreaInsets:()=>({top:0,bottom:0,left:0,right:0})}));
jest.mock('./CapitalScene',()=>{
 const React=require('react'),{View}=require('react-native');
 return {CapitalScene:React.forwardRef((props:any,ref:any)=>{
  React.useImperativeHandle(ref,()=>mockCamera);
  React.useEffect(()=>props.onMarkers(props.lots.map((lot:CapitalLot,index:number)=>({id:lot.id,x:60+index%3*120,y:250+Math.floor(index/3)*55}))),[props.lots]);
  return React.createElement(View,{testID:'capital-scene-mock',...props});
 })};
});
jest.mock('../ui3d',()=>{
 const React=require('react'),{Text,View,Pressable,TextInput}=require('react-native');
 const text=({children}:any)=>React.createElement(Text,{},children);
 return {T3D:text,Caption:text,Input3D:(props:any)=>React.createElement(TextInput,props),SearchField3D:(props:any)=>React.createElement(TextInput,props),
  Btn3D:({label,onPress}:any)=>React.createElement(Pressable,{accessibilityLabel:label,onPress}),
  IconBtn3D:({accessibilityLabel,onPress}:any)=>React.createElement(Pressable,{accessibilityLabel,onPress}),
  Tabs3D:({tabs,onChange}:any)=>React.createElement(View,{},tabs.map((tab:any)=>React.createElement(Pressable,{key:tab.key,accessibilityLabel:tab.label,onPress:()=>onChange(tab.key)}))),
 };
});
let renderer:ReactTestRenderer,onEnter:jest.Mock,onList:jest.Mock,onHome:jest.Mock;
const scene=()=>renderer.root.findAll(node=>node.props.testID==='capital-scene-mock')[0];
const button=(label:string)=>renderer.root.findAll(node=>node.props.accessibilityLabel===label&&typeof node.props.onPress==='function')[0];
beforeEach(async()=>{
 await setLanguage('en');mockReduced=false;onEnter=jest.fn();onList=jest.fn();onHome=jest.fn();
 await act(async()=>{renderer=Renderer.create(React.createElement(EmpireCapital,{destinations,stats,income:500,cash:5000,working:{industry:true},onEnter,onList,onHome}));});
 await act(async()=>renderer.root.findAll(node=>node.props.testID==='capital-stage'&&node.props.onLayout)[0].props.onLayout({nativeEvent:{layout:{width:430,height:900}}}));
});
afterEach(async()=>{await act(async()=>renderer.unmount());await setLanguage('en');});
it('opens every real destination with one building tap, without a preview',async()=>{
 expect(scene().props.lots).toHaveLength(13);
 expect(onEnter).not.toHaveBeenCalled();
 for(const [index,def]of destinations.entries()){await act(async()=>scene().props.onSelect(def.id));expect(onEnter).toHaveBeenCalledTimes(index+1);expect(onEnter).toHaveBeenLastCalledWith(def.id);}
 expect(renderer.root.findAll(node=>node.props.testID==='capital-selection')).toHaveLength(0);
 expect(button('Enter district')).toBeUndefined();
});
it('opens from an accessible building label and ignores unknown destinations',async()=>{
 await act(async()=>renderer.root.findAll(node=>node.props.testID==='capital-site-properties'&&node.props.onPress)[0].props.onPress());
 expect(onEnter).toHaveBeenCalledTimes(1);expect(onEnter).toHaveBeenLastCalledWith('properties');
 await act(async()=>scene().props.onSelect('not-a-building'));expect(onEnter).toHaveBeenCalledTimes(1);
});
it('filters every quarter without orphaning less-used systems',async()=>{
 for(const [label,count]of [['Core Business',7],['Capital Markets',4],['Prestige & Luxury',1],['Underground',1]] as const){await act(async()=>button(label).props.onPress());expect(scene().props.lots.filter((lot:CapitalLot)=>!lot.muted)).toHaveLength(count);expect(scene().props.lots).toHaveLength(13);}
 await act(async()=>button('All districts').props.onPress());expect(scene().props.lots).toHaveLength(13);
});
it('searches translated names, clears empty results and keeps camera/list/town actions available',async()=>{
 await act(async()=>{await setLanguage('fr');});
 await act(async()=>button('Search').props.onPress());
 const input=()=>renderer.root.findAll(node=>node.props.accessibilityLabel===t('Search districts')&&node.props.onChangeText)[0];
 await act(async()=>input().props.onChangeText(t('Real Estate')));expect(scene().props.lots.filter((lot:CapitalLot)=>!lot.muted).map((lot:CapitalLot)=>lot.id)).toEqual(['properties']);
 await act(async()=>input().props.onChangeText('zzzz'));expect(scene()).toBeUndefined();await act(async()=>button('All districts').props.onPress());expect(scene().props.lots).toHaveLength(13);
 for(const label of ['Zoom in','Zoom out','Reset view'])await act(async()=>button(label).props.onPress());expect(mockCamera.reset).toHaveBeenCalled();
 await act(async()=>button('List').props.onPress());expect(onList).toHaveBeenCalledTimes(1);await act(async()=>button('Return to town').props.onPress());expect(onHome).toHaveBeenCalledTimes(1);
});
it('recovers from graphics failure and respects reduced motion',async()=>{
 mockReduced=true;await act(async()=>scene().props.onSelect('city'));expect(scene().props.motionEnabled).toBe(false);
 await act(async()=>scene().props.onFailure());expect(scene()).toBeUndefined();await act(async()=>button('List').props.onPress());expect(onList).toHaveBeenCalled();await act(async()=>button('Retry').props.onPress());expect(scene().props.lots).toHaveLength(13);
});
