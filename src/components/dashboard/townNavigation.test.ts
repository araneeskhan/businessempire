import { isDirectTownEntry, resetTownOnBlur } from '../../navigation/townNavigation';

it('resets the dashboard when leaving and removes the listener on cleanup',()=>{
  let blur=()=>{};
  const unsubscribe=jest.fn(), setParams=jest.fn();
  const addListener=jest.fn((_event:'blur',callback:()=>void)=>{blur=callback;return unsubscribe;});
  const cleanup=resetTownOnBlur({addListener,setParams});
  expect(setParams).not.toHaveBeenCalled();
  blur();expect(setParams).toHaveBeenCalledWith({view:'town'});
  cleanup();expect(unsubscribe).toHaveBeenCalledTimes(1);
});

it('returns directly to town only for the section opened from town',()=>{
  expect(isDirectTownEntry('properties','properties')).toBe(true);
  expect(isDirectTownEntry('industry','properties')).toBe(false);
  expect(isDirectTownEntry('properties')).toBe(false);
});
