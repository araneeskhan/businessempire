/**
 * DesignSystemDemo — dev-only visual QA catalogue.
 *
 * Add to your navigator temporarily:
 *   import { DesignSystemDemo } from './src/screens/DesignSystemDemo';
 *   <Tab.Screen name="DS" component={DesignSystemDemo} options={{ title: '🎨 DS' }} />
 */
import React, { useState } from 'react';
import { ScrollView, View, Text, StyleSheet, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';

import {
  bg, border, radius, space, text, typography,
  semantic, accent, gold, gradients,
} from '../theme/tokens';
import { Icons } from '../theme/icons';

import {
  // v3 base kit
  Card, StatChip, StatTile, SectionHeader, ProgressBar,
  SegmentedTabs, AmountText, Badge,
  // v3.1 interaction
  ToastProvider, useToast,

  BuyMultiplierSelector,
  AppBottomSheet,
  EventModal,
  ReportModal,
  ConfirmDialog,
  InlineBanner,
  EmptyState,
  Skeleton, SkeletonList,
  ScreenHeader,
} from '../components/ui';
import { GameButton } from '../components/ui/GameButton';
import { LocalizedText as GameLocalizedText } from "../i18n/LocalizedText";
import { LocalizedText as GameLocalizedText2, LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";



// ─── helpers ──────────────────────────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={ds.section}>
      <Text style={ds.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Row({ children, wrap = false, gap = space.sm, style }: {
  children: React.ReactNode; wrap?: boolean; gap?: number; style?: object;
}) {
  return (
    <View style={[ds.row, wrap && ds.rowWrap, { gap }, style]}>{children}</View>
  );
}

function Label({ children }: { children: string }) {
  return <Text style={ds.label}>{children}</Text>;
}

// ─── toast buttons wrapper (needs useToast inside ToastProvider) ──────────────

function ToastButtons() {
  const { show } = useToast();
  return (
    <Row wrap>
      <GameButton color="blue" label="Success toast"   
        
        onPress={() => show({ variant: 'success', title: 'Goal claimed!', subtitle: '+100 XP', amount: 5000 })} />
      <GameButton color="blue" label="Error toast"     
        
        onPress={() => show({ variant: 'error', title: 'Transaction failed', subtitle: 'Insufficient funds' })} />
      <GameButton color="blue" label="Warning toast"   
        
        onPress={() => show({ variant: 'warning', title: 'Heat rising!', subtitle: '73% — lay low', amount: -2400, dismissAfter: 5000 })} />
      <GameButton color="blue" label="Info toast"      
        
        onPress={() => show({ variant: 'info', title: 'Research complete', subtitle: 'Efficiency II unlocked' })} />
    </Row>
  );
}

// ─── main demo ────────────────────────────────────────────────────────────────

const BUY_OPTS = ['×1', '×5', '×10', '×25', '⭐NEXT'] as const;
const SUB_TABS = [
  { key: 'overview', label: 'Overview', icon: 'home'     as const },
  { key: 'crimes',   label: 'Crimes',   icon: 'target'   as const },
  { key: 'crew',     label: 'Crew',     icon: 'users'    as const },
  { key: 'research', label: 'Research', icon: 'research' as const },
];

function DemoContent() {
  const [activeTab,     setActiveTab]     = useState('overview');
  const [buyOpt,        setBuyOpt]        = useState('×1');
  const [sheetOpen,     setSheetOpen]     = useState(false);
  const [eventOpen,     setEventOpen]     = useState(false);
  const [reportOpen,    setReportOpen]    = useState(false);
  const [confirmOpen,   setConfirmOpen]   = useState(false);
  const [confirmResult, setConfirmResult] = useState<string | null>(null);

  return (
    <ScrollView contentContainerStyle={ds.container} showsVerticalScrollIndicator={false}>

      {/* Hero */}
      <View style={ds.hero}>
        <GameLocalizedText localize style={ds.heroTitle}>Design System v3.1</GameLocalizedText>
        <GameLocalizedText localize style={ds.heroSub}>Business Empire · interaction kit</GameLocalizedText>
      </View>

      {/* ── 1. TOAST ── */}
      <Section title="1 · Toast (fire all 4 variants)">
        <ToastButtons />
      </Section>

      {/* ── 2. BUTTON ── */}
      <Section title="2 · Button">
        <Label>Variants — md size</Label>
        <Row wrap>
          <GameButton color="blue" label="Primary" onPress={() => {}} />
          <GameButton color="blue" label="Secondary" onPress={() => {}} />
          <GameButton color="blue" label="Ghost" onPress={() => {}} />
          <GameButton color="red" label="Danger" onPress={() => {}} />
        </Row>

        <Label>Sizes</Label>
        <Row>
          <GameButton color="blue" label="Small" onPress={() => {}} />
          <GameButton color="blue" label="Medium" onPress={() => {}} />
        </Row>

        <Label>With icon + cost</Label>
        <Row wrap>
          <GameButton color="blue" label="Buy · $5200" onPress={() => {}} />
          <GameButton color="red" label="Rob · -$1500" onPress={() => {}} />
          <GameButton color="blue" label="Invest · $250000" onPress={() => {}} />
        </Row>

        <Label>Section accents</Label>
        <Row wrap>
          {(['home','empire','portfolio','hq','crime'] as const).map(k => (
            <GameButton color="blue" key={k} label={k}  
              
              
              onPress={() => {}} />
          ))}
        </Row>

        <Label>States</Label>
        <Row>
          <View style={{ opacity: 0.5, pointerEvents: 'none' }}><GameButton color="blue" label="Disabled" onPress={() => {}} /></View>
          <View style={{ opacity: 0.5, pointerEvents: 'none' }}><GameButton color="blue" label="Loading…" onPress={() => {}} /></View>
          <View style={{ opacity: 0.5, pointerEvents: 'none' }}><GameButton color="gray" label="Secondary" onPress={() => {}} /></View>
        </Row>

        <Label>Full width</Label>
        <GameButton color="blue" label="Full Width CTA" fullWidth onPress={() => {}} />
      </Section>

      {/* ── 3. BUY MULTIPLIER ── */}
      <Section title="3 · BuyMultiplierSelector">
        <Label>Empire (pink accent)</Label>
        <BuyMultiplierSelector
          options={BUY_OPTS}
          value={buyOpt}
          onChange={setBuyOpt}
          
        />
        <Label>Crime (red accent) — scrollable</Label>
        <BuyMultiplierSelector
          options={['×1','×5','×10','×25','×50','×100','⭐NEXT']}
          value={buyOpt}
          onChange={setBuyOpt}
          
          scrollable
        />
      </Section>

      {/* ── 4. MODALS ── */}
      <Section title="4 · Modals & Sheets">
        <Row wrap>
          <GameButton color="blue" label="AppBottomSheet"  
            onPress={() => setSheetOpen(true)} />
          <GameButton color="blue" label="EventModal"  
            onPress={() => setEventOpen(true)} />
          <GameButton color="blue" label="ReportModal"  
            onPress={() => setReportOpen(true)} />
          <GameButton color="red" label="ConfirmDialog"  
            onPress={() => { setConfirmResult(null); setConfirmOpen(true); }} />
        </Row>
        {confirmResult && (
          <GameLocalizedText2 localize style={[typography.caption, { color: semantic.positive, marginTop: space.xs }]}><GameLocalizedMessage message={"ConfirmDialog result: {{v1}}"} values={{v1: (confirmResult)}} /></GameLocalizedText2>
        )}
      </Section>

      {/* ── 5. INLINE BANNER ── */}
      <Section title="5 · InlineBanner">
        <InlineBanner
          severity="negative"
          icon="heat"
          title="You're in custody!"
          subtitle="Pay bail or wait 4 hours for release."
          actions={[
            { label: 'Post Bail',  variant: 'primary', onPress: () => {} },
            { label: 'Lawyer Up', variant: 'secondary', onPress: () => {} },
          ]}
          style={{ marginBottom: space.sm }}
        />
        <InlineBanner
          severity="warning"
          icon="timer"
          title="Witness disappears in"
          countdownEndsAt={Date.now() + 4 * 60 * 1000}
          subtitle="Act before the timer expires."
          onDismiss={() => {}}
          style={{ marginBottom: space.sm }}
        />
        <InlineBanner
          severity="positive"
          icon="income"
          title="Boom! Income ×1.5 for 10 minutes"
          style={{ marginBottom: space.sm }}
        />
        <InlineBanner
          severity="info"
          icon="bell"
          title="Loan repayment due in 3 days"
          subtitle="Outstanding: $420,000"
          onDismiss={() => {}}
        />
      </Section>

      {/* ── 6. SCREEN HEADER ── */}
      <Section title="6 · ScreenHeader">
        <Label>Root variant</Label>
        <View style={ds.headerDemo}>
          <ScreenHeader
            variant="root"
            eyebrow="EMPIRE"
            title="Properties"
            
            rightAction={{ icon: 'settings', onPress: () => {} }}
          />
        </View>

        <Label>Nested variant</Label>
        <View style={ds.headerDemo}>
          <ScreenHeader
            variant="nested"
            title="Property Detail"
            onBack={() => {}}
            rightAction={{ icon: 'info', onPress: () => {} }}
          />
        </View>

        <Label>Avatar variant (Dashboard)</Label>
        <View style={ds.headerDemo}>
          <ScreenHeader
            variant="avatar"
            title="Property Mogul"
            subtitle="Lv 7  ·  2,840 XP"
            avatar={
              <LinearGradient colors={accent.home.gradient} style={ds.avatarRing}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                <Text style={ds.avatarEmoji}>🏢</Text>
              </LinearGradient>
            }
            rightAction={{ icon: 'bell', badge: 2, onPress: () => {} }}
          />
        </View>
      </Section>

      {/* ── 7. SEGMENTED TABS ── */}
      <Section title="7 · SegmentedTabs">
        <SegmentedTabs tabs={SUB_TABS} active={activeTab} onChange={setActiveTab}
           scrollable
          style={{ paddingHorizontal: 0 }} />
      </Section>

      {/* ── 8. EMPTY STATE ── */}
      <Section title="8 · EmptyState">
        <EmptyState icon="users" title="No crew hired"
          caption="Hire crew members to run operations while you're offline."
          action={{ label: 'Hire Crew', onPress: () => {} }}
          style={{ paddingVertical: space.base }} />
        <View style={ds.divider} />
        <EmptyState variant="loading" title="Loading leaderboard…"
          style={{ paddingVertical: space.base }} />
        <View style={ds.divider} />
        <EmptyState variant="error" title="Could not load"
          caption="Check your connection and try again."
          action={{ label: 'Retry', onPress: () => {} }}
          style={{ paddingVertical: space.base }} />
      </Section>

      {/* ── 9. SKELETON ── */}
      <Section title="9 · Skeleton">
        <Label>Single bones</Label>
        <View style={{ gap: space.sm }}>
          <Skeleton height={20} width="80%" />
          <Skeleton height={14} width="55%" />
          <Skeleton height={14} width="65%" />
        </View>
        <Label>SkeletonList (leaderboard rows)</Label>
        <SkeletonList rows={4} />
      </Section>

      {/* ── 10. CARD ── */}
      <Section title="10 · Card">
        <Row wrap>
          <Card style={{ flex: 1 }}>
            <GameLocalizedText localize style={typography.body}>Default</GameLocalizedText>
          </Card>
          <Card elevated style={{ flex: 1 }}>
            <GameLocalizedText localize style={typography.body}>Elevated</GameLocalizedText>
          </Card>
        </Row>
        <Card accent={accent.crime.main} onPress={() => {}}>
          <GameLocalizedText localize style={typography.body}>Accent top + pressable</GameLocalizedText>
        </Card>
      </Section>

      {/* ── 11. STAT CHIPS + TILES ── */}
      <Section title="11 · StatChip + StatTile">
        <Row wrap>
          <StatChip icon="heat"   value="73%"  label="HEAT"   color={semantic.negative} />
          <StatChip icon="energy" value="8/10" label="ENERGY" color={accent.hq.main} />
          <StatChip icon="star"   value="142"  label="INFAMY" color={gold.base} />
        </Row>
        <Row gap={space.sm} style={{ marginTop: space.sm }}>
          <StatTile icon="income" value="$4.2K" label="INCOME/SEC" color={semantic.positive}
            progress={{ value: 42, max: 100 }} />
          <StatTile icon="heat"   value="73%"   label="HEAT"       color={semantic.negative}
            progress={{ value: 73, max: 100 }} />
          <StatTile icon="trophy" value="142"   label="INFAMY"     color={gold.base} />
        </Row>
      </Section>

      {/* ── 12. PROGRESS BAR ── */}
      <Section title="12 · ProgressBar">
        <ProgressBar value={65} max={100} color={accent.home.main} style={{ marginBottom: space.sm }} />
        <ProgressBar value={40} max={100} color={semantic.positive} height={3} style={{ marginBottom: space.sm }} />
        <ProgressBar value={80} max={100} color={gold.base} height={8} gradient={gold.gradient} style={{ marginBottom: space.sm }} />
        <ProgressBar value={90} max={100} color={semantic.negative} gradient={accent.crime.gradient} />
      </Section>

      {/* ── 13. AMOUNT TEXT ── */}
      <Section title="13 · AmountText">
        <Row wrap>
          <AmountText value={500}           size="caption" />
          <AmountText value={12300}         size="body" />
          <AmountText value={4200000}       size="emphasized" />
          <AmountText value={1500000000}    size="title" />
          <AmountText value={7800000000000} size="hero" mode="gold" />
        </Row>
        <Row style={{ marginTop: space.sm }}>
          <AmountText value={3400}  size="emphasized" mode="semantic" />
          <AmountText value={-1200} size="emphasized" mode="semantic" />
        </Row>
      </Section>

      {/* ── 14. BADGE ── */}
      <Section title="14 · Badge">
        <Row>
          {[
            { count: 3, color: undefined },
            { count: 99, color: semantic.warning },
            { count: 142, color: accent.empire.main },
            { count: 0, color: undefined },
          ].map((b, i) => (
            <View key={i} style={ds.badgeDemo}>
              <GameLocalizedText localize style={typography.caption}>Icon</GameLocalizedText>
              <Badge count={b.count} color={b.color} />
            </View>
          ))}
        </Row>
      </Section>

      {/* ── 15. SECTION HEADER ── */}
      <Section title="15 · SectionHeader">
        <SectionHeader title="ACTIVE GOALS" />
        <SectionHeader title="PROPERTIES" actionLabel="See all" onAction={() => {}} />
        <SectionHeader title="RESEARCH" color={accent.hq.main} actionLabel="+ New" onAction={() => {}} />
      </Section>

      {/* ── 16. ICONS SAMPLE ── */}
      <Section title="16 · Icons (sample)">
        <View style={ds.iconGrid}>
          {(
            ['strength','iq','agility','charisma','heat','energy','target',
             'income','property','research','trophy','crown','bell','settings',
             'warning','success','error','users'] as const
          ).map(name => {
            const Icon = Icons[name];
            return (
              <View key={name} style={ds.iconCell}>
                <Icon size={22} color={text.secondary} />
                <Text style={ds.iconLabel}>{name}</Text>
              </View>
            );
          })}
        </View>
      </Section>

      <View style={{ height: 48 }} />

      {/* ── MODALS (rendered outside scroll, still inside ToastProvider) ── */}
      <AppBottomSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="AppBottomSheet"
        footer={
          <GameButton color="blue" label="Primary Action"  fullWidth
             
            onPress={() => setSheetOpen(false)} />
        }
      >
        <Text style={[typography.body, { color: text.secondary }]}>
          Drag handle to dismiss · tap backdrop to dismiss · swipe down.
          {'\n\n'}Use for property details, income breakdowns, settings panels.
        </Text>
        <View style={{ height: space.sm }} />
        <SkeletonList rows={3} rowHeight={48} />
      </AppBottomSheet>

      <EventModal
        visible={eventOpen}
        onClose={() => setEventOpen(false)}
        icon="🏦"
        iconBgColors={accent.hq.gradient}
        title="CEO Event: Credit Crunch"
        description="Banks are tightening lending. Property purchase costs +15% for 30 minutes. Time to stockpile cash?"
        
        actions={[
          { label: 'Stockpile Cash', accentColor: accent.hq.main, accentGradient: accent.hq.gradient, onPress: () => setEventOpen(false) },
          { label: 'Ignore', variant: 'secondary', onPress: () => setEventOpen(false) },
        ]}
      />

      <ReportModal
        visible={reportOpen}
        onClose={() => setReportOpen(false)}
        title="Welcome Back!"
        subtitle="You were away for 3h 42m"
        icon="💰"
        sections={[
          {
            title: 'Empire Income', icon: '🏢',
            items: [
              { label: 'Apartments (×12)',  value: 142000 },
              { label: 'Office Tower (×3)', value: 87000  },
              { label: 'Offline cap (4h)',  value: -12000, isDeduction: true, suffix: 'capped' },
            ],
            total: 217000,
          },
          {
            title: 'Crew Activity', icon: '🦹',
            items: [
              { label: 'Pickpocket runs ×8', value: 24000 },
              { label: 'Heat fine',          value: 3200, isDeduction: true },
            ],
            total: 20800,
          },
        ]}
        grandTotal={237800}
        action={{ label: 'Collect $237,800', onPress: () => {} }}
      />

      <ConfirmDialog
        visible={confirmOpen}
        onConfirm={() => { setConfirmResult('CONFIRMED'); setConfirmOpen(false); }}
        onCancel={() => { setConfirmResult('CANCELLED'); setConfirmOpen(false); }}
        title="Reset Your Empire?"
        description="All properties, assets, and progress will be wiped. You'll receive a ×2.5 permanent income multiplier."
        confirmLabel="Prestige Reset"
        cancelLabel="Keep Playing"
        variant="danger"
      />
    </ScrollView>
  );
}

export function DesignSystemDemo() {
  return (
    <ToastProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#2D3A5C' }} edges={['top']}>
        <DemoContent />
      </SafeAreaView>
    </ToastProvider>
  );
}

// ─── styles ───────────────────────────────────────────────────────────────────

const ds = StyleSheet.create({
  container: {
    padding: space.base,
    gap: space.sm,
  },
  hero: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderBottomWidth: 4,
    borderBottomColor: '#CBD5E1',
    padding: space.xl,
    alignItems: 'center',
    overflow: 'hidden',
    marginBottom: space.xs,
  },
  heroTitle: { fontFamily: 'Nunito_900Black', fontSize: 26, color: '#1E293B' },
  heroSub:   { fontFamily: 'Nunito_600SemiBold', fontSize: 13, color: '#64748B', marginTop: space.xs },

  section: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderBottomWidth: 4,
    borderBottomColor: '#CBD5E1',
    padding: space.base,
    gap: space.sm,
  },
  sectionTitle: { fontFamily: 'Nunito_800ExtraBold', fontSize: 10, color: '#64748B', letterSpacing: 1, textTransform: 'uppercase', marginBottom: space.xs },
  label: { fontFamily: 'Nunito_600SemiBold', fontSize: 13, color: '#94A3B8' },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowWrap: { flexWrap: 'wrap' },

  divider: { height: 1.5, backgroundColor: '#E2E8F0' },

  headerDemo: {
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    backgroundColor: '#F1F5F9',
  },

  avatarRing: {
    width: 40, height: 40, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarEmoji: { fontSize: 20 },

  badgeDemo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
  },

  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  iconCell: {
    alignItems: 'center',
    gap: 4,
    width: 60,
  },
  iconLabel: {
    fontFamily: 'Nunito_700Bold',
    fontSize: 9,
    color: '#94A3B8',
    textAlign: 'center',
  },
});
