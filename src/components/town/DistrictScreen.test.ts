import React from 'react';
import TestRenderer,{act,type ReactTestRenderer} from 'react-test-renderer';
import {View,StyleSheet} from 'react-native';
import {DistrictScreen,DistrictStats} from './DistrictScreen';
import {DISTRICT_COLORS} from '../../data/townDistricts';
import {setSkinTheme} from '../../theme/skinTheme';
import {setLanguage} from '../../i18n';

let mockFocused=true;
jest.mock('@react-navigation/native',()=>({useIsFocused:()=>mockFocused}));
jest.mock('./TownScene',()=>({TownScene:(props:any)=>require('react').createElement(require('react-native').View,{...props,testID:'district-art'})}));
jest.mock('../ui3d/Header3D',()=>({Header3D:(props:any)=>require('react').createElement(require('react-native').View,{...props,testID:'district-header'})}));
let tree:ReactTestRenderer;
beforeEach(()=>{mockFocused=true;setSkinTheme('light');jest.spyOn(console,'error').mockImplementation(()=>{});});
afterEach(async()=>{if(tree)await act(async()=>tree.unmount());setSkinTheme('light');await setLanguage('en');jest.restoreAllMocks();});

it.each(['Empire','Portfolio','HQ','Crime','Legal','Army']as const)('gives %s its own noninteractive scene and borderless header',async district=>{
  await act(async()=>{tree=TestRenderer.create(React.createElement(DistrictScreen,{district,title:district,children:React.createElement(View,{testID:'content'})}));});
  const root=tree.root.findAll(n=>n.type===View&&n.props.testID===`district-screen-${district}`)[0];
  await act(async()=>root.props.onLayout({nativeEvent:{layout:{width:320}}}));
  const art=tree.root.findAll(n=>n.type===View&&n.props.testID==='district-art')[0];
  expect(art.props.district).toBe(district);expect(art.props.reduced).toBe(true);
  expect(tree.root.findAll(n=>n.props.pointerEvents==='none'&&n.findAll(child=>child.props.testID==='district-art').length>0).length).toBeGreaterThan(0);
  expect(tree.root.findAll(n=>n.props.testID==='district-header')[0].props.scenic).toBe(true);
  expect(StyleSheet.flatten(root.props.style).backgroundColor).toBe(DISTRICT_COLORS[district][0]);
  await act(async()=>art.props.onFailure());expect(tree.root.findAll(n=>n.props.testID==='district-art')).toHaveLength(0);
  expect(tree.root.findAll(n=>n.props.testID==='content').length).toBeGreaterThan(0);
});
it('does not create a graphics context for an unfocused destination',async()=>{
  mockFocused=false;
  await act(async()=>{tree=TestRenderer.create(React.createElement(DistrictScreen,{district:'HQ',title:'HQ',children:React.createElement(View)}));});
  const root=tree.root.findAll(n=>n.type===View&&n.props.testID==='district-screen-HQ')[0];
  await act(async()=>root.props.onLayout({nativeEvent:{layout:{width:430}}}));
  expect(tree.root.findAll(n=>n.props.testID==='district-art')).toHaveLength(0);
});
it('wraps four headline values into pairs on narrow screens instead of clipping them',async()=>{
  jest.spyOn(require('react-native'),'useWindowDimensions').mockReturnValue({width:320,height:740,scale:1,fontScale:1});
  await act(async()=>{tree=TestRenderer.create(React.createElement(DistrictStats,{items:[{value:'Growth',label:'Phase'},{value:'$1.2B/s',label:'Income'},{value:'100',label:'Reputation'},{value:'20',label:'Tokens'}]}));});
  const root=tree.root.findAll(n=>n.type===View&&n.props.testID==='district-stats')[0];
  expect(root.findAll(n=>n.type===View&&StyleSheet.flatten(n.props.style)?.flexBasis==='40%')).toHaveLength(4);
  expect(JSON.stringify(tree.toJSON())).toContain('$1.2B/s');
});
it('keeps statistics unframed and labels localized for RTL languages',async()=>{
  await setLanguage('ar');
  await act(async()=>{tree=TestRenderer.create(React.createElement(DistrictStats,{items:[{value:'$5.0K',label:'Net Worth'},{value:'$10/s',label:'Income',ink:'good'}]}));});
  const root=tree.root.findAll(n=>n.type===View&&n.props.testID==='district-stats')[0];
  expect(StyleSheet.flatten(root.props.style).backgroundColor).toBeUndefined();
  const json=JSON.stringify(tree.toJSON());expect(json).toContain('$5.0K');expect(json).not.toContain('Net Worth');
});
