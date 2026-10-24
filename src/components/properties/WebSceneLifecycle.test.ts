import React from 'react';
import Renderer,{act,type ReactTestRenderer} from 'react-test-renderer';
import {TownScene} from '../town/TownScene.web';
import {createDistrictScene} from './PropertyScene.web';

const mockRenderers:any[]=[];
const mockEngine=(renderer:any)=>({start:jest.fn(),stop:jest.fn(),dispose:()=>renderer.dispose(),setLots:jest.fn(),highlight:jest.fn()});
jest.mock('three',()=>({WebGLRenderer:jest.fn().mockImplementation(()=>{
  const renderer={setPixelRatio:jest.fn(),setSize:jest.fn(),dispose:jest.fn(),forceContextLoss:jest.fn()};mockRenderers.push(renderer);return renderer;
})}));
jest.mock('../town/townEngine',()=>({createTownEngine:(renderer:any)=>mockEngine(renderer)}));
jest.mock('../town/useTownLifecycle',()=>({useTownLifecycle:()=>({current:true})}));
jest.mock('./usePropertyLifecycle',()=>({usePropertyLifecycle:()=>({current:true})}));
jest.mock('../ui3d/ScreenTransition',()=>({useTransitionReady:()=>mockReady}));
const mockReady=()=>{};
let tree:ReactTestRenderer|undefined;
const initialWindow=Object.getOwnPropertyDescriptor(globalThis,'window'),initialDocument=Object.getOwnPropertyDescriptor(globalThis,'document');
beforeEach(()=>{
  mockRenderers.length=0;jest.spyOn(console,'error').mockImplementation(()=>{});
  Object.defineProperty(globalThis,'window',{configurable:true,value:{devicePixelRatio:1}});
  Object.defineProperty(globalThis,'document',{configurable:true,value:{hidden:false,addEventListener:jest.fn(),removeEventListener:jest.fn()}});
});
afterEach(async()=>{
  if(tree)await act(async()=>tree!.unmount());tree=undefined;jest.restoreAllMocks();
  for(const [key,descriptor]of [['window',initialWindow],['document',initialDocument]]as const){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete (globalThis as any)[key];}
});
it.each(['town','district'])('releases the %s browser graphics context on unmount, not on same-canvas resize',async kind=>{
  const Scene:any=kind==='town'?TownScene:createDistrictScene(mockEngine as any);
  const canvas={addEventListener:jest.fn(),removeEventListener:jest.fn()};
  const props={width:320,height:740,active:true,reduced:true,dark:false,district:'HQ',lots:[],onSelect:jest.fn(),onMarkers:jest.fn(),onFailure:jest.fn()};
  await act(async()=>{tree=Renderer.create(React.createElement(Scene,props),{createNodeMock:()=>canvas});});
  expect(mockRenderers).toHaveLength(1);
  await act(async()=>tree!.update(React.createElement(Scene,{...props,width:430})));
  expect(mockRenderers).toHaveLength(2);expect(mockRenderers[0].dispose).toHaveBeenCalledTimes(1);
  expect(mockRenderers[0].forceContextLoss).not.toHaveBeenCalled();expect(mockRenderers[1].forceContextLoss).not.toHaveBeenCalled();
  await act(async()=>tree!.unmount());tree=undefined;
  expect(mockRenderers[1].dispose).toHaveBeenCalledTimes(1);expect(mockRenderers[1].forceContextLoss).toHaveBeenCalledTimes(1);
  expect(props.onFailure).not.toHaveBeenCalled();
});
