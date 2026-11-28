import React from 'react';
import TestRenderer,{act,type ReactTestRenderer} from 'react-test-renderer';
import {Platform,Pressable,ScrollView,Text,View,StyleSheet} from 'react-native';
import {T3D} from './T3D';
import {Btn3D} from './Btn3D';
import {IconBtn3D} from './IconBtn3D';
import {Modal3D} from './Modal3D';
import {dialogBodyLimit} from './dialogLayout';
import {Surface3D} from './Surface3D';
import {Bar3D} from './Bar3D';
import {Tabs3D} from './Tabs3D';
import {type3d} from '../../theme/skin';

jest.mock('../GameModal',()=>({GameModal:(props:any)=>require('react').createElement(require('react-native').View,{...props,testID:'native-dialog'})}));
jest.mock('../ui/Toast',()=>({ToastPortal:()=>null}));
jest.mock('../../hooks/useReducedMotion',()=>({useReducedMotion:()=>true}));
jest.mock('../../theme/haptics',()=>({haptics:{tap:jest.fn()}}));
jest.mock('react-native-safe-area-context',()=>({useSafeAreaInsets:()=>({top:24,bottom:12,left:0,right:0})}));
let tree:ReactTestRenderer|undefined;
beforeEach(()=>{jest.spyOn(console,'error').mockImplementation(()=>{});});
afterEach(async()=>{if(tree)await act(async()=>tree!.unmount());tree=undefined;jest.restoreAllMocks();});

it('uses clear unstroked type for shared body, headings, numbers and controls',async()=>{
  for(const variant of ['body','caption','heading','button','value']as const){
    expect(type3d[variant].fontFamily).toMatch(/^Nunito_/);expect(type3d[variant].stroke).toBe(0);
  }
  await act(async()=>{tree=TestRenderer.create(React.createElement(T3D,{variant:'body',size:12,children:'Readable copy'}));});
  const text=tree!.root.findAll(n=>n.type===Text&&n.props.children==='Readable copy')[0];
  expect(StyleSheet.flatten(text.props.style).lineHeight).toBe(17);
});
it('presents bounded progress values to assistive technology',async()=>{
  await act(async()=>{tree=TestRenderer.create(React.createElement(Bar3D,{value:1.5,label:'Progress'}));});
  const bar=tree!.root.findAll(n=>n.props.accessibilityRole==='progressbar')[0];
  expect(bar.props.accessibilityValue).toEqual({min:0,max:100,now:100});
  await act(async()=>tree!.update(React.createElement(Bar3D,{value:NaN})));
  expect(tree!.root.findAll(n=>n.props.accessibilityRole==='progressbar')[0].props.accessibilityValue.now).toBe(0);
});
it('groups screen tabs in a themed track while retaining their selection semantics',async()=>{
  const onChange=jest.fn();
  await act(async()=>{tree=TestRenderer.create(React.createElement(Tabs3D,{tabs:[{key:'a',label:'Overview'},{key:'b',label:'Details'}],active:'a',onChange}));});
  const track=tree!.root.findAll(n=>n.props.accessibilityRole==='tablist')[0];
  expect(StyleSheet.flatten(track.props.style).backgroundColor).toBeTruthy();
  const tabs=tree!.root.findAll(n=>n.props.accessibilityRole==='tab'&&typeof n.props.onPress==='function');
  expect(tabs[0].props.accessibilityState.selected).toBe(true);
  await act(async()=>tabs[1].props.onPress());expect(onChange).toHaveBeenCalledWith('b');
});
it('uses the rendered font size when computing line height for custom control labels',async()=>{
  await act(async()=>{tree=TestRenderer.create(React.createElement(T3D,{variant:'body',size:12,style:{fontSize:20},children:'Two-line label'}));});
  const text=tree!.root.findAll(n=>n.type===Text&&n.props.children==='Two-line label')[0];
  expect(StyleSheet.flatten(text.props.style).fontSize).toBe(20);
  expect(StyleSheet.flatten(text.props.style).lineHeight).toBe(28);
});
it('keeps long button descriptions readable and icons out of the shrinking label column',async()=>{
  await act(async()=>{tree=TestRenderer.create(React.createElement(Btn3D,{label:'Upgrade hospital',sublabel:'Treat wounded troops after the battle',size:'xs',icon:React.createElement(View,{testID:'action-icon'}),onPress:jest.fn()}));});
  const subtitle=tree!.root.findAll(n=>n.type===Text&&n.props.children==='Treat wounded troops after the battle')[0];
  expect(subtitle.props.numberOfLines).toBe(2);
  const icon=tree!.root.findAll(n=>n.type===View&&n.props.testID==='action-icon')[0];
  expect(StyleSheet.flatten(icon.parent!.props.style).flexShrink).toBe(0);
  const button=tree!.root.findAll(n=>n.props.accessibilityRole==='button')[0];
  expect(button.props.hitSlop.top).toBeGreaterThan(0);
});
it('preserves disabled and muted button semantics',async()=>{
  const onPress=jest.fn();
  await act(async()=>{tree=TestRenderer.create(React.createElement(Btn3D,{label:'Buy',disabled:true,onPress}));});
  let button=tree!.root.findAll(n=>n.props.accessibilityRole==='button')[0];
  expect(button.props.onPress).toBeUndefined();expect(button.props.accessibilityState.disabled).toBe(true);
  await act(async()=>tree!.update(React.createElement(Btn3D,{label:'Buy',muted:true,onPress})));
  button=tree!.root.findAll(n=>n.props.accessibilityRole==='button')[0];await act(async()=>button.props.onPress());expect(onPress).toHaveBeenCalledTimes(1);
});
it('gives compact icon controls a usable touch target without changing their face dimensions',async()=>{
  await act(async()=>{tree=TestRenderer.create(React.createElement(IconBtn3D,{size:32,icon:React.createElement(View),onPress:jest.fn(),accessibilityLabel:'Close'}));});
  const button=tree!.root.findAll(n=>n.props.hitSlop===6&&n.props.accessibilityRole==='button')[0];expect(button.props.hitSlop).toBe(6);
});
it('makes frame ornaments opt-in',async()=>{
  await act(async()=>{tree=TestRenderer.create(React.createElement(Surface3D,{material:'paper',texture:true,children:React.createElement(View)}));});
  const ordinary=JSON.stringify(tree!.toJSON());
  await act(async()=>tree!.update(React.createElement(Surface3D,{material:'paper',texture:true,ornament:true,children:React.createElement(View)})));
  expect(JSON.stringify(tree!.toJSON()).length).toBeGreaterThan(ordinary.length);
});
it.each([[740,460,80,24,12,460],[390,460,80,24,12,146],[800,180,80,0,0,180]])('bounds dialog scrolling at height %s',(height,requested,footer,top,bottom,expected)=>{
  expect(dialogBodyLimit(height,requested,footer,top,bottom)).toBe(expected);
});
it('reserves the measured header height for wrapped titles and larger type',()=>{
  expect(dialogBodyLimit(500,460,100,24,12,120)).toBe(180);
  expect(dialogBodyLimit(500,460,100,24,12,60)).toBe(240);
});
it('keeps required dialogs non-dismissible by system back and preserves explicit close actions',async()=>{
  const close=jest.fn();
  await act(async()=>{tree=TestRenderer.create(React.createElement(Modal3D,{visible:true,title:'Daily Bonus',dismissible:false,onClose:close,children:React.createElement(Text,null,'Reward')}));});
  let dialog=tree!.root.findAll(n=>n.type===View&&n.props.testID==='native-dialog')[0];
  dialog.props.onRequestClose();expect(close).not.toHaveBeenCalled();
  await act(async()=>tree!.update(React.createElement(Modal3D,{visible:true,title:'Daily Bonus',onClose:close,children:React.createElement(Text,null,'Reward')})));
  dialog=tree!.root.findAll(n=>n.type===View&&n.props.testID==='native-dialog')[0];expect(dialog.props.onRequestClose).toBe(close);
  const button=tree!.root.findAll(n=>n.props.accessibilityLabel==='Close'&&typeof n.props.onPress==='function').at(-1)!;
  await act(async()=>button.props.onPress());expect(close).toHaveBeenCalledTimes(1);
});
it('mounts dialog bodies immediately without a screen-loading overlay',async()=>{
  await act(async()=>{tree=TestRenderer.create(React.createElement(Modal3D,{visible:true,title:'Property',children:React.createElement(Text,{testID:'immediate-body'},'Details')}));});
  expect(tree!.root.findAll(n=>n.props.testID==='immediate-body').length).toBeGreaterThan(0);
  expect(tree!.root.findAll(n=>n.props.testID==='transition-veil')).toHaveLength(0);
});
it('keeps dialog bodies and actions scrollable without visible scrollbars',async()=>{
  await act(async()=>{tree=TestRenderer.create(React.createElement(Modal3D,{visible:true,title:'Details',scrollable:true,footer:React.createElement(Text,null,'Continue'),children:React.createElement(Text,null,'Details content')}));});
  const scrolls=tree!.root.findAll(node=>node.type===ScrollView);
  expect(scrolls).toHaveLength(2);
  for(const scroll of scrolls){
    expect(scroll.props.showsVerticalScrollIndicator).toBe(false);
    expect(scroll.props.showsHorizontalScrollIndicator).toBe(false);
    expect(scroll.props.scrollEnabled).not.toBe(false);
  }
});
it('preserves dialog content and input state when body scrolling is enabled by overflow', async () => {
  const unmounted = jest.fn();
  function Form() {
    React.useEffect(() => unmounted, []);
    return React.createElement(Text, null, 'Form');
  }
  await act(async () => {
    tree = TestRenderer.create(React.createElement(Modal3D, {
      visible: true, title: 'Project', maxBodyHeight: 180, children: React.createElement(Form),
    }));
  });
  const body = () => tree!.root.findAll(node => node.type === ScrollView && node.props.testID === 'dialog-body')[0];
  expect(body().props.scrollEnabled).toBe(false);
  await act(async () => body().props.onContentSizeChange(320, 500));
  expect(body().props.scrollEnabled).toBe(true);
  expect(unmounted).not.toHaveBeenCalled();
});

it.each(['text','icon'] as const)('shows the %s button focus ring only for keyboard interaction',async kind=>{
  jest.replaceProperty(Platform,'OS','web');
  const props={onPress:jest.fn(),testID:'focus-control'};
  await act(async()=>{tree=TestRenderer.create(kind==='text'
    ? React.createElement(Btn3D,{...props,label:'Return to town'})
    : React.createElement(IconBtn3D,{...props,shape:'circle',icon:React.createElement(View)}));});
  const button=()=>tree!.root.findAll(n=>n.props.testID==='focus-control'&&typeof n.props.onPointerDown==='function')[0];
  const outline=()=>StyleSheet.flatten(button().props.style).outlineWidth ?? 0;
  const pointerTarget={matches:jest.fn(()=>false)};
  await act(async()=>button().props.onFocus({currentTarget:pointerTarget}));
  expect(pointerTarget.matches).toHaveBeenCalledWith(':focus-visible');
  expect(outline()).toBe(0);
  const keyboardTarget={matches:()=>true};
  await act(async()=>button().props.onFocus({currentTarget:keyboardTarget}));
  expect(outline()).toBe(2);
  expect(StyleSheet.flatten(button().props.style).borderRadius).toBeGreaterThan(0);
  await act(async()=>button().props.onPointerDown());
  expect(outline()).toBe(0);
  await act(async()=>button().props.onKeyDown({key:'Enter',target:keyboardTarget,currentTarget:keyboardTarget}));
  expect(outline()).toBe(2);
  await act(async()=>button().props.onBlur());
  expect(outline()).toBe(0);
});
