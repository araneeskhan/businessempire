import React from 'react';
import { View, StyleSheet } from 'react-native';

import { Modal3D } from './ui3d/Modal3D';
import { Well } from './ui3d/Surface3D';
import { Slot3D } from './ui3d/Slot3D';
import { Btn3D } from './ui3d/Btn3D';
import { Icon3D } from './ui3d/Icon3D';
import { Value, Body, Caption } from './ui3d/T3D';

/**
 * "We sent you an email" — the one dialog for all three cases that send one.
 *
 * ── ⚠️ WHY THIS IS A DIALOG AND NOT AN INLINE BANNER ───────────────────────
 *
 * All three flows below end with the player LEAVING THE APP: the next step is
 * in their inbox, not on this screen. A 12px caption above a button is the
 * wrong weight for an instruction to go somewhere else, and it was worse than
 * that in practice — AuthScreen set the banner text and then called
 * `switchMode`, which clears it in the same handler, so the sign-up
 * confirmation NEVER RENDERED AT ALL. Signing up looked like nothing had
 * happened. A dialog cannot be silently cleared by the next line of a handler
 * and cannot be missed at the bottom of a scroll view.
 *
 * ── ⚠️ IT PRINTS THE ADDRESS IT ACTUALLY SENT TO ───────────────────────────
 *
 * A typo in the email field is the single most common reason "I never got the
 * email", and it is invisible the moment the form is cleared or switched away
 * from. Echoing the address back is what makes that self-diagnosing rather
 * than a support question.
 *
 * ── ⚠️ THE `confirm` COPY MUST NOT SAY "SIGN BACK IN" ──────────────────────
 *
 * It used to. A GUEST has no route to the sign-in screen — Settings hides Sign
 * Out for guests precisely because `signOut()` wipes the local save — so the
 * instruction pointed either at nothing, or at the one button that would
 * destroy the empire they had just tried to save. The real mechanism is the
 * deep link: tapping the confirmation link on this phone hands the tokens to
 * `handleAuthDeepLink`, which establishes the session in place with the local
 * save untouched. The copy says that instead, because that is what happens.
 */
export type CheckEmailKind = 'confirm' | 'reset';

const COPY: Record<CheckEmailKind, {
  title: string; heading: string; body: string; note: string;
}> = {
  confirm: {
    title:   'CONFIRM YOUR EMAIL',
    heading: 'Almost there',
    body:    'We sent a confirmation link to',
    // The mechanism, stated plainly — see the header note above.
    note:    'Open the newest link on the device and app or browser where you signed up. Your local empire stays on this device while you confirm. If the link fails, return to Sign In to resend it.',
  },
  reset: {
    title:   'RESET LINK SENT',
    heading: 'Check your inbox',
    body:    'We sent a password reset link to',
    note:    'Open the newest link on the device and app or browser where you requested it to set a new password. If it has expired, request another. Your old password keeps working until you change it.',
  },
};

export function CheckEmailModal({
  visible, kind, email, onClose,
}: {
  visible: boolean;
  kind: CheckEmailKind;
  /** The address the mail actually went to. Printed back to catch typos. */
  email: string;
  onClose: () => void;
}) {
  const c = COPY[kind];

  return (
    <Modal3D
      visible={visible}
      onClose={onClose}
      title={c.title}
      headerTone="green"
      maxWidth={360}
      footer={
        <Btn3D label="Got it" material="green" size="lg" fullWidth onPress={onClose} />
      }
    >
      <View style={s.body}>
        <Slot3D size={72} material="green" icon={<Icon3D name="mail" size={34} material="paper" />} />

        <Value localize size={20} align="center">{c.heading}</Value>
        <Caption localize size={12} align="center">{c.body}</Caption>

        {/* The address gets its own recess: it is the one thing on this dialog
            the player has to actually READ rather than skim. */}
        <Well contentStyle={s.mailRow} style={s.mailWrap}>
          <Body size={13} align="center" numberOfLines={2}>{email}</Body>
        </Well>

        <Caption localize size={12} align="center">{c.note}</Caption>

        <Caption localize size={11} align="center" ink="muted">
          Nothing in your inbox after a minute or two? Check the spam folder — the
          address above is where it went.
        </Caption>
      </View>
    </Modal3D>
  );
}

const s = StyleSheet.create({
  body:     { alignItems: 'center', gap: 12, paddingVertical: 4 },
  mailWrap: { alignSelf: 'stretch' },
  mailRow:  { paddingHorizontal: 14, paddingVertical: 11, alignItems: 'center' },
});
