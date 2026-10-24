import AsyncStorage from '@react-native-async-storage/async-storage';
import { useGuidePreferences } from './useGuidedView';

jest.mock('../store/gameStore', () => ({ useGameStore: jest.fn() }));
beforeEach(async () => {
  jest.restoreAllMocks();
  await AsyncStorage.clear();
  useGuidePreferences.setState({ mode: 'auto' });
});

it('persists only a presentation choice, separately from the game save', async () => {
  useGuidePreferences.getState().setMode('full');
  await Promise.resolve();
  const saved = JSON.parse((await AsyncStorage.getItem('business-empire-guidance'))!);
  expect(saved.state).toEqual({ mode: 'full' });
  useGuidePreferences.setState({ mode: 'auto' });
  await AsyncStorage.setItem('business-empire-guidance', JSON.stringify(saved));
  await useGuidePreferences.persist.rehydrate();
  expect(useGuidePreferences.getState().mode).toBe('full');
});

it('validates a damaged preference without affecting startup', async () => {
  await AsyncStorage.setItem('business-empire-guidance', JSON.stringify({ state: { mode: 'invalid', money: 0 }, version: 0 }));
  await useGuidePreferences.persist.rehydrate();
  expect(useGuidePreferences.getState().mode).toBe('auto');
  expect(useGuidePreferences.getState()).not.toHaveProperty('money');
});

it('does not overwrite an explicit choice when a delayed hydration completes', async () => {
  let resolve!: (value: string) => void;
  jest.spyOn(AsyncStorage, 'getItem').mockReturnValueOnce(new Promise(r => { resolve = r; }));
  const pending = useGuidePreferences.persist.rehydrate();
  useGuidePreferences.getState().setMode('full');
  resolve(JSON.stringify({ state: { mode: 'guided' }, version: 0 }));
  await pending;
  expect(useGuidePreferences.getState().mode).toBe('full');
});

it('still accepts a choice when preference storage is unavailable', async () => {
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk unavailable'));
  useGuidePreferences.getState().setMode('guided');
  await Promise.resolve();
  expect(useGuidePreferences.getState().mode).toBe('guided');
});
