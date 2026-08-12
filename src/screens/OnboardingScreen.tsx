import React, { useEffect, useRef, useState } from 'react';
import {
  View, StyleSheet, Dimensions,
  ScrollView, Pressable, Animated, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useGameStore } from '../store/gameStore';
import { Icons, type IconName } from '../theme/icons';
import { GameBackground } from '../components/ui/GameBackground';
import {
  Panel, Well, Btn3D, Slot3D, Surface3D, Input3D,
  T3D, Body, Caption,
  type MaterialName,
} from '../components/ui3d';
import { haptics } from '../theme/haptics';

const { width: W } = Dimensions.get('window');

interface Slide {
  icon: IconName;
  title: string;
  body: string;
  material: MaterialName;
  tags: string[];
}

const SLIDES: Slide[] = [
  {
    icon: 'property',
    title: 'Build Your Empire',
    body: 'Start with $500 and grow into a global tycoon. Buy properties, earn passive income, and reinvest to build an unstoppable empire.',
    material: 'indigo',
    tags: ['Apartments', 'Offices', 'Malls', 'Skyscrapers'],
  },
  {
    icon: 'income',
    title: 'Passive Income, 24/7',
    body: "Every property you own generates cash every second — even when you're offline. Upgrade, hire managers, and watch the money roll in.",
    material: 'teal',
    tags: ['Auto-collect', 'Managers', 'Upgrades', 'Milestones'],
  },
  {
    icon: 'sparkles',
    title: 'Stocks, Mergers & More',
    body: 'Trade stocks, merge properties into 25× enterprises, run black market deals, and dominate the global leaderboard.',
    material: 'gold',
    tags: ['Contracts', 'Ventures', 'Black Market', 'Auctions'],
  },
  {
    icon: 'globe',
    title: 'Compete Globally',
    body: 'Your progress is saved to the cloud and synced across all your devices. Climb the real-time leaderboard against players worldwide.',
    material: 'green',
    tags: ['Cloud Save', 'Multi-device', 'Leaderboard', 'Real-time'],
  },
];

// The name step is a separate step after the 4 info slides.
const NAME_SLIDE_INDEX = SLIDES.length;
const TOTAL_STEPS = SLIDES.length + 1;
const NAME_MATERIAL: MaterialName = 'gold';

interface Props { onDone: () => void }

/** Small outlined feature tag. */
function Tag({ label, material }: { label: string; material: MaterialName }) {
  return (
    <Surface3D material={material} radius={999} depth={2} stroke={1.5} grow={false} contentStyle={s.tag}>
      <T3D variant="label" size={10} stroke={0}>{label}</T3D>
    </Surface3D>
  );
}

export default function OnboardingScreen({ onDone }: Props) {
  const setEmpireNamee = useGameStore(st => st.setEmpireNamee);
  const [page, setPage] = useState(0);
  const [empireInput, setEmpireInput] = useState('');
  const scrollRef = useRef<ScrollView>(null);
  const fadeAnim  = useRef(new Animated.Value(1)).current;
  // The name step is a completely separate Animated.View from the info
  // slides' ScrollView — going slide→slide keeps that ScrollView mounted
  // (just moves which page is visible), but going slide→name unmounts it
  // and mounts this one fresh. Sharing `fadeAnim` across that unmount is a
  // race: the fade-back-to-1 leg keeps targeting the native view that just
  // got destroyed, so it can never report back and the new tree renders
  // stuck at opacity 0. Its own value, faded in on its own mount, sidesteps
  // that entirely.
  const nameFade = useRef(new Animated.Value(0)).current;

  const isNameStep = page === NAME_SLIDE_INDEX;

  useEffect(() => {
    if (isNameStep) {
      nameFade.setValue(0);
      Animated.timing(nameFade, { toValue: 1, duration: 220, useNativeDriver: true }).start();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNameStep]);

  const goTo = (next: number) => {
    haptics.tap();
    Animated.sequence([
      Animated.timing(fadeAnim, { toValue: 0, duration: 120, useNativeDriver: true }),
      Animated.timing(fadeAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
    ]).start();
    setPage(next);
    // Only scroll within the info slides.
    if (next < SLIDES.length) {
      scrollRef.current?.scrollTo({ x: next * W, animated: true });
    }
  };

  const handleStart = () => {
    const trimmed = empireInput.trim();
    if (trimmed.length > 0) setEmpireNamee(trimmed);
    onDone();
  };

  const isLastInfo = page === SLIDES.length - 1;

  return (
    <KeyboardAvoidingView style={s.flex1} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <GameBackground style={s.root}>
        <SafeAreaView style={s.safe} edges={['top', 'bottom']}>

          {/* Skip — info slides only */}
          {!isLastInfo && !isNameStep && (
            <Pressable
              style={s.skip}
              onPress={() => goTo(NAME_SLIDE_INDEX)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Skip intro"
            >
              <Caption size={13}>Skip</Caption>
            </Pressable>
          )}

          {isNameStep ? (
            /* ── NAME YOUR EMPIRE ── */
            <Animated.View style={[s.slideWrap, { opacity: nameFade }]}>
              <Panel padding={24} elevation="lg" style={s.flex1} bodyStyle={s.slideBody}>
                <Slot3D size={104} material={NAME_MATERIAL} icon={<Icons.crown size={48} color="#FFFFFF" />} />

                <T3D variant="display" size={26} align="center">Name Your Empire</T3D>
                <Body align="center" ink="soft">
                  What will your empire be known as? This name appears on your profile and the
                  global leaderboard.
                </Body>

                <Well style={s.inputWrap} contentStyle={s.inputWell}>
                  <Input3D
                    style={s.input}
                    placeholder="e.g. Dark Horse Corp"
                    value={empireInput}
                    onChangeText={setEmpireInput}
                    maxLength={28}
                    autoFocus
                    autoCapitalize="words"
                    returnKeyType="done"
                    onSubmitEditing={handleStart}
                  />
                  <Caption size={10} align="center">{empireInput.trim().length}/28</Caption>
                </Well>

                {empireInput.trim().length === 0 && (
                  <Caption size={12} align="center">You can set this later in your profile</Caption>
                )}
              </Panel>
            </Animated.View>
          ) : (
            /* ── INFO SLIDES ── */
            <ScrollView
              ref={scrollRef}
              horizontal
              pagingEnabled
              scrollEnabled={false}
              showsHorizontalScrollIndicator={false}
              style={s.flex1}
            >
              {SLIDES.map((sl, i) => {
                const Ic = Icons[sl.icon];
                return (
                  <Animated.View key={sl.title} style={[s.slideWrap, { opacity: i === page ? fadeAnim : 1 }]}>
                    <Panel padding={24} elevation="lg" style={s.flex1} bodyStyle={s.slideBody}>
                      <Slot3D size={104} material={sl.material} icon={<Ic size={48} color="#FFFFFF" />} />

                      <T3D variant="display" size={26} align="center">{sl.title}</T3D>
                      <Body align="center" ink="soft" style={s.bodyText}>{sl.body}</Body>

                      <View style={s.tagsRow}>
                        {sl.tags.map(t => <Tag key={t} label={t} material={sl.material} />)}
                      </View>
                    </Panel>
                  </Animated.View>
                );
              })}
            </ScrollView>
          )}

          {/* Bottom controls */}
          <View style={s.bottom}>
            <View style={s.dotsRow}>
              {Array.from({ length: TOTAL_STEPS }).map((_, i) => {
                const active = i === page;
                const mat = i < SLIDES.length ? SLIDES[i].material : NAME_MATERIAL;
                return (
                  <Pressable
                    key={i}
                    onPress={() => !isNameStep && goTo(i)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Go to slide ${i + 1}`}
                    accessibilityState={{ selected: active, disabled: isNameStep }}
                  >
                    <Surface3D
                      material={active ? mat : 'dim'}
                      radius={5}
                      depth={2}
                      stroke={1.5}
                      grow={false}
                      contentStyle={[s.dot, active && s.dotActive]}
                    />
                  </Pressable>
                );
              })}
            </View>

            {isNameStep ? (
              <Btn3D
                label={empireInput.trim().length > 0 ? 'Start Building' : 'Start Without a Name'}
                icon={<Icons.sparkles size={18} color="#FFFFFF" />}
                material="green"
                size="lg"
                fullWidth
                glow
                haptic="success"
                onPress={handleStart}
              />
            ) : (
              <Btn3D
                label="Next"
                material="blue"
                size="lg"
                fullWidth
                trailing={<Icons.arrowRight size={18} color="#FFFFFF" />}
                onPress={() => goTo(isLastInfo ? NAME_SLIDE_INDEX : page + 1)}
              />
            )}
          </View>

        </SafeAreaView>
      </GameBackground>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  flex1: { flex: 1 },
  root:  { flex: 1 },
  safe:  { flex: 1 },

  skip: { alignSelf: 'flex-end', paddingHorizontal: 20, paddingTop: 8 },

  slideWrap: { width: W, paddingHorizontal: 20, paddingVertical: 16 },
  slideBody: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  bodyText:  { lineHeight: 22 },

  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  tag:     { paddingHorizontal: 12, paddingVertical: 5 },

  inputWrap: { alignSelf: 'stretch' },
  inputWell: { paddingHorizontal: 16, paddingVertical: 12, gap: 4 },
  // No `color` here on purpose — Input3D resolves it from the surface.
  input: {
    fontFamily: 'Fredoka_700Bold',
    fontSize: 20,
    textAlign: 'center',
    letterSpacing: 0.3,
    padding: 0,
  },

  bottom:  { paddingHorizontal: 20, paddingBottom: 20, gap: 18 },
  dotsRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  dot:       { width: 8, height: 8 },
  dotActive: { width: 24 },
});
