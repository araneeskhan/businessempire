/**
 * SettingsScreen — full settings screen, composed from SettingsRow/SettingsSection.
 *
 * Sections:
 *   1. Audio      — Music, SFX
 *   2. Gameplay   — Haptics, Reduced Motion, Analytics
 *   3. Account    — email/guest status, Sign Out, Delete Account / Erase local data
 *   4. Data       — Offline efficiency, Restore cloud save, Last synced
 *   5. About      — App version, Privacy Policy, Terms, Rate game, Support
 *
 * Delete Account flow (authenticated):
 *   Tap → ConfirmDialog 1 (warning) → ConfirmDialog 2 (danger, explicit copy)
 *   → authStore.deleteAccount() → toasts on success/failure
 *
 * Erase Local Progress flow (guest):
 *   Tap → single ConfirmDialog (danger) → authStore.eraseLocalData()
 */
import { getPlayerLevel } from '../data/properties';
import React, { useState, useCallback } from 'react';
import {
  ScrollView, StyleSheet, View, ActivityIndicator, Linking, Text
} from 'react-native';
import { DistrictScreen } from '../components/town/DistrictScreen';
import { LinearGradient } from 'expo-linear-gradient';

import { useGameStore, resetGameToFresh }  from '../store/gameStore';
import { useAuthStore }  from '../store/authStore';
import { useSyncStore, pushSave, pullSave } from '../hooks/useCloudSync';
import { SaveRecoveryPanel } from '../components/SaveRecoveryPanel';
import { CloudConflictPanel } from '../components/CloudConflictPanel';

import { ConfirmDialog, useToast } from '../components/ui';
import { SettingsRow }     from '../components/ui/SettingsRow';
import { SettingsSection } from '../components/ui/SettingsSection';
import { getAvatar } from '../data/avatars';
import { useOverlayDismissal } from '../components/GameModal';
import { AvatarEmblem, Panel, Chip3D, Btn3D, Value, Caption, Tabs3D } from '../components/ui3d';
import { GRAPHICS_QUALITIES, type GraphicsQuality } from '../data/sceneMotion';
import LegalDocumentScreen, { type LegalDocKind } from './LegalDocumentScreen';
import { SUPPORT_EMAIL } from '../data/legalDocs';
import { GoldCoinsModal } from '../components/GoldCoinsModal';
import { DAILY_AD_CAP, adsRemaining, canClaimFree } from '../data/goldCoins';
import { adsAvailable, adProviderName } from '../lib/rewardedAds';
import { levelPlayConfig } from '../lib/levelPlayConfig';
import { nativeAdsLinked, openAdTestSuite } from '../lib/adsSdk';
import { getAdPresentation } from '../lib/adPresentation';
import { Icons } from '../theme/icons';
import { space, semantic, accent, gold, text as T } from '../theme/tokens';
import { haptics } from '../theme/haptics';
import { requestNotificationPermission, cancelAllGameNotifications } from '../lib/notify';
import { setMusicActive } from '../lib/audio';
import { LanguageSettings } from '../components/LanguagePicker';
import { t, useLanguage } from '../i18n';
import { directionProps } from '../i18n/layoutDirection';
import { GuideViewSwitch } from '../components/GuideViewSwitch';

// ─── constants ────────────────────────────────────────────────────────────────

const SETTINGS_ACCENT    = accent.portfolio.main;   // teal — Settings lives in Portfolio
const OFFLINE_EFFICIENCY = 0.0125;                  // keep in sync with useOfflineEarnings.ts

// Privacy Policy and Terms of Service used to be `https://example.com/...`
// placeholders opened via Linking.openURL — never replaced, so tapping either
// row sent the player to IANA's reserved example domain. Both now render
// in-app from src/data/legalDocs.ts (see the `legalDoc` state below), so
// there's no external host and no TODO left to forget.

// ─── helpers ──────────────────────────────────────────────────────────────────

function appVersion(): string {
  // expo-constants must be installed (`npx expo install expo-constants`).
  // The try/require pattern compiles without type declarations and degrades
  // gracefully to '1.0.0' in the rare case the module isn't available.
  try {
    const C = require('expo-constants').default;
    const v = C?.expoConfig?.version ?? '1.0.0';
    const b = C?.expoConfig?.extra?.buildNumber;
    return b && b !== 1 ? `${v} (${b})` : v;
  } catch {
    return '1.0.0';
  }
}

function formatLastSynced(date: Date | null): string {
  if (!date) return t('Never');
  const diff = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diff < 60)   return t('Just now');
  if (diff < 3600) return t('{{count}}m ago', { count: Math.floor(diff / 60) });
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// Removed GlowBlob for casual 3D style
// ─── screen ───────────────────────────────────────────────────────────────────

interface Props {
  onBack?: () => void;
}

export default function SettingsScreen({ onBack }: Props) {
  const language = useLanguage();
  const [languageOpen, setLanguageOpen] = useState(false);
  const toast = useToast();

  // ── game state ──
  const xp = useGameStore(s => s.xp);
  const empireName = useGameStore(s => s.empireNamee);
  const avatar = getAvatar(useGameStore(s => s.avatarId));
  const dailyStreak = useGameStore(s => s.dailyStreak);
  const lvl = getPlayerLevel(xp);

  // ── preferences ──
  const musicEnabled     = useGameStore(s => s.musicEnabled);
  const sfxEnabled       = useGameStore(s => s.sfxEnabled);
  const hapticsEnabled   = useGameStore(s => s.hapticsEnabled);
  const reducedMotion          = useGameStore(s => s.reducedMotion);
  const analyticsConsent       = useGameStore(s => s.analyticsConsent);
  const notificationsEnabled   = useGameStore(s => s.notificationsEnabled);
  const setMusicEnabled        = useGameStore(s => s.setMusicEnabled);
  const setSfxEnabled          = useGameStore(s => s.setSfxEnabled);
  const setHapticsEnabled      = useGameStore(s => s.setHapticsEnabled);
  const setReducedMotion       = useGameStore(s => s.setReducedMotion);
  const graphicsQuality        = useGameStore(s => s.graphicsQuality);
  const setGraphicsQuality     = useGameStore(s => s.setGraphicsQuality);
  const setAnalyticsConsent    = useGameStore(s => s.setAnalyticsConsent);
  const setNotificationsEnabled = useGameStore(s => s.setNotificationsEnabled);

  const handleNotificationsToggle = async (enabled: boolean) => {
    if (enabled) {
      const granted = await requestNotificationPermission();
      if (!granted) {
        // requestNotificationPermission already opens OS Settings if denied.
        toast.show({ variant: 'error', title: 'Permission needed', subtitle: 'Grant notification permission in device Settings, then try again.' });
        return;
      }
      setNotificationsEnabled(true);
      toast.show({ variant: 'success', title: 'Notifications enabled' });
    } else {
      setNotificationsEnabled(false);
      await cancelAllGameNotifications();
      toast.show({ variant: 'info', title: 'Notifications disabled' });
    }
  };

  // ── auth ──
  const user            = useAuthStore(s => s.user);
  const isGuest         = useAuthStore(s => s.isGuest);
  const signOut         = useAuthStore(s => s.signOut);
  const deleteAccount   = useAuthStore(s => s.deleteAccount);
  const eraseLocalData  = useAuthStore(s => s.eraseLocalData);

  // ── sync ──
  const syncStatus = useSyncStore(s => s.status);
  const lastSaved  = useSyncStore(s => s.lastSaved);

  // ── dialog / loading state ──
  const [signOutDialog,   setSignOutDialog]   = useState(false);
  const [signOutUnsafe,   setSignOutUnsafe]   = useState(false);
  const [resetDialog,     setResetDialog]     = useState(false);
  // Two-step deletion for authenticated users
  const [deleteStep1,     setDeleteStep1]     = useState(false);  // "Are you sure?"
  const [deleteStep2,     setDeleteStep2]     = useState(false);  // "This is permanent"
  // Single-step for guests
  const [eraseDialog,     setEraseDialog]     = useState(false);
  const [deleting,        setDeleting]        = useState(false);
  const [restoring,       setRestoring]       = useState(false);
  const [legalDoc,        setLegalDoc]        = useState<LegalDocKind | null>(null);
  const [walletOpen,      setWalletOpen]      = useState(false);
  const [testingAds,      setTestingAds]      = useState(false);

  // ── gold coins ──
  // Primitives only, then derived here rather than in the JSX, so the two rows
  // and the modal all read the same daily state.
  const goldCoins       = useGameStore(s => s.goldCoins);
  const adsWatchedToday = useGameStore(s => s.adsWatchedToday);
  const adDayStamp      = useGameStore(s => s.adDayStamp);
  const lastFreeClaimAt = useGameStore(s => s.lastFreeClaimAt);
  const adState  = { adsWatchedToday, adDayStamp, lastFreeClaimAt };
  const adsLeft  = adsRemaining(adState, Date.now());
  const freeReady = canClaimFree(adState, Date.now());

  // ── handlers ──

  const handleResetProgress = useCallback(() => {
    const { avatarId, musicEnabled, sfxEnabled, hapticsEnabled, reducedMotion, analyticsConsent, notificationsEnabled } = useGameStore.getState();
    resetGameToFresh();
    useGameStore.setState({ avatarId, musicEnabled, sfxEnabled, hapticsEnabled, reducedMotion, analyticsConsent, notificationsEnabled });
    setResetDialog(false);
    toast.show({ variant: 'info', title: 'Progress reset', subtitle: 'Your empire has been wiped.' });
  }, [toast]);

  const handleHapticsToggle = useCallback((v: boolean) => {
    setHapticsEnabled(v);
    if (v) haptics.success(); // one confirmation pulse when turning ON
  }, [setHapticsEnabled]);

  /**
   * Signing out wipes this device, so it goes through a final cloud save.
   *
   * `signOut()` resolves false when that save failed and it therefore did
   * NOTHING — no wipe, no sign-out. That case gets its own dialog naming the
   * real last-synced time, because "sign out anyway" is a decision only the
   * player can make and they cannot make it without that number.
   */
  const handleSignOut = useCallback(async (force = false) => {
    haptics.tap();
    const ok = await signOut(force ? { force: true } : undefined);
    if (!ok) setSignOutUnsafe(true);
  }, [signOut]);

  // Authenticated delete: called after the user confirms the second dialog.
  const handleDeleteAccount = useCallback(async () => {
    setDeleteStep2(false);
    setDeleting(true);
    haptics.heavy();
    try {
      await deleteAccount();
      // authStore.deleteAccount clears local state and sets session to null.
      // App.tsx reacts to session === null and routes to AuthScreen.
      haptics.success();
      toast.show({ variant: 'success', title: 'Account deleted', subtitle: 'Your empire has been erased.' });
    } catch (err) {
      haptics.error();
      const msg = err instanceof Error ? err.message : 'Unknown error';
      toast.show({ variant: 'error', title: 'Deletion failed', subtitle: msg });
    } finally {
      setDeleting(false);
    }
  }, [deleteAccount, toast]);

  // Guest erase: no server call.
  const handleEraseLocal = useCallback(async () => {
    setEraseDialog(false);
    setDeleting(true);
    haptics.heavy();
    try {
      await eraseLocalData();
      haptics.success();
      toast.show({ variant: 'success', title: 'Progress erased' });
    } catch {
      haptics.error();
      toast.show({ variant: 'error', title: 'Could not erase data', subtitle: 'Please try again.' });
    } finally {
      setDeleting(false);
    }
  }, [eraseLocalData, toast]);

  const handleRestoreCloud = useCallback(async () => {
    if (!user) {
      toast.show({ variant: 'error', title: 'Sign in required' });
      return;
    }
    setRestoring(true);
    haptics.tap();
    const result = await pullSave(user.id, { prompt: true });
    setRestoring(false);
    if (result === 'loaded') {
      haptics.success();
      toast.show({ variant: 'success', title: 'Cloud save restored' });
    } else if (result === 'kept_local') {
      toast.show({ variant: 'info', title: 'Already up to date' });
    } else if (result === 'conflict') {
      toast.show({ variant: 'info', title: 'Choose your progress', subtitle: 'Compare the device and cloud copies below.' });
    } else if (result === 'busy') {
      toast.show({ variant: 'info', title: 'Save in progress', subtitle: 'Retry when the current sync finishes.' });
    } else if (result === 'error') {
      toast.show({ variant: 'warning', title: 'Cloud save unavailable', subtitle: 'Check the connection and save migration.' });
    } else {
      toast.show({ variant: 'error', title: 'No cloud save found' });
    }
  }, [user, toast]);

  const handleForcePush = useCallback(async () => {
    if (!user) return;
    haptics.tap();
    const ok = await pushSave(user.id);
    if (ok) {
      haptics.success();
      toast.show({ variant: 'success', title: 'Save uploaded' });
    } else {
      toast.show({ variant: 'error', title: 'Upload failed', subtitle: 'Check your connection.' });
    }
  }, [user, toast]);

  function openLink(url: string) {
    haptics.tap();
    Linking.openURL(url).catch(() => {
      toast.show({ variant: 'error', title: 'Could not open link' });
    });
  }

  // ─── computed labels ─────────────────────────────────────────────────────────

  const syncLabel = restoring ? 'Restoring…'
    : syncStatus === 'saving'  ? 'Uploading…'
    : 'Restore from cloud';

  const deleteRowLabel    = isGuest ? 'Erase Local Progress'  : 'Delete Account';
  const deleteRowSubtitle = isGuest
    ? 'Remove all locally saved data from this device'
    : 'Permanently erase your empire and account';

  useOverlayDismissal(!!legalDoc, () => setLegalDoc(null));

  // ─── render ──────────────────────────────────────────────────────────────────

  // Drill-down, not a second nested <Modal>: SettingsScreen is ALREADY
  // presented inside one native Modal (from DashboardScreen). React Native
  // Web's Modal portals don't stack correctly when nested — the outer
  // modal's content stayed interactive on top of the inner one's Back
  // button, making it permanently unreachable rather than merely flaky.
  // ArmyScreen's section drill-down uses this exact same early-return swap
  // for the same reason; matching it here rather than inventing a second
  // pattern for one screen.
  if (legalDoc) {
    return <LegalDocumentScreen doc={legalDoc} onBack={() => setLegalDoc(null)} />;
  }
  if (languageOpen) return <LanguageSettings onBack={() => setLanguageOpen(false)} />;

  return (
    <DistrictScreen district="HQ" compact eyebrow="Game" title="Settings" onBack={onBack} style={directionProps(language.rtl?'rtl':'ltr',s.safe).style}>

      {/* Global loading overlay while deleting */}
      {deleting && (
        <View style={s.loadingOverlay}>
          <ActivityIndicator size="large" color={semantic.danger} />
        </View>
      )}

      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
        pointerEvents={deleting ? 'none' : 'auto'}
      >
        <SettingsSection title="Language">
          <SettingsRow isFirst label="Choose language" subtitle={language.nativeName} icon="globe"
            rightSlot={{ type: 'chevron' }} onPress={() => setLanguageOpen(true)} />
        </SettingsSection>
        {/* ── Profile Header ── */}
        <Panel padding={14} elevation="lg" style={s.profileCard}>
          <View style={s.profileTop}>
            <AvatarEmblem avatar={avatar.id} material={avatar.material} size={48} />
            <View style={s.profileInfo}>
              <Value size={18} numberOfLines={2}>{empireName?.trim() || t(isGuest ? 'Guest Player' : 'Unknown Player')}</Value>
              {!isGuest && !!user?.email && <Caption size={12} numberOfLines={1}>{user.email}</Caption>}
              <Caption size={12}>{t('Level {{level}}', { level: lvl })}</Caption>
            </View>
            <Chip3D
              icon={<Icons.award size={13} color="#FFFFFF" />}
              iconTone="gold"
              value={`${dailyStreak}d`}
              height={26}
            />
          </View>
        </Panel>

        {/* ── 1. Audio ── */}
        <SettingsSection title="Audio">
          <SettingsRow
            isFirst
            label="Music"
            subtitle="Background music during gameplay"
            icon="music"
            iconColor={semantic.info}
            rightSlot={{ type: 'switch', value: musicEnabled, onToggle: (v) => { setMusicEnabled(v); setMusicActive(v); } }}
          />
          <SettingsRow
            label="Sound Effects"
            subtitle="UI and action sound effects"
            icon="radio"
            iconColor={semantic.info}
            rightSlot={{ type: 'switch', value: sfxEnabled, onToggle: setSfxEnabled }}
          />
        </SettingsSection>

        {/* ── 2. Gameplay ── */}
        <SettingsSection title="Gameplay">
          <GuideViewSwitch />
          <SettingsRow
            isFirst
            label="Haptic Feedback"
            subtitle="Vibrations on button presses and events"
            icon="watch"
            iconColor={SETTINGS_ACCENT}
            rightSlot={{ type: 'switch', value: hapticsEnabled, onToggle: handleHapticsToggle }}
          />
          <SettingsRow
            label="Reduced Motion"
            subtitle="Minimize animations and transitions"
            icon="eyeOff"
            iconColor={SETTINGS_ACCENT}
            rightSlot={{ type: 'switch', value: reducedMotion, onToggle: setReducedMotion }}
          />
          <SettingsRow
            label="3D Graphics"
            subtitle={reducedMotion ? 'Reduced Motion keeps 3D scenes still'
              : graphicsQuality === 'high' ? 'Town life always moves. Uses the most battery'
              : graphicsQuality === 'low' ? 'Still scenes. Smoothest on older phones'
              : 'Town life moves for a few seconds after you touch it'}
            icon="eye"
            iconColor={SETTINGS_ACCENT}
          />
          <Tabs3D
            tabs={GRAPHICS_QUALITIES.map(q => ({ key: q, label: q === 'high' ? 'High' : q === 'low' ? 'Low' : 'Balanced' }))}
            active={graphicsQuality}
            onChange={key => setGraphicsQuality(key as GraphicsQuality)}
          />
          <SettingsRow
            label="Analytics"
            subtitle="Anonymous crash reports to improve the game"
            icon="chart"
            iconColor={SETTINGS_ACCENT}
            rightSlot={{ type: 'switch', value: analyticsConsent, onToggle: setAnalyticsConsent }}
          />
          <SettingsRow
            label="Notifications"
            subtitle="Alerts for offline cap, energy, research, and daily bonus"
            icon="bell"
            iconColor={semantic.warning}
            rightSlot={{ type: 'switch', value: notificationsEnabled, onToggle: handleNotificationsToggle }}
          />
          <SettingsRow
            label="Replay Tutorial"
            subtitle="Re-show the new-player coachmarks"
            icon="book"
            iconColor={SETTINGS_ACCENT}
            rightSlot={{ type: 'chevron' }}
            onPress={() => {
              useGameStore.getState().resetTutorial();
              useGameStore.getState().advanceTutorial();
              toast.show({ variant: 'success', title: 'Tutorial restarting', subtitle: 'Look for the spotlight on your town' });
            }}
          />
        </SettingsSection>

        {/*
          ── 2b. Gold Coins ──
          Settings is the SECOND door to the wallet, never the only one. The
          first is the locked card on the Dashboard, which is where the need
          actually arises — a currency reachable only through a settings menu is
          a currency nobody spends. What Settings adds is the ability to top up
          deliberately, and a place to see the daily state without being sold
          anything.

          `adProviderName()` is printed on purpose: a build with no ad SDK says
          so here rather than leaving a permanently dead button as the only
          evidence. See lib/rewardedAds.ts.
        */}
        <SettingsSection title="Gold Coins">
          <SettingsRow
            isFirst
            label="Your wallet"
            subtitle="Earn coins and see what they unlock"
            icon="coins"
            iconColor={gold.base}
            rightSlot={{ type: 'value', text: String(goldCoins) }}
            onPress={() => { haptics.tap(); setWalletOpen(true); }}
          />
          <SettingsRow
            label="Free daily coins"
            subtitle={freeReady ? 'Ready to claim now' : 'Claimed — back tomorrow'}
            icon="gift"
            iconColor={freeReady ? semantic.success : T.secondary}
            rightSlot={{ type: 'chevron' }}
            onPress={() => { haptics.tap(); setWalletOpen(true); }}
          />
          <SettingsRow
            label="Rewarded videos"
            subtitle={!adsAvailable() ? 'Unavailable in this build'
              : adProviderName() === 'simulated' ? 'Development simulation - no real videos'
              : 'LevelPlay - optional rewarded videos'}
            icon="tv"
            iconColor={semantic.info}
            rightSlot={{ type: 'value', text: `${adsLeft}/${DAILY_AD_CAP}` }}
          />
          {levelPlayConfig().testSuite && nativeAdsLinked() && <SettingsRow
            label="Ad diagnostics" icon="tv" iconColor={semantic.info}
            disabled={testingAds} rightSlot={{ type: 'chevron' }}
            onPress={() => {
              if (testingAds || getAdPresentation() !== 'idle') return;
              setTestingAds(true);
              void openAdTestSuite().catch(() => toast.show({ variant: 'warning', title: 'Diagnostics unavailable', subtitle: 'Check your connection and try again.' }))
                .finally(() => setTestingAds(false));
            }}
          />}
        </SettingsSection>

        {/* ── 3. Data ── */}
        <SettingsSection title="Data">
          <SettingsRow
            isFirst
            label="Offline Efficiency"
            subtitle="Income rate while the app is closed"
            icon="savings"
            iconColor={gold.base}
            rightSlot={{ type: 'value', text: `${(OFFLINE_EFFICIENCY * 100).toFixed(2)}%` }}
          />
          <SettingsRow
            label={syncLabel}
            subtitle="Pull the latest save from the cloud"
            icon="refresh"
            iconColor={semantic.info}
            disabled={!user || restoring || syncStatus === 'saving'}
            rightSlot={{ type: 'chevron' }}
            onPress={handleRestoreCloud}
          />
          <SettingsRow
            label="Upload save now"
            subtitle="Push current progress to the cloud"
            icon="arrowUp"
            iconColor={semantic.success}
            disabled={!user || syncStatus === 'saving'}
            rightSlot={{ type: 'chevron' }}
            onPress={handleForcePush}
          />
          <SettingsRow
            label="Last synced"
            icon="clock"
            iconColor={T.secondary}
            rightSlot={{ type: 'value', text: formatLastSynced(lastSaved) }}
          />
        </SettingsSection>

        {/* ── 4. About ── */}
        <CloudConflictPanel />
        <SaveRecoveryPanel />
        <SettingsSection title="About">
          <SettingsRow
            isFirst
            label="App Version"
            icon="info"
            iconColor={T.secondary}
            rightSlot={{ type: 'value', text: appVersion() }}
          />
          <SettingsRow
            label="Privacy Policy"
            icon="scroll"
            iconColor={T.secondary}
            rightSlot={{ type: 'chevron' }}
            onPress={() => { haptics.tap(); setLegalDoc('privacy'); }}
          />
          <SettingsRow
            label="Terms of Service"
            icon="landmark"
            iconColor={T.secondary}
            rightSlot={{ type: 'chevron' }}
            onPress={() => { haptics.tap(); setLegalDoc('terms'); }}
          />
          <SettingsRow
            label="Contact Support"
            subtitle={SUPPORT_EMAIL}
            icon="mail"
            iconColor={SETTINGS_ACCENT}
            rightSlot={{ type: 'chevron' }}
            onPress={() => openLink(`mailto:${SUPPORT_EMAIL}`)}
          />
        </SettingsSection>

        {/* ── 5. Danger Zone ── */}
        <SettingsSection 
          title="Danger Zone" 
          cardStyle={{ 
            backgroundColor: semantic.negative + '18', 
            borderColor: semantic.negative + '50',
            borderWidth: 1.5 
          }}
        >
          <SettingsRow
            isFirst
            label="Reset All Progress"
            subtitle="Wipes all money, properties, research, crew, and achievements"
            labelColor={semantic.danger}
            icon="warning"
            iconColor={semantic.danger}
            rightSlot={{ type: 'chevron' }}
            onPress={() => { haptics.tap(); setResetDialog(true); }}
            style={{ backgroundColor: 'transparent' }}
          />
        </SettingsSection>

        {/* ── 6. Account ── */}
        <SettingsSection title="Account">
          <SettingsRow
            isFirst
            label={deleteRowLabel}
            subtitle={deleteRowSubtitle}
            labelColor={semantic.danger}
            icon="warning"
            iconColor={semantic.danger}
            rightSlot={{ type: 'chevron' }}
            disabled={deleting}
            onPress={() => {
              haptics.tap();
              if (isGuest) {
                setEraseDialog(true);
              } else {
                setDeleteStep1(true);
              }
            }}
          />
        </SettingsSection>

        {/* ── Sign Out button (auth users only) ── */}
        {!isGuest && (
          <View style={{ marginBottom: space.base, paddingHorizontal: space.base }}>
            <Btn3D
              label="Sign Out"
              material="red"
              size="md"
              fullWidth
              onPress={() => setSignOutDialog(true)}
            />
          </View>
        )}

        <View style={{ height: space.xxl }} />
      </ScrollView>

      {/* ── Gold Coins wallet ── */}
      <GoldCoinsModal visible={walletOpen} onClose={() => setWalletOpen(false)} />

      {/* ── Reset Progress dialog ── */}
      <ConfirmDialog
        visible={resetDialog}
        variant="danger"
        title="Reset All Progress?"
        description="This wipes everything — money, properties, crew, research, fleet, crime stats, and all achievements. Cannot be undone."
        confirmLabel="Reset Everything"
        onConfirm={handleResetProgress}
        onCancel={() => setResetDialog(false)}
      />

      {/* ── Sign Out dialog ──
          ⚠️ The description no longer ASSERTS the cloud save exists. It said
          "Your progress is saved to the cloud" unconditionally, while sign-out
          wipes the device — so on a failed sync that sentence was the app
          reassuring a player as it deleted their only copy. It states what it
          is about to do instead, and the sync line under it prints the real
          last-synced time. */}
      <ConfirmDialog
        visible={signOutDialog}
        variant="warning"
        title="Sign Out?"
        description={`This device will be cleared and your empire reloaded from the cloud next time you sign in. Last cloud save: ${formatLastSynced(lastSaved).toLowerCase()}. We will upload once more before signing out.`}
        confirmLabel="Save & Sign Out"
        onConfirm={() => { setSignOutDialog(false); handleSignOut(); }}
        onCancel={() => setSignOutDialog(false)}
      />

      {/* ── Sign Out blocked: the final upload failed ──
          Nothing has been wiped at this point. This is the only place in the
          app that offers a knowingly lossy action, so it names the loss. */}
      <ConfirmDialog
        visible={signOutUnsafe}
        variant="danger"
        title="Could not save to the cloud"
        description={`Nothing has been signed out and nothing was deleted. Last successful cloud save: ${formatLastSynced(lastSaved).toLowerCase()}. Signing out now clears this device, so everything since then would be gone. Check your connection and try again.`}
        confirmLabel="Sign Out Anyway"
        cancelLabel="Stay Signed In"
        onConfirm={() => { setSignOutUnsafe(false); handleSignOut(true); }}
        onCancel={() => setSignOutUnsafe(false)}
      />

      {/* ── Delete Account — step 1: initial warning ── */}
      <ConfirmDialog
        visible={deleteStep1}
        variant="warning"
        title="Delete your account?"
        description="This will permanently erase your empire, all save data, and your account. There is no way to recover it."
        confirmLabel="Continue"
        cancelLabel="Cancel"
        onConfirm={() => { setDeleteStep1(false); setDeleteStep2(true); }}
        onCancel={() => setDeleteStep1(false)}
      />

      {/* ── Delete Account — step 2: final danger confirm ── */}
      <ConfirmDialog
        visible={deleteStep2}
        variant="danger"
        title="Are you absolutely sure?"
        description={"This permanently deletes your empire and account.\n\nThis cannot be undone."}
        confirmLabel="Delete Forever"
        cancelLabel="Go Back"
        onConfirm={handleDeleteAccount}
        onCancel={() => setDeleteStep2(false)}
      />

      {/* ── Guest: Erase local progress ── */}
      <ConfirmDialog
        visible={eraseDialog}
        variant="danger"
        title="Erase all progress?"
        description="This removes all locally saved game data from this device. You will start from scratch."
        confirmLabel="Erase"
        onConfirm={handleEraseLocal}
        onCancel={() => setEraseDialog(false)}
      />
    </DistrictScreen>
  );
}

// ─── styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  safe:   { flex: 1 },
  scroll: { flex: 1 },
  content: { paddingTop: 12, paddingHorizontal: 12 },

  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(6,12,24,0.62)',
  },

  profileCard: { marginBottom: 20 },
  profileTop:  { flexDirection: 'row', alignItems: 'center', gap: 12 },
  profileInfo: { flex: 1, minWidth: 0, gap: 2 },
});
