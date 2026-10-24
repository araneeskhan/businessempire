import React from 'react';
import Renderer,{act,type ReactTestRenderer} from 'react-test-renderer';
import {StyleSheet} from 'react-native';
import {DistrictReadout,type HubMetric} from './DistrictReadout';
import {setLanguage,t} from '../../i18n';

let tree:ReactTestRenderer|undefined;
const byProp=(key:string,value:string)=>tree!.root.findAll(node=>node.props[key]===value);
const metrics:HubMetric[]=[{label:'Heat',value:'72/100',warning:true,progress:.72},{label:'Energy',value:'10/20'},{label:'Dirty Money',value:'$25.0K'}];
async function render(district:React.ComponentProps<typeof DistrictReadout>['district'],rows=metrics){
  await act(async()=>{tree=Renderer.create(React.createElement(DistrictReadout,{district,metrics:rows}));});
}
afterEach(async()=>{if(tree)await act(async()=>tree!.unmount());tree=undefined;await setLanguage('en');});
it.each(['Army','Crime','Legal','Portfolio','HQ','City','Square'] as const)('keeps the %s readout literal and non-interactive',async district=>{
  await render(district);expect(byProp('testID',`district-readout-${district}`)).not.toHaveLength(0);
  expect(JSON.stringify(tree!.toJSON())).toContain('$25.0K');
  expect(tree!.root.findAll(node=>typeof node.props.onPress==='function')).toHaveLength(0);
  expect(byProp('testID','district-metric-2')).not.toHaveLength(0);
});
it('uses explicit, bounded real gauge values and never derives progress from formatted text',async()=>{
  await render('Crime');let gauge=byProp('accessibilityRole','progressbar')[0];
  expect(gauge.props.accessibilityValue.now).toBe(72);
  expect(gauge.props['aria-valuenow']).toBe(72);
  await act(async()=>tree!.update(React.createElement(DistrictReadout,{district:'Legal',metrics:[{label:'Trust',value:'999/100',progress:12}]})));
  gauge=byProp('accessibilityRole','progressbar')[0];expect(gauge.props.accessibilityValue.now).toBe(100);
  await act(async()=>tree!.update(React.createElement(DistrictReadout,{district:'Crime',metrics:[{label:'Heat',value:'72/100',progress:NaN}]})));
  expect(byProp('accessibilityRole','progressbar')).toHaveLength(0);
});
it('localizes labels and meter accessibility without mirroring or translating numeric content',async()=>{
  await setLanguage('ar');await render('Crime');
  const root=byProp('testID','district-readout-Crime')[0];
  expect(StyleSheet.flatten(root.props.style).direction??root.props.dir).toBe('rtl');
  expect(byProp('accessibilityRole','progressbar')[0].props.accessibilityLabel).toBe(t('Heat'));
  expect(JSON.stringify(tree!.toJSON())).toContain('72/100');
});
it('does not render a readout when no data is available',async()=>{await render('Army',[]);expect(tree!.toJSON()).toBeNull();});
it.each(['es','fr','pt-BR','zh-Hans','it','tr','ar','hi','ur'] as const)('covers the command and trust labels in %s',async language=>{
  await setLanguage(language);for(const label of ['Power','Wounded','Defenses','Trust','Vault'])expect(t(label)).not.toBe(label);
});
