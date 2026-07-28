/**
 * Business Empire — Design System Component Library
 *
 * This file defines the PUBLIC API surface of every DS component.
 * Import from here, not individual files: `import { Btn, Card } from '../components/ds'`
 *
 * BANNED outside this library:
 *   - Raw <Pressable> with custom styles (use Btn or Card)
 *   - Raw <Text> for money/% values without fontVariant: tabular-nums (use Money or Stat)
 *   - Inline gradient backgrounds (use HeroCard or Card with variant)
 *   - Arbitrary colors (use semantic tokens from tokens.ts only)
 */

export { Money }          from './Money';
export { Stat }           from './Stat';
export { Card }           from './Card';
export { Btn }            from './Btn';
export { Pill }           from './Pill';
export { ProgressBar }    from './ProgressBar';
export { SegmentedCtrl }  from './SegmentedCtrl';
export { HeroCard }       from './HeroCard';
export { ListRow }        from './ListRow';
export { EmptyState }     from './EmptyState';
export { Toast }          from './Toast';
