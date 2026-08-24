// ─── New design-system components (v3) ───────────────────────────────────────
export { Card }                  from './Card';
export { StatChip }              from './StatChip';
export { StatTile }              from './StatTile';
export { DashGrid }              from './DashGrid';
export { SectionHeader }         from './SectionHeader';
export { ProgressBar }           from './ProgressBar';
export { SegmentedTabs }         from './SegmentedTabs';
export type { TabItem }          from './SegmentedTabs';
export { AmountText }            from './AmountText';
export { Badge }                 from './Badge';

// ─── Interaction & navigation (v3.1) ─────────────────────────────────────────
export { ToastProvider, ToastPortal, useToast, showToastImperative } from './Toast';
export type { ToastVariant, ToastPayload } from './Toast';

export { Button }                         from './Button';
export type { ButtonVariant, ButtonProps } from './Button';
export { GameButton }                     from './GameButton';

export { BuyMultiplierSelector }          from './BuyMultiplierSelector';

export { AppBottomSheet }                 from './AppBottomSheet';

export { EventModal }                     from './EventModal';
export type { EventModalAction }          from './EventModal';

export { ReportModal }                    from './ReportModal';
export type { ReportSection, ReportLineItem } from './ReportModal';

export { ConfirmDialog }                  from './ConfirmDialog';

export { InlineBanner }                   from './InlineBanner';
export type { BannerSeverity, BannerAction } from './InlineBanner';

export { EmptyState }                     from './EmptyState';
export { Skeleton, SkeletonList }         from './Skeleton';
export { ScreenHeader }                   from './ScreenHeader';
export type { ScreenHeaderVariant }       from './ScreenHeader';

// ─── EmojiIcon (emoji → lucide icon bridge) ──────────────────────────────────
export { EmojiIcon }                from './EmojiIcon';

// ─── Pre-existing components ──────────────────────────────────────────────────
export { PressableScale }        from './PressableScale';
export { GlassCard }             from './GlassCard';
export { TabBadge }              from './TabBadge';
export { Shimmer }               from './Shimmer';
export { ParticleBackground }    from './ParticleBackground';

// ─── Settings primitives ──────────────────────────────────────────────────────
export { SettingsRow }           from './SettingsRow';
export type { SettingsRowProps } from './SettingsRow';
export { SettingsSection }       from './SettingsSection';
