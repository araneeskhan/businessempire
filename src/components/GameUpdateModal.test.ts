import React from 'react';
import Renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { GameUpdateModal } from './GameUpdateModal';
import { UPDATE_TRANSLATIONS } from '../i18n/updateCatalog';
jest.mock('../lib/gameUpdates', () => ({ gameUpdates: { dismiss: jest.fn(), accept: jest.fn() } }));
jest.mock('../hooks/useBannerPlacement', () => ({ useBannerBlocker: () => {} }));
jest.mock('../hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 24, bottom: 12, left: 0, right: 0 }) }));
jest.mock('./GameModal', () => ({ GameModal: (props: any) => require('react').createElement(require('react-native').View, props) }));
jest.mock('./ui/Toast', () => ({ ToastPortal: () => null }));
it('keeps update and restart prompts dismissible and the actions visible', async () => {
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});
  let tree: ReactTestRenderer | undefined;
  try {
    const props = { visible: true, state: { phase: 'available' as const, offer: null, busy: false, error: null } };
    await act(async () => { tree = Renderer.create(React.createElement(GameUpdateModal, props)); });
    const text = () => JSON.stringify(tree!.toJSON());
    expect(text()).toContain('Update now'); expect(text()).toContain('Later');
    await act(async () => tree!.update(React.createElement(GameUpdateModal, { ...props, state: { ...props.state, phase: 'ready', error: 'save' } })));
    expect(text()).toContain('Save & restart'); expect(text()).toContain('Your save could not be written.');
  } finally { if (tree) await act(async () => tree!.unmount()); error.mockRestore(); }
});
it('provides every update message in all ten supported languages', () => {
  for (const row of UPDATE_TRANSLATIONS) {
    expect(row).toHaveLength(10);
    expect(row.every(value => value.trim().length > 0)).toBe(true);
  }
});
