import { registerToastHandler, showToastImperative } from './toastDispatch';

const payload = { variant: 'info' as const, title: 'Test' };

it('dispatches only while a provider is registered', () => {
  const show = jest.fn();
  const unregister = registerToastHandler(show);
  showToastImperative(payload);
  expect(show).toHaveBeenCalledWith(payload);
  unregister();
  showToastImperative(payload);
  expect(show).toHaveBeenCalledTimes(1);
});

it('does not let an old provider cleanup disconnect its replacement', () => {
  const oldShow = jest.fn();
  const newShow = jest.fn();
  const unregisterOld = registerToastHandler(oldShow);
  const unregisterNew = registerToastHandler(newShow);
  unregisterOld();
  showToastImperative(payload);
  expect(oldShow).not.toHaveBeenCalled();
  expect(newShow).toHaveBeenCalledWith(payload);
  unregisterNew();
});
