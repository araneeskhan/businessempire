import React, { useEffect } from 'react';
import { View, Text, Pressable, StyleSheet, Dimensions } from 'react-native';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useSharedValue, useAnimatedStyle,
  withSpring, interpolate,
  Extrapolation,
  SharedValue,
} from 'react-native-reanimated';
import { colors, borderRadius } from '../theme';

const { width } = Dimensions.get('window');
const TAB_BAR_W = width - 32;
const NUM_TABS = 5;
const TAB_W = TAB_BAR_W / NUM_TABS;

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

const TABS: Record<string, { active: IoniconName; inactive: IoniconName; label: string }> = {
  Dashboard:   { active: 'home',         inactive: 'home-outline',         label: 'Home'      },
  Properties:  { active: 'business',     inactive: 'business-outline',     label: 'Empire'    },
  Portfolio:   { active: 'pie-chart',    inactive: 'pie-chart-outline',    label: 'Portfolio' },
  Finance:     { active: 'trending-up',  inactive: 'trending-up-outline',  label: 'Finance'   },
  Leaderboard: { active: 'trophy',       inactive: 'trophy-outline',       label: 'Ranks'     },
};

function TabItem({
  route, index, activeIndex, isFocused, onPress,
}: {
  route: { name: string };
  index: number;
  activeIndex: SharedValue<number>;
  isFocused: boolean;
  onPress: () => void;
}) {
  const tab = TABS[route.name] ?? { active: 'ellipse', inactive: 'ellipse-outline', label: route.name };
  const scale = useSharedValue(1);

  const iconStyle = useAnimatedStyle(() => {
    const focused = interpolate(
      activeIndex.value,
      [index - 0.5, index, index + 0.5],
      [0, 1, 0],
      Extrapolation.CLAMP,
    );
    return {
      transform: [{ scale: interpolate(focused, [0, 1], [0.85, 1.1], Extrapolation.CLAMP) }],
      opacity: interpolate(focused, [0, 1], [0.5, 1], Extrapolation.CLAMP),
    };
  });

  const labelStyle = useAnimatedStyle(() => {
    const focused = interpolate(
      activeIndex.value,
      [index - 0.5, index, index + 0.5],
      [0, 1, 0],
      Extrapolation.CLAMP,
    );
    return {
      opacity: interpolate(focused, [0, 1], [0, 1], Extrapolation.CLAMP),
    };
  });

  return (
    <Pressable
      style={styles.tabItem}
      onPressIn={() => { scale.value = withSpring(0.88, { damping: 15, stiffness: 400 }); }}
      onPressOut={() => { scale.value = withSpring(1,    { damping: 10, stiffness: 300 }); }}
      onPress={onPress}
    >
      <Animated.View style={[styles.tabInner, { transform: [{ scale }] }]}>
        <Animated.View style={iconStyle}>
          <Ionicons
            name={isFocused ? tab.active : tab.inactive}
            size={26}
            color={isFocused ? '#fff' : '#64748B'}
          />
        </Animated.View>
        <Animated.Text style={[styles.tabLabel, labelStyle]}>
          {tab.label}
        </Animated.Text>
      </Animated.View>
    </Pressable>
  );
}

export function FloatingTabBar({ state, navigation }: BottomTabBarProps) {
  const insets      = useSafeAreaInsets();
  const activeIndex = useSharedValue(state.index);

  useEffect(() => {
    activeIndex.value = withSpring(state.index, { damping: 18, stiffness: 200 });
  }, [state.index]);

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: withSpring(activeIndex.value * TAB_W, { damping: 18, stiffness: 200 }) }],
  }));

  return (
    <View style={[styles.wrapper, { bottom: Math.max(insets.bottom, 16) + 8 }]} pointerEvents="box-none">
      <View style={[styles.container, { width: TAB_BAR_W }]}>
        <View style={styles.blur}>
          {/* Animated pill indicator */}
          <Animated.View style={[styles.pill, pillStyle]} pointerEvents="none">
            <LinearGradient
              colors={[colors.primary, colors.primaryDark]}
              style={styles.pillGrad}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            />
          </Animated.View>

          {/* Tab items */}
          <View style={styles.tabs}>
            {state.routes.map((route, index) => (
              <TabItem
                key={route.key}
                route={route}
                index={index}
                activeIndex={activeIndex}
                isFocused={state.index === index}
                onPress={() => {
                  if (state.index !== index) {
                    navigation.navigate(route.name);
                  }
                }}
              />
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    // bottom is set dynamically via inline style using safe area insets
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  container: {
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderBottomWidth: 4,
    borderBottomColor: '#CBD5E1',
    backgroundColor: 'rgba(26, 32, 55, 0.97)',
  },
  blur: {
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  tabs: {
    flexDirection: 'row',
    height: 68,
  },
  tabItem: {
    width: TAB_W,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabInner: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabLabel: {
    fontSize: 11,
    fontFamily: 'Nunito_700Bold',
    color: '#fff',
    letterSpacing: 0.3,
  },
  pill: {
    position: 'absolute',
    top: 8,
    left: 6,
    width: TAB_W - 12,
    height: 52,
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
  },
  pillGrad: {
    flex: 1,
  },
});
