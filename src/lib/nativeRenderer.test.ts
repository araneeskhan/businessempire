import * as THREE from 'three';
import { createNativeRenderer } from './graphics';

jest.mock('./sentry',()=>({captureException:jest.fn()}));
jest.mock('three',()=>({WebGLRenderer:jest.fn().mockImplementation(({context})=>{
  // Exercise the constructor's capability-query contract from the production stack.
  for(const shader of [context.VERTEX_SHADER,context.FRAGMENT_SHADER]){
    for(const precision of [context.HIGH_FLOAT,context.MEDIUM_FLOAT]){
      if(!Number.isFinite(context.getShaderPrecisionFormat(shader,precision).precision))throw new Error('Invalid precision');
    }
  }
  return {setSize:jest.fn()};
})}));

beforeEach(()=>jest.clearAllMocks());
it.each([undefined,null])('prepares incomplete GPU query results before constructing every native renderer (%s)',format=>{
  const gl:any={drawingBufferWidth:720,drawingBufferHeight:1280,pixelStorei:jest.fn(),
    VERTEX_SHADER:0x8B31,FRAGMENT_SHADER:0x8B30,HIGH_FLOAT:0x8DF2,MEDIUM_FLOAT:0x8DF1,
    getShaderPrecisionFormat:jest.fn(()=>format)};
  const renderer=createNativeRenderer(gl);
  expect(THREE.WebGLRenderer).toHaveBeenCalledWith(expect.objectContaining({context:gl,antialias:false}));
  expect(renderer.setSize).toHaveBeenCalledWith(720,1280,false);
  expect(gl.canvas.getContext()).toBe(gl);
});
it('keeps a lost context out of Three.js and leaves the caller able to use its fallback',()=>{
  const gl={drawingBufferWidth:720,drawingBufferHeight:1280,pixelStorei:jest.fn(),isContextLost:()=>true};
  expect(()=>createNativeRenderer(gl)).toThrow('Native graphics context is lost');
  expect(THREE.WebGLRenderer).not.toHaveBeenCalled();
});
