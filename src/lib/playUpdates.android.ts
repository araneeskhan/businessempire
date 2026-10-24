import { Linking } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import type { PlayUpdateAdapter, PlayUpdateEvent, PlayUpdateInfo } from './playUpdateTypes';

interface NativeUpdates {
  checkAsync(): Promise<PlayUpdateInfo>;
  startAsync(): ReturnType<PlayUpdateAdapter['start']>;
  completeAsync(): Promise<void>;
  addListener(event: 'onUpdateState', listener: (value: PlayUpdateEvent) => void): { remove(): void };
}
const native = __DEV__ ? null : requireOptionalNativeModule<NativeUpdates>('EmpirePlayUpdates');
export const playUpdates: PlayUpdateAdapter | null = native ? {
  check: () => native.checkAsync(),
  start: () => native.startAsync(),
  complete: () => native.completeAsync(),
  openStore: () => Linking.openURL('https://play.google.com/store/apps/details?id=com.businessempire.app'),
  subscribe(listener) { const subscription = native.addListener('onUpdateState', listener); return () => subscription.remove(); },
} : null;
