jest.mock('./sentry', () => ({ captureException: jest.fn() }));
import { createNativeRenderer, prepareNativeGL, renderSceneFrame } from './graphics';

afterEach(() => jest.restoreAllMocks());
it('skips only unsupported no-op browser unpack flags, not real texture operations', () => {
  const original = jest.fn(), gl = { pixelStorei: original };
  prepareNativeGL(gl); const prepared = gl.pixelStorei; prepareNativeGL(gl);
  expect(gl.pixelStorei).toBe(prepared);
  gl.pixelStorei(0x9241, false); gl.pixelStorei(0x9243, 0);
  expect(original).not.toHaveBeenCalled();
  gl.pixelStorei(0x9240, true); gl.pixelStorei(0x0CF5, 4); gl.pixelStorei(0x9241, true);
  expect(original.mock.calls).toEqual([[0x9240, true], [0x0CF5, 4], [0x9241, true]]);
});
it.each([undefined,null,{}, {precision:NaN}, {precision:Infinity}, {precision:-1,rangeMin:0,rangeMax:0}])(
  'handles a missing or malformed native shader precision result %s without claiming support', format => {
    const gl:any={pixelStorei:jest.fn(),getShaderPrecisionFormat:jest.fn(()=>format)};
    prepareNativeGL(gl);
    expect(gl.getShaderPrecisionFormat(0x8B31,0x8DF2)).toEqual({precision:0,rangeMin:0,rangeMax:0});
    expect(gl.getShaderPrecisionFormat(0x8B30,0x8DF1)!.precision).toBe(0);
  },
);
it('preserves valid precision results, native receiver binding and lower precision support',()=>{
  const medium={precision:10,rangeMin:14,rangeMax:14};
  const gl={pixelStorei:jest.fn(),getShaderPrecisionFormat:jest.fn(function(this:unknown,_shader:number,precision:number):any{
    expect(this).toBe(gl);return precision===0x8DF2?undefined:medium;
  })};
  prepareNativeGL(gl);const query=gl.getShaderPrecisionFormat;prepareNativeGL(gl);
  expect(gl.getShaderPrecisionFormat).toBe(query);
  expect(query(0x8B31,0x8DF2).precision).toBe(0);
  expect(query(0x8B30,0x8DF1)).toBe(medium);
});
it('provides a safe query when the native method is absent without hiding thrown context errors',()=>{
  const missing:any={pixelStorei:jest.fn()};prepareNativeGL(missing);
  expect(missing.getShaderPrecisionFormat(0x8B31,0x8DF2).precision).toBe(0);
  const failure=new Error('context lost');
  const broken={pixelStorei:jest.fn(),getShaderPrecisionFormat:()=>{throw failure;}};prepareNativeGL(broken);
  expect(()=>broken.getShaderPrecisionFormat()).toThrow(failure);
});
it.each([null,{}, {pixelStorei:jest.fn(),drawingBufferWidth:Infinity,drawingBufferHeight:100},
  {pixelStorei:jest.fn(),drawingBufferWidth:100,drawingBufferHeight:0},
  {pixelStorei:jest.fn(),drawingBufferWidth:100,drawingBufferHeight:100,isContextLost:()=>true}])(
  'rejects unavailable contexts before renderer construction',gl=>{
    expect(()=>createNativeRenderer(gl)).toThrow(/Native graphics/);
  },
);
it('recovers a failed shadow frame once without failing the scene', () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  const renderer = { shadowMap: { enabled: true }, render: jest.fn().mockImplementationOnce(() => { throw new Error('framebuffer'); }),
    resetState: jest.fn(), setRenderTarget: jest.fn() };
  const present = jest.fn();
  expect(renderSceneFrame(renderer as any, {} as any, {} as any, present)).toBe(true);
  expect(renderer.shadowMap.enabled).toBe(false);
  expect(renderer.render).toHaveBeenCalledTimes(2);
  expect(present).toHaveBeenCalledTimes(1);
});
it('does not keep retrying a lost context or confuse presentation failure with a shadow failure', () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  const renderer = { shadowMap: { enabled: false }, render: jest.fn(() => { throw new Error('context lost'); }) };
  expect(renderSceneFrame(renderer as any, {} as any, {} as any, jest.fn())).toBe(false);
  expect(renderer.render).toHaveBeenCalledTimes(1);
  const good = { shadowMap: { enabled: true }, render: jest.fn() };
  expect(renderSceneFrame(good as any, {} as any, {} as any, () => { throw new Error('present'); })).toBe(false);
  expect(good.render).toHaveBeenCalledTimes(1);
});
