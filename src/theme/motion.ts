/**
 * Motion tokens — all animation timing goes through here.
 * Use these in withTiming / Animated.timing duration args.
 * Never hardcode 150/250/400 in component files.
 */

export const duration = {
  fast:  150,   // micro interactions: button press, badge pop
  input: 200,   // input focus/blur border glow
  base:  250,   // most transitions: modal open, tab switch, card expand
  slow:  400,   // cinematic: sheet slide-up, page transition, large reveal
  idle: 1800,   // ambient idle animations (floating bubbles, pulse loops)
} as const;

/** Shake animation — error feedback on form submit */
export const shakeDurations = [55, 55, 45, 45, 35] as const;

/** Spring configs for Reanimated withSpring */
export const spring = {
  snappy: { damping: 20, stiffness: 400 },  // button scale, chip select
  smooth: { damping: 18, stiffness: 220 },  // tab pill, indicator slide
  gentle: { damping: 15, stiffness: 140 },  // sheet open, modal entrance
} as const;

/** Easing for Animated.timing (Bezier strings for RN Easing) */
export const easing = {
  // standard deceleration — entering elements
  decelerate: [0.0, 0.0, 0.2, 1.0] as [number, number, number, number],
  // standard acceleration — exiting elements
  accelerate: [0.4, 0.0, 1.0, 1.0] as [number, number, number, number],
  // sharp — small utility actions
  sharp: [0.4, 0.0, 0.6, 1.0] as [number, number, number, number],
} as const;

/** Dismiss threshold for swipe gestures (px) */
export const swipeThreshold = 80;
