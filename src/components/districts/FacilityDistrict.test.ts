import React from 'react';
import {StyleSheet} from 'react-native';
import Renderer,{act,type ReactTestRenderer} from 'react-test-renderer';
import {FacilityDistrict,useFacilityRoute} from './FacilityDistrict';
import {FACILITY_SITES,facilityAppearanceKey,facilityDuration,type OperationalDistrict} from '../../data/operationalDistricts';
import {setLanguage,t} from '../../i18n';
import {OPERATIONAL_DISTRICT_TRANSLATIONS} from '../../i18n/operationalDistrictCatalog';
const mockNavigation={navigate:jest.fn(),setParams:jest.fn()},mockCamera={zoom:jest.fn(),pan:jest.fn(),reset:jest.fn()};
let mockReduced=false,mockParams:{immersiveHub?:boolean}|undefined;
jest.mock('@react-navigation/native',()=>({useIsFocused:()=>true,useNavigation:()=>mockNavigation,useRoute:()=>({params:mockParams})}));
jest.mock('../../hooks/useReducedMotion',()=>({useReducedMotion:()=>mockReduced}));
jest.mock('../../context/ClockContext',()=>({useScreenNow:()=>1000}));
jest.mock('react-native-safe-area-context',()=>({useSafeAreaInsets:()=>({top:0,bottom:0,left:0,right:0})}));
jest.mock('../ui3d/ScreenTransition',()=>({ScreenTransition:({children}:any)=>children}));
jest.mock('./FacilityScene',()=>{
 const React=require('react'),{View}=require('react-native');
 return {FacilityScene:React.forwardRef((props:any,ref:any)=>{
  React.useImperativeHandle(ref,()=>mockCamera);
  React.useEffect(()=>props.onMarkers(props.lots.map((row:any,index:number)=>({id:row.id,x:70+index%3*130,y:270+Math.floor(index/3)*100}))),[props.lots]);
  return React.createElement(View,{testID:'facility-scene-mock',...props});
 })};
});
jest.mock('../ui3d',()=>{
 const React=require('react'),{Text,Pressable,View}=require('react-native');
 return {Surface3D:({children}:any)=>React.createElement(View,{},children),T3D:({children,...props}:any)=>React.createElement(Text,props,children),Caption:({children,...props}:any)=>React.createElement(Text,props,children),
  Btn3D:({label,onPress}:any)=>React.createElement(Pressable,{accessibilityLabel:label,onPress}),
  IconBtn3D:({accessibilityLabel,onPress}:any)=>React.createElement(Pressable,{accessibilityLabel,onPress})};
});
let tree:ReactTestRenderer|undefined;
const scene=()=>tree!.root.findAll(node=>node.props.testID==='facility-scene-mock')[0];
const button=(label:string)=>tree!.root.findAll(node=>node.props.accessibilityLabel===label&&typeof node.props.onPress==='function')[0];
const info=(district:OperationalDistrict)=>Object.keys(FACILITY_SITES[district]).map(id=>({id,title:id==='barracks'?'Barracks':id,description:'Business Empire',finishAt:id==='barracks'?61000:undefined,working:id==='barracks'}));
async function render(district:OperationalDistrict,onEnter=jest.fn(),onList=jest.fn()){
 await act(async()=>{tree=Renderer.create(React.createElement(RoutedDistrict,{district,facilities:info(district),metrics:[],mode:district,onEnter,onList}));});
 await act(async()=>tree!.root.findAll(node=>node.props.testID==='facility-stage'&&node.props.onLayout)[0].props.onLayout({nativeEvent:{layout:{width:430,height:900}}}));return{onEnter,onList};
}
function RoutedDistrict(props:any){useFacilityRoute(true);return React.createElement(FacilityDistrict,props);}
beforeEach(async()=>{mockReduced=false;mockParams=undefined;jest.clearAllMocks();await setLanguage('en');});
afterEach(async()=>{if(tree)await act(async()=>tree!.unmount());tree=undefined;await setLanguage('en');});
it.each(['Army','Crime','Legal','Portfolio','HQ','City','Square'] as const)('opens every %s building immediately without an intermediate preview',async district=>{
 const {onEnter}=await render(district);
 expect(onEnter).not.toHaveBeenCalled();
 for(const [index,row]of info(district).entries()){await act(async()=>scene().props.onSelect(row.id));expect(onEnter).toHaveBeenCalledTimes(index+1);expect(onEnter).toHaveBeenLastCalledWith(row.id);}
 expect(tree!.root.findAll(node=>node.props.testID==='facility-selection')).toHaveLength(0);
 expect(button('Open')).toBeUndefined();
 expect(mockNavigation.setParams).toHaveBeenCalledWith({immersiveHub:true});
});
it('opens a facility from its accessible label and ignores unknown buildings',async()=>{
 const {onEnter}=await render('Army');
 await act(async()=>tree!.root.findAll(node=>node.props.testID==='facility-barracks'&&node.props.onPress)[0].props.onPress());
 expect(onEnter).toHaveBeenCalledTimes(1);expect(onEnter).toHaveBeenLastCalledWith('barracks');
 await act(async()=>scene().props.onSelect('not-a-building'));expect(onEnter).toHaveBeenCalledTimes(1);
});
it('provides graphics recovery, list fallback and reduced motion without spending',async()=>{
 mockReduced=true;const {onList,onEnter}=await render('Army');expect(scene().props.motionEnabled).toBe(false);
 for(const label of ['Zoom in','Zoom out','Reset view'])await act(async()=>button(label).props.onPress());expect(mockCamera.reset).toHaveBeenCalled();
 await act(async()=>scene().props.onFailure());expect(scene()).toBeUndefined();await act(async()=>button('List').props.onPress());expect(onList).toHaveBeenCalledTimes(1);
 await act(async()=>button('Retry').props.onPress());expect(scene().props.lots).toHaveLength(8);expect(onEnter).not.toHaveBeenCalled();
 await act(async()=>button('Return to town').props.onPress());expect(mockNavigation.navigate).toHaveBeenCalledWith('Dashboard',{view:'town'});
});
it.each(['fr','ar'] as const)('localizes accessible building names in %s without reversing geography',async language=>{
 await setLanguage(language);await render('Army');const marker=tree!.root.findAll(node=>node.props.testID==='facility-barracks'&&node.props.onPress)[0];expect(marker.props.accessibilityLabel).toBe(t('Barracks'));expect(scene().props.lots.map((row:any)=>row.id)).toEqual(Object.keys(FACILITY_SITES.Army));
});
it('keeps countdowns and numeric progress outside geometry appearance keys',()=>{
 expect(facilityDuration(61000,1000)).toBe('1:00');expect(facilityDuration(1000,61000)).toBe('0:00');
 const first:any=[{id:'hospital',district:'Army',working:true,finishAt:2000,value:'4'}],next:any=[{...first[0],finishAt:1000,value:'3'}];expect(facilityAppearanceKey(first)).toBe(facilityAppearanceKey(next));
 expect(OPERATIONAL_DISTRICT_TRANSLATIONS.every(row=>row.length===10&&row.every(text=>text.trim()))).toBe(true);
});
it('lets the screen own navigation visibility, without stale child cleanup changing another visit',async()=>{
 function Route({open}:{open:boolean}){useFacilityRoute(open);return null;}
 await act(async()=>{tree=Renderer.create(React.createElement(Route,{open:true}));});expect(mockNavigation.setParams).toHaveBeenLastCalledWith({immersiveHub:true});
 await act(async()=>tree!.update(React.createElement(Route,{open:false})));expect(mockNavigation.setParams).toHaveBeenLastCalledWith({immersiveHub:false});
 const calls=mockNavigation.setParams.mock.calls.length;await act(async()=>tree!.unmount());tree=undefined;expect(mockNavigation.setParams).toHaveBeenCalledTimes(calls);
});
it('restores immersive navigation when a return visit replaces route params',async()=>{
 function Route(){useFacilityRoute(true);return null;}
 mockParams={immersiveHub:true};await act(async()=>{tree=Renderer.create(React.createElement(Route));});expect(mockNavigation.setParams).not.toHaveBeenCalled();
 mockParams=undefined;await act(async()=>tree!.update(React.createElement(Route)));expect(mockNavigation.setParams).toHaveBeenLastCalledWith({immersiveHub:true});
});
it.each(['City','Square'] as const)('keeps %s camera tools stable when entering a building',async district=>{
 await render(district);
 expect(scene().props.bottomInset).toBe(72);
 const tools=()=>StyleSheet.flatten(tree!.root.findAll(node=>node.props.testID==='facility-camera-tools')[0].props.style);
 expect(tools()).toMatchObject({bottom:12,flexDirection:'row'});expect(tools().top).toBeUndefined();
 await act(async()=>scene().props.onSelect(info(district)[0].id));expect(tools().bottom).toBe(12);
});
