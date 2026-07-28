import React from 'react';
import { Pressable, StyleProp, ViewStyle } from 'react-native';
import { PRESS_DELAY_MS } from '../../theme/skin';

interface Props {
  onPress?: () => void;
  onLongPress?: () => void;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
  scale?: number;
  disabled?: boolean;
}

export function PressableScale({
  onPress, onLongPress, style, children, disabled = false,
}: Props) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      // NOT delayPressIn — that is not a Pressable prop and was being ignored,
      // so the press visual fired instantly and read as jitter while scrolling.
      unstable_pressDelay={PRESS_DELAY_MS}
      style={({ pressed }) => [
        style,
        { opacity: pressed ? 0.85 : 1 }
      ]}
    >
      {children}
    </Pressable>
  );
}
