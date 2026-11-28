import React from 'react';
import Renderer,{act,type ReactTestRenderer} from 'react-test-renderer';
import {TextInput,Pressable,StyleSheet} from 'react-native';
import {SearchField3D} from './SearchField3D';
import {SurfaceProvider} from './SurfaceContext';
import {setLanguage,t} from '../../i18n';

let tree:ReactTestRenderer|undefined;
beforeEach(()=>{jest.spyOn(console,'error').mockImplementation(()=>{});});
afterEach(async()=>{if(tree)await act(async()=>tree!.unmount());tree=undefined;await setLanguage('en');jest.restoreAllMocks();});
it('preserves controlled input, keyboard search, clear and limits while loading',async()=>{
 const change=jest.fn(),submit=jest.fn();
 await act(async()=>{tree=Renderer.create(React.createElement(SearchField3D,{value:'office',onChangeText:change,onSubmitEditing:submit,loading:true,maxLength:40,accessibilityLabel:'Search properties'}));});
 const input=tree!.root.findAll(n=>n.type===TextInput)[0];expect(input.props.maxLength).toBe(40);expect(input.props.autoCorrect).toBe(false);expect(input.props.returnKeyType).toBe('search');
 expect(StyleSheet.flatten(input.props.style).fontSize).toBe(16);
 await act(async()=>{input.props.onChangeText('mall');input.props.onSubmitEditing();});expect(change).toHaveBeenCalledWith('mall');expect(submit).toHaveBeenCalledTimes(1);
 const clear=tree!.root.findAll(n=>typeof n.props.onPress==='function'&&n.props.accessibilityLabel===t('Clear search'))[0];
 const clearStyle = typeof clear.props.style === 'function' ? clear.props.style({ pressed: false }) : clear.props.style;
 expect(StyleSheet.flatten(clearStyle)).toMatchObject({width:44,height:44});
 await act(async()=>clear.props.onPress());expect(change).toHaveBeenLastCalledWith('');
});
it('updates translated controls and contrast without translating the typed query',async()=>{
 await act(async()=>{tree=Renderer.create(React.createElement(SurfaceProvider,{material:'paper',children:React.createElement(SearchField3D,{value:'My Company',onChangeText:jest.fn(),placeholder:'Search properties'})}));});
 await act(async()=>{await setLanguage('ar');});
 const input=tree!.root.findAll(n=>n.type===TextInput)[0];expect(input.props.value).toBe('My Company');expect(input.props.placeholder).toBe(t('Search properties'));
 expect(StyleSheet.flatten(input.props.style).writingDirection).toBe('rtl');expect(StyleSheet.flatten(input.props.style).color).not.toBe('#FFFFFF');
 expect(StyleSheet.flatten(input.props.style).fontWeight).toBe('600');
 expect(tree!.root.findAll(n=>typeof n.props.onPress==='function'&&n.props.accessibilityLabel===t('Clear search')).length).toBeGreaterThan(0);
});
it('owns focus at the search frame and forwards focus handlers without changing its size',async()=>{
 const focus=jest.fn(),blur=jest.fn();
 await act(async()=>{tree=Renderer.create(React.createElement(SearchField3D,{value:'',onChangeText:jest.fn(),onFocus:focus,onBlur:blur}));});
 const input=tree!.root.findAll(n=>n.type===TextInput)[0];
 const frame=()=>tree!.root.findAll(n=>n.props.testID==='search-field')[0];
 const before=StyleSheet.flatten(frame().props.style);
 await act(async()=>input.props.onFocus({nativeEvent:{}}));
 expect(focus).toHaveBeenCalledTimes(1);expect(StyleSheet.flatten(frame().props.style).borderColor).not.toBe(before.borderColor);
 expect(StyleSheet.flatten(frame().props.style).minHeight).toBe(before.minHeight);
 await act(async()=>input.props.onBlur({nativeEvent:{}}));expect(blur).toHaveBeenCalledTimes(1);
 expect(StyleSheet.flatten(frame().props.style).borderColor).toBe(before.borderColor);
});
