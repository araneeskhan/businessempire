import {afterPaint} from './afterPaint';
let frames:Map<number,FrameRequestCallback>,id:number;
const originalRequest=global.requestAnimationFrame,originalCancel=global.cancelAnimationFrame;
beforeEach(()=>{frames=new Map();id=0;global.requestAnimationFrame=callback=>{frames.set(++id,callback);return id;};global.cancelAnimationFrame=key=>{frames.delete(key);};});
afterEach(()=>{global.requestAnimationFrame=originalRequest;global.cancelAnimationFrame=originalCancel;});
const frame=()=>{const next=[...frames];frames.clear();for(const [,callback]of next)callback(16);};
it('gives the shell two frame boundaries without inventing a timer duration',()=>{const ready=jest.fn();afterPaint(ready);frame();expect(ready).not.toHaveBeenCalled();frame();expect(ready).toHaveBeenCalledTimes(1);});
it('cancels before either frame and never runs abandoned work',()=>{const ready=jest.fn(),cancel=afterPaint(ready);frame();cancel();frame();expect(ready).not.toHaveBeenCalled();expect(frames.size).toBe(0);});
