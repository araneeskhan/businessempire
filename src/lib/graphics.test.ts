jest.mock('./sentry', () => ({ captureException: jest.fn() }));
import { prepareNativeGL, renderSceneFrame } from './graphics';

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
