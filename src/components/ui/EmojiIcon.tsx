import React from 'react';
import { Icons, IconName } from '../../theme/icons';
import { EMOJI_ICON_MAP } from '../../theme/emojiIcons';

interface Props {
  emoji: string;
  size?: number;
  color?: string;
  fallback?: IconName;
}

/**
 * Renders a lucide icon corresponding to the given emoji string.
 * Falls back to the `fallback` icon (default: 'star') if no mapping is found.
 */
export function EmojiIcon({ emoji, size = 20, color = '#94A3B8', fallback = 'star' }: Props) {
  const iconKey = EMOJI_ICON_MAP[emoji] ?? fallback;
  const IconComp = Icons[iconKey];
  if (!IconComp) {
    const FallbackComp = Icons[fallback];
    return <FallbackComp size={size} color={color} />;
  }
  return <IconComp size={size} color={color} />;
}
