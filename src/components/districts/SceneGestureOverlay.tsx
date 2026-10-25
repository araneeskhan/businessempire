import React, { createContext, forwardRef, useCallback, useContext, useMemo, useRef } from 'react';
import { PanResponder, Platform, Pressable, StyleSheet, View, type GestureResponderEvent, type PressableProps } from 'react-native';

const CanSelect = createContext<() => boolean>(() => true);

export const SceneLabel = forwardRef<View, PressableProps>(function SceneLabel(props, ref) {
  const canSelect = useContext(CanSelect);
  return <Pressable {...props} ref={ref} onPress={event => { if (canSelect()) props.onPress?.(event); }} />;
});

function sample(event: GestureResponderEvent) {
  const touches = event.nativeEvent.touches;
  if (!touches.length) return null;
  const count = Math.min(2, touches.length);
  const a = touches[0], b = touches[count - 1];
  return { count, x: (a.pageX + b.pageX) / 2, y: (a.pageY + b.pageY) / 2,
    distance: count > 1 ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0 };
}

/** Labels stay tappable, but dragging them moves the same camera as the scenery. */
export function SceneGestureOverlay({ children, onPan, onZoom, testID }: {
  children?: React.ReactNode; onPan: (dx: number, dy: number) => void;
  onZoom: (amount: number) => void; testID?: string;
}) {
  const callbacks = useRef({ onPan, onZoom });
  callbacks.current = { onPan, onZoom };
  const previous = useRef<ReturnType<typeof sample>>(null);
  const suppressPressUntil = useRef(0);
  const canSelect = useCallback(() => Date.now() >= suppressPressUntil.current, []);
  const responder = useMemo(() => PanResponder.create({
    // Waiting for movement lets a normal tap reach the original building button.
    onStartShouldSetPanResponderCapture: event => {
      if (event.nativeEvent.touches.length === 1) {
        previous.current = sample(event); suppressPressUntil.current = 0;
      }
      return event.nativeEvent.touches.length > 1;
    },
    onMoveShouldSetPanResponderCapture: (event, state) => event.nativeEvent.touches.length > 1 || Math.hypot(state.dx, state.dy) > 6,
    onPanResponderGrant: event => {
      const start = previous.current, next = sample(event);
      previous.current = next; suppressPressUntil.current = Infinity;
      // A quick swipe can end just after capture; don't discard its first movement.
      // PanResponder resets dx/dy before granting, so use the recorded touch origin.
      if (start?.count === 1 && next?.count === 1) callbacks.current.onPan(next.x - start.x, next.y - start.y);
    },
    onPanResponderMove: event => {
      const next = sample(event), last = previous.current;
      previous.current = next;
      // Rebase when fingers are added/removed instead of jumping to a new centroid.
      if (!next || !last || next.count !== last.count) return;
      if (next.count > 1) callbacks.current.onZoom((next.distance - last.distance) * .008);
      callbacks.current.onPan(next.x - last.x, next.y - last.y);
    },
    onPanResponderRelease: () => { previous.current = null; suppressPressUntil.current = Date.now() + 180; },
    onPanResponderTerminate: () => { previous.current = null; suppressPressUntil.current = Date.now() + 180; },
    onPanResponderTerminationRequest: () => false,
  }), []);
  return <CanSelect.Provider value={canSelect}><View testID={testID} pointerEvents="box-none" style={styles.overlay} {...responder.panHandlers}>{children}</View></CanSelect.Provider>;
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, ...(Platform.OS === 'web' ? { touchAction: 'none' } as object : {}) },
});
