/**
 * ConfirmDialog — small centered modal for destructive / irreversible actions.
 *
 * Use for: prestige reset · firing crew · taking loans · selling assets at a loss.
 * NOT for game events (use EventModal) or info display (use AppBottomSheet).
 *
 * Anatomy: title · description · [Cancel] [Confirm] buttons
 * Variant 'danger' = red confirm button. 'warning' = orange confirm button.
 *
 * Built on `Modal3D`, same as every other dialog in the app (DailyBonusModal,
 * OfflineEarningsModal, ProfileModal's sub-dialogs). This used to be a bespoke
 * `Modal` with a hand-rolled cream (`#FFF5E4`) card and a separate flat-color
 * header bar — the only dialog in the app not on the skin v1 3D system, which
 * is why it read as visually foreign next to everything around it.
 *
 * It also had a real layout bug: each button sat in a `flex:1` wrapper, but
 * neither button was told `fullWidth`, so Btn3D defaulted to sizing itself to
 * its own label (`alignSelf: 'flex-start'`) instead of stretching to fill
 * that wrapper. A short label like "Cancel" happened to fit; a longer one
 * like "Reset Everything" rendered at its full intrinsic width regardless of
 * the space available and spilled off the card — and off the screen. `Btn3D`
 * with `fullWidth` truncates gracefully instead (see ArmyScreen's "Abort
 * upgrade — no refund" for an existing long label that already does this).
 *
 * Same exported props as before — every call site (Settings, Profile,
 * Finance, Transportation) needed zero changes.
 */
import React, { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { Icons } from '../../theme/icons';
import { haptics } from '../../theme/haptics';
import { Modal3D, Slot3D, Btn3D, Body } from '../ui3d';
import type { MaterialName } from '../../theme/skin';

interface ConfirmDialogProps {
  visible: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning';
}

const VARIANT_MATERIAL: Record<'danger' | 'warning', MaterialName> = {
  danger: 'red',
  warning: 'orange',
};

export function ConfirmDialog({
  visible, onConfirm, onCancel,
  title, description,
  confirmLabel = 'Confirm',
  cancelLabel  = 'Cancel',
  variant = 'danger',
}: ConfirmDialogProps) {
  useEffect(() => {
    if (visible) haptics.warning();
  }, [visible]);

  const material = VARIANT_MATERIAL[variant];
  const IconComp = variant === 'danger' ? Icons.error : Icons.warning;

  return (
    <Modal3D
      visible={visible}
      onClose={onCancel}
      title={title}
      headerTone={material}
      tone="steel"
      maxWidth={360}
      footer={
        <View style={s.actions}>
          <Btn3D label={cancelLabel} material="slate" fullWidth onPress={onCancel} style={s.flex1} />
          <Btn3D label={confirmLabel} material={material} fullWidth onPress={onConfirm} style={s.flex1} />
        </View>
      }
    >
      <View style={s.iconWrap}>
        <Slot3D size={56} material={material} icon={<IconComp size={26} color="#FFFFFF" />} />
      </View>
      <Body align="center" size={14}>{description}</Body>
    </Modal3D>
  );
}

const s = StyleSheet.create({
  iconWrap: { alignItems: 'center', paddingVertical: 4 },
  actions: { flexDirection: 'row', gap: 10 },
  flex1: { flex: 1 },
});

export default ConfirmDialog;
