export type AdPresentation = 'idle' | 'loading' | 'showing' | 'confirming';

let presentation: AdPresentation = 'idle';
const listeners = new Set<() => void>();

export const getAdPresentation = () => presentation;
export function subscribeAdPresentation(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function setAdPresentation(next: AdPresentation) {
  if (presentation === next) return;
  presentation = next;
  listeners.forEach(listener => listener());
}
