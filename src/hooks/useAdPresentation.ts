import { useSyncExternalStore } from 'react';
import { getAdPresentation, subscribeAdPresentation } from '../lib/adPresentation';

export function useAdPresentation() {
  return useSyncExternalStore(subscribeAdPresentation, getAdPresentation, getAdPresentation);
}
