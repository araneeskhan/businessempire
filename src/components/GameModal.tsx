import React from 'react';
import { Modal, type ModalProps } from 'react-native';
import { useBannerBlocker } from '../hooks/useBannerPlacement';

/** Native dialogs suspend underlying banner inventory, including nested dialogs. */
export function GameModal(props: ModalProps) {
  useBannerBlocker(props.visible !== false);
  return <Modal {...props} />;
}
