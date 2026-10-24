import React,{useEffect} from 'react';
import Renderer,{act,type ReactTestRenderer} from 'react-test-renderer';
import {Text} from 'react-native';
import {ScreenTransition,useTransitionReady} from './ScreenTransition';
const mockPaints=new Set<()=>void>();let mockReady=()=>{},mockReduced=false;
jest.mock('../../lib/afterPaint',()=>({afterPaint:(callback:()=>void)=>{mockPaints.add(callback);return()=>mockPaints.delete(callback);}}));
jest.mock('../../hooks/useReducedMotion',()=>({useReducedMotion:()=>mockReduced}));
function Scene(){const ready=useTransitionReady();useEffect(()=>{mockReady=ready;},[ready]);return React.createElement(Text,{testID:'heavy-child'},'District');}
let tree:ReactTestRenderer|undefined;
const render=(key:string,wait=true)=>React.createElement(ScreenTransition,{transitionKey:key,label:key,waitForScene:wait,children:React.createElement(Scene)});
const paint=async()=>{const callbacks=[...mockPaints];mockPaints.clear();await act(async()=>{for(const callback of callbacks)callback();});};
const nodes=(id:string)=>tree!.root.findAll(node=>node.props.testID===id);
beforeEach(()=>{jest.useFakeTimers();mockReduced=false;mockPaints.clear();});
afterEach(async()=>{if(tree)await act(async()=>tree!.unmount());tree=undefined;mockPaints.clear();jest.useRealTimers();});
it('paints the shell before mounting heavy content and waits for the real first frame',async()=>{
 await act(async()=>{tree=Renderer.create(render('capital'));});expect(nodes('transition-veil').length).toBeGreaterThan(0);expect(nodes('heavy-child')).toHaveLength(0);
 await paint();expect(nodes('heavy-child').length).toBeGreaterThan(0);expect(nodes('screen-transition')[0].props.accessibilityState.busy).toBe(true);
 await act(async()=>{mockReady();mockReady();});expect(mockPaints.size).toBe(1);await paint();
 expect(nodes('screen-transition')[0].props.accessibilityState.busy).toBe(false);await act(async()=>jest.advanceTimersByTime(150));expect(nodes('transition-veil')).toHaveLength(0);
});
it('rejects a late readiness signal from the previous screen',async()=>{
 await act(async()=>{tree=Renderer.create(render('properties'));});await paint();const previous=mockReady;
 await act(async()=>tree!.update(render('industry')));expect(nodes('heavy-child')).toHaveLength(0);await act(async()=>previous());expect(mockPaints.size).toBe(1);
 await paint();expect(nodes('screen-transition')[0].props.accessibilityState.busy).toBe(true);await act(async()=>mockReady());await paint();expect(nodes('screen-transition')[0].props.accessibilityState.busy).toBe(false);
});
it('does not add a fixed delay to ordinary views or replay on economy updates',async()=>{
 await act(async()=>{tree=Renderer.create(render('warehouse',false));});await paint();await paint();await act(async()=>jest.advanceTimersByTime(150));expect(nodes('transition-veil')).toHaveLength(0);
 await act(async()=>tree!.update(render('warehouse',false)));expect(mockPaints.size).toBe(0);expect(nodes('transition-veil')).toHaveLength(0);
});
it('fails open if a graphics callback never arrives and cancels work on unmount',async()=>{
 await act(async()=>{tree=Renderer.create(render('capital'));});await paint();await act(async()=>jest.advanceTimersByTime(4000));await paint();expect(nodes('screen-transition')[0].props.accessibilityState.busy).toBe(false);
 await act(async()=>tree!.update(render('next')));await act(async()=>tree!.unmount());tree=undefined;expect(mockPaints.size).toBe(0);
});
it('keeps a static loading state and skips movement in reduced motion',async()=>{
 mockReduced=true;await act(async()=>{tree=Renderer.create(render('capital'));});await paint();await act(async()=>mockReady());await paint();expect(nodes('transition-veil')).toHaveLength(0);
});
