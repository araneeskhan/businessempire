/**
 * CoachmarkOverlay — full-screen spotlight tutorial layer.
 *
 * Rendered once at the root (inside CoachmarkProvider, above NavigationContainer).
 * Invisible when no tutorial step is active. When active it:
 *   - dims everything except a circular highlight around the target element
 *   - shows a tooltip above or below the highlight with step copy + CTA button
 *   - fades in/out; respects reducedMotion (instant transitions if on)
 *   - never blocks the game loop (overlay is pointer-events-none everywhere except
 *     the tooltip card and the backdrop tap-to-skip)
 *
 * Steps (tutorialStep → CoachmarkKey) — see CoachmarkContext.tsx for the same map:
 *   0 = not started (show step 1 after onboarding completes)
 *   1 = 'empire-tab'          — tap the Empire tab to start
 *   2 = 'buy-first-property'  — shown once the Properties list is on screen
 *   3 = 'property-card'      — shown after first purchase
 *   4 = 'sub-businesses'     — shown when PropertyDetailModal opens on first owned property
 *   5 = 'portfolio-tab'       — tap the Portfolio tab
 *   6 = 'portfolio-highlight' — Portfolio's own sub-tab bar (Goals/Daily/Stats/Rivals/Trophies)
 *   7 = 'hq-tab'              — tap the HQ tab
 *   8 = 'hq-highlight'        — HQ's own sub-tab bar (Economy/C-Suite/R&D/Upgrades/Legacy)
 *   9 = 'crime-tab'           — closing preview of jobs, training and risk (skipped while Crime is HQ-locked)
 *  10 = 'boss-order'          — the pinned Boss's Order; last step of BOTH tours
 *   ≥TUTORIAL_DONE (11) = done. Saves that finished the old tour sit at 10 and see step 10 once.
 *
 * Every step waits on the SAME ref-registration retry path (see the onRegister
 * effect below) rather than needing bespoke "did they navigate yet?" logic —
 * a "-tab" step's target (the bottom bar icon) is always mounted, so it shows
 * immediately; the step after it targets something inside the destination
 * screen, which isn't mounted until the player actually taps that tab, so the
 * overlay just stays invisible until that screen registers its ref.
 *
 * The overlay calls measureInWindow on the registered ref every time its step
 * becomes active, then renders the spotlight around the result.
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, Pressable, Dimensions, Platform,
} from 'react-native';
import Animated, {
  useSharedValue, useAnimatedStyle, withTiming, runOnJS,
} from 'react-native-reanimated';

import { useGameStore }       from '../../store/gameStore';
import { useCoachmarkContext, CoachmarkKey } from '../../context/CoachmarkContext';
import { haptics }            from '../../theme/haptics';
import {
  bg, border, text, typography, space, radius, brand,
} from '../../theme/tokens';
import { duration }           from '../../theme/motion';
import { LocalizedText as GameLocalizedText } from "../../i18n/LocalizedText";
import { useGuidedView } from '../../hooks/useGuidedView';
import { nextTutorialStep, tutorialStepAvailable, TUTORIAL_COMPLETE } from '../../data/playerJourney';
import { isFeatureUnlocked } from '../../data/empireHQ';
import { track } from '../../lib/analytics';
import { tutorialBucket } from '../../data/telemetry';


// ─── step catalogue ──────────────────────────────────────────────────────────

export const TUTORIAL_DONE = TUTORIAL_COMPLETE;   // tutorialStep value meaning "all done"

interface StepDef {
  key:        CoachmarkKey;
  /** tutorialStep value while THIS step is being shown */
  step:       number;
  title:      string;
  body:       string;
  cta:        string;
  /** Preferred tooltip position relative to the spotlight */
  prefer:     'above' | 'below';
  /** Spotlight padding around the measured rect */
  padding:    number;
}

const STEPS: StepDef[] = [
  {
    key:     'empire-tab',
    step:    1,
    title:   'Welcome to Business Empire',
    body:    'Open Properties to find your first apartment.',
    cta:     'Got it',
    prefer:  'above',
    padding: 6,
  },
  {
    key:     'buy-first-property',
    step:    2,
    title:   'Buy your first property',
    body:    'Tap the apartment in your 3D district, then buy it in the details. Income starts when construction finishes.',
    cta:     'Got it',
    prefer:  'above',
    padding: 12,
  },
  {
    key:     'property-card',
    step:    3,
    title:   'Manage your property',
    body:    'Explore your property details to review income, upgrades and repairs.',
    cta:     'Next',
    prefer:  'below',
    padding: 8,
  },
  {
    key:     'sub-businesses',
    step:    4,
    title:   'More business options',
    body:    'Managers, repairs, tenants and income details',
    cta:     'Got it',
    prefer:  'above',
    padding: 8,
  },
  {
    key:     'portfolio-tab',
    step:    5,
    title:   'Track your progress',
    body:    'Tap Portfolio to see your goals, daily challenges, and stats.',
    cta:     'Got it',
    prefer:  'above',
    padding: 6,
  },
  {
    key:     'portfolio-highlight',
    step:    6,
    title:   'Goals, stats, and rivals',
    body:    'Tap a building or use Places to explore goals, daily challenges and your stats.',
    cta:     'Next',
    prefer:  'below',
    padding: 6,
  },
  {
    key:     'hq-tab',
    step:    7,
    title:   'Run the business side',
    body:    'Tap HQ to hire advisors, research upgrades, and manage the economy.',
    cta:     'Got it',
    prefer:  'above',
    padding: 6,
  },
  {
    key:     'hq-highlight',
    step:    8,
    title:   'Advisors, research, and prestige',
    body:    'Tap a building or use Places to explore research, advisors and other headquarters services.',
    cta:     'Next',
    prefer:  'below',
    padding: 6,
  },
  {
    key:     'crime-tab',
    step:    9,
    title:   'One more thing…',
    body:    'Train skills, then choose an unlocked job. Check success chance, energy cost and risk before starting.',
    cta:     "Let's go!",
    prefer:  'above',
    padding: 6,
  },
  {
    key:     'boss-order',
    step:    10,
    title:   "Your Boss's Order",
    body:    'This is always your next step. Each HQ level needs your businesses and your army, and opens new parts of your empire.',
    cta:     'Got it',
    prefer:  'below',
    padding: 8,
  },
];

// ─── layout helpers ───────────────────────────────────────────────────────────

interface Rect { x: number; y: number; w: number; h: number }

const { width: SW, height: SH } = Dimensions.get('window');

const TOOLTIP_W       = Math.min(SW - 48, 320);
const TOOLTIP_PADDING = space.base;
const SPOTLIGHT_R     = 8;   // border-radius of the highlight window

/** Returns the tooltip top offset so it doesn't bleed off the screen edges. */
function tooltipTop(rect: Rect, prefer: 'above' | 'below', tooltipH: number): number {
  const MARGIN = space.base;
  if (prefer === 'above') {
    const above = rect.y - tooltipH - TOOLTIP_PADDING - MARGIN;
    if (above >= MARGIN) return above;
    return rect.y + rect.h + TOOLTIP_PADDING + MARGIN;  // fall back to below
  }
  const below = rect.y + rect.h + TOOLTIP_PADDING + MARGIN;
  if (below + tooltipH <= SH - MARGIN) return below;
  return rect.y - tooltipH - TOOLTIP_PADDING - MARGIN;  // fall back to above
}

// ─── component ────────────────────────────────────────────────────────────────

export function CoachmarkOverlay() {
  const tutorialStep    = useGameStore(s => s.tutorialStep);
  const { guided } = useGuidedView();
  const reducedMotion   = useGameStore(s => s.reducedMotion);
  const { getRef, setOnRegister } = useCoachmarkContext();

  // Older saves can be midway through the long tour when Guided is selected.
  // Do not spotlight controls that are folded away in the shorter experience.
  const currentStep = tutorialStepAvailable(tutorialStep, guided) ? STEPS.find(s => s.step === tutorialStep) ?? null : null;

  const [rect, setRect]      = useState<Rect | null>(null);
  const [visible, setVisible] = useState(false);
  const tooltipH             = useRef(0);
  const opacity              = useSharedValue(0);
  const measureTimer         = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentStepRef       = useRef<StepDef | null>(currentStep);

  // Animate in/out
  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    // pointerEvents is not an animated prop — handled by the visible state flag
  }));

  const fadeIn = useCallback(() => {
    opacity.value = reducedMotion
      ? 1
      : withTiming(1, { duration: duration.base });
  }, [opacity, reducedMotion]);

  const fadeOut = useCallback((onDone: () => void) => {
    if (reducedMotion) { opacity.value = 0; onDone(); return; }
    opacity.value = withTiming(0, { duration: duration.fast }, (done) => {
      if (done) runOnJS(onDone)();
    });
  }, [opacity, reducedMotion]);

  // Measure the target ref whenever the active step changes
  useEffect(() => {
    if (!currentStep) {
      // No active step — hide overlay
      if (visible) {
        fadeOut(() => setVisible(false));
      }
      setRect(null);
      return;
    }

    // Small delay: wait one frame so the target element has fully rendered
    // (especially important for step 3 which appears inside a freshly opened modal).
    measureTimer.current && clearTimeout(measureTimer.current);
    measureTimer.current = setTimeout(() => {
      const ref = getRef(currentStep.key);
      if (!ref?.current) {
        // Target not mounted yet — overlay stays hidden and will retry when ref registers
        return;
      }
      ref.current.measureInWindow((x, y, w, h) => {
        // Sanity-check: if measurement returned all zeros the view isn't laid out yet
        if (w === 0 && h === 0) return;
        const pad = currentStep.padding;
        setRect({ x: x - pad, y: y - pad, w: w + pad * 2, h: h + pad * 2 });
        setVisible(true);
        fadeIn();
      });
    }, Platform.OS === 'android' ? 100 : 50);

    return () => {
      if (measureTimer.current) clearTimeout(measureTimer.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStep]);

  // Keep currentStepRef in sync so the onRegister callback can read it without stale closure
  currentStepRef.current = currentStep;

  // Subscribe to ref-registration events — when the active step's target mounts
  // after the step is already active (e.g. PropertyDetailModal opening for step 3),
  // retry measurement without waiting for tutorialStep to change.
  useEffect(() => {
    setOnRegister((key) => {
      const step = currentStepRef.current;
      if (!step || step.key !== key) return;
      // Debounce: clear any pending timer and start a fresh one
      if (measureTimer.current) clearTimeout(measureTimer.current);
      measureTimer.current = setTimeout(() => {
        const ref = getRef(key);
        if (!ref?.current) return;
        ref.current.measureInWindow((x, y, w, h) => {
          if (w === 0 && h === 0) return;
          const pad = step.padding;
          setRect({ x: x - pad, y: y - pad, w: w + pad * 2, h: h + pad * 2 });
          setVisible(true);
          fadeIn();
        });
      }, Platform.OS === 'android' ? 120 : 60);
    });
    return () => setOnRegister(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finishStep = useCallback((skip: boolean) => {
    haptics.success();
    fadeOut(() => {
      setVisible(false);
      setRect(null);
      // Buying a property, rather than dismissing the hint, advances this step.
      // Opening the property dialog registers its buy button as the next target.
      const state = useGameStore.getState();
      const from = state.tutorialStep;
      const next = nextTutorialStep(from, guided, skip, isFeatureUnlocked(state.hqLevel, 'crime', state.hqLegacyAccess));
      useGameStore.setState({ tutorialStep: next });
      // Funnel counts: where players skip, and how far the tour gets.
      if (skip) track('tutorial_skipped', { bucket: tutorialBucket(from) });
      else if (next !== from) track('tutorial_step', { bucket: tutorialBucket(next) });
    });
  }, [guided, fadeOut]);
  const handleAdvance = useCallback(() => finishStep(false), [finishStep]);

  if (!visible || !currentStep || !rect) return null;

  const ttTop = tooltipTop(rect, currentStep.prefer, tooltipH.current || 130);
  const ttLeft = Math.max(space.base, Math.min(rect.x + rect.w / 2 - TOOLTIP_W / 2, SW - TOOLTIP_W - space.base));

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, animStyle]}
      pointerEvents="box-none"
    >
      {/* ── Dimmed backdrop ── */}
      {/* Four rectangles that surround the spotlight rect, creating a cutout effect
          without needing SVG or canvas. */}
      {/* Top */}
      <Pressable
        style={[s.dim, { top: 0, left: 0, right: 0, height: rect.y }]}
        onPress={handleAdvance}
      />
      {/* Left */}
      <Pressable
        style={[s.dim, { top: rect.y, left: 0, width: rect.x, height: rect.h }]}
        onPress={handleAdvance}
      />
      {/* Right */}
      <Pressable
        style={[s.dim, { top: rect.y, left: rect.x + rect.w, right: 0, height: rect.h }]}
        onPress={handleAdvance}
      />
      {/* Bottom */}
      <Pressable
        style={[s.dim, { top: rect.y + rect.h, left: 0, right: 0, bottom: 0 }]}
        onPress={handleAdvance}
      />

      {/* ── Spotlight border ── */}
      <View
        pointerEvents="none"
        style={[s.spotlight, {
          top:    rect.y,
          left:   rect.x,
          width:  rect.w,
          height: rect.h,
        }]}
      />

      {/* ── Tooltip card ── */}
      <View
        style={[s.tooltip, { top: ttTop, left: ttLeft, width: TOOLTIP_W }]}
        onLayout={e => { tooltipH.current = e.nativeEvent.layout.height; }}
        pointerEvents="box-none"
      >
        {/* Connector dot pointing toward the spotlight */}
        <View style={s.dot} />

        <GameLocalizedText localize style={s.title}>{currentStep.title}</GameLocalizedText>
        <GameLocalizedText localize style={s.body}>{currentStep.body}</GameLocalizedText>

        <View style={s.ctaRow}>
          <GameLocalizedText localize style={s.skip} onPress={() => finishStep(true)} accessibilityRole="button" accessibilityLabel="Skip tutorial">Skip tutorial</GameLocalizedText>
          <Pressable style={s.ctaBtn} onPress={handleAdvance} accessibilityRole="button" accessibilityLabel={currentStep.cta}>
            <GameLocalizedText localize style={s.ctaBtnText}>{currentStep.cta}</GameLocalizedText>
          </Pressable>
        </View>
      </View>
    </Animated.View>
  );
}

// ─── styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  dim: {
    position:        'absolute',
    backgroundColor: 'rgba(0,0,0,0.78)',
  },
  spotlight: {
    position:      'absolute',
    borderRadius:  SPOTLIGHT_R,
    borderWidth:   2,
    borderColor:   brand[300],
    // Subtle inner glow via shadow
    shadowColor:   brand[300],
    shadowOpacity: 0.6,
    shadowRadius:  12,
    shadowOffset:  { width: 0, height: 0 },
    elevation:     6,
  },
  tooltip: {
    position:        'absolute',
    backgroundColor: bg.cardElevated,
    borderRadius:    radius.lg,
    borderWidth:     1,
    borderColor:     border.default,
    padding:         TOOLTIP_PADDING,
    shadowColor:     '#000',
    shadowOpacity:   0.5,
    shadowRadius:    24,
    shadowOffset:    { width: 0, height: 8 },
    elevation:       16,
  },
  dot: {
    width:           8,
    height:          8,
    borderRadius:    4,
    backgroundColor: brand[300],
    alignSelf:       'flex-start',
    marginBottom:    space.sm,
  },
  title: {
    ...typography.emphasized,
    color:        text.primary,
    marginBottom: space.xs,
  },
  body: {
    ...typography.body,
    color:        text.secondary,
    lineHeight:   20,
    marginBottom: space.md,
  },
  ctaRow: {
    flexDirection:  'row',
    alignItems:     'center',
    justifyContent: 'space-between',
  },
  skip: {
    ...typography.caption,
    color: text.muted,
  },
  ctaBtn: {
    backgroundColor: brand[500],
    borderRadius:    radius.pill,
    paddingVertical: space.sm,
    paddingHorizontal: space.base,
  },
  ctaBtnText: {
    ...typography.caption,
    color:      text.primary,
    fontWeight: '700' as const,
  },
});
