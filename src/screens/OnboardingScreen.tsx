import React, { useEffect, useRef, useState } from 'react';
import {
  View, StyleSheet, useWindowDimensions,
  ScrollView, Pressable, Animated, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { useGameStore } from '../store/gameStore';
import { empireNameError, normalizeIdentityName, EMPIRE_NAME_MAX } from '../utils/playerName';
import { GameBackground } from '../components/ui/GameBackground';
import {
  Panel, Well, Btn3D, IconBtn3D, Slot3D, Surface3D, Input3D, Icon3D,
  T3D, Body, Caption, glyphOn,
  type MaterialName, type GlyphName,
} from '../components/ui3d';
import AvatarPicker from '../components/AvatarPicker';
import { haptics } from '../theme/haptics';
import { LanguageOptions } from '../components/LanguagePicker';
import { t, useLanguage, useLanguageState } from '../i18n';
import { directionProps } from '../i18n/layoutDirection';

/**
 * ⚠️ The four hero marks were `Icons.*` BITMAPS, and this is the first screen a
 * downloaded app ever shows.
 *
 * `createImageGameIcon` renders a `size × size` box containing an <Image> at
 * `size × 2.4` with no `overflow: hidden` — so `size={48}` painted a 115px
 * picture, measured in the browser at 115×115 inside a `Slot3D size={104}`.
 * The mark spilled past the frame of the slot it was supposed to be sitting in,
 * on every slide, and `color="#FFFFFF"` was ignored outright (a bitmap has no
 * tint path). Each PNG also carries its own aspect ratio and baked-in
 * transparent margin, so the four marks a new player pages through arrived at
 * four different visual sizes.
 */
interface Slide {
  glyph: GlyphName;
  title: string;
  body: string;
  material: MaterialName;
  tags: string[];
}

const SLIDES: Slide[] = [
  {
    glyph: 'property',
    title: 'Build Your Empire',
    body: 'Build an apartment to start earning rent.',
    material: 'indigo',
    tags: ['Apartments', 'Offices', 'Malls', 'Skyscrapers'],
  },
  {
    glyph: 'trending',
    title: 'Passive Income, 24/7',
    body: 'Income is collected automatically. Upgrades increase earnings; offline income is reduced.',
    material: 'teal',
    tags: ['Auto-collect', 'Managers', 'Upgrades', 'Milestones'],
  },
  {
    // The core loop in one slide: one spine (Empire HQ) that needs BOTH halves
    // of the game, and one pinned order that always says what to do next.
    glyph: 'crown',
    title: 'Grow your Empire HQ',
    body: "Every HQ level needs your businesses and your army. Follow your Boss's Order — it always shows the next step.",
    material: 'gold',
    tags: ['Empire HQ', "Boss's Orders", 'Army', 'Districts'],
  },
  {
    glyph: 'globe',
    title: 'Compete Globally',
    body: 'Sign in to back up your progress and use the leaderboard. Keep growing your empire across devices.',
    material: 'green',
    tags: ['Cloud Save', 'Multi-device', 'Leaderboard', 'Real-time'],
  },
];

const LANGUAGE_SLIDE_INDEX = SLIDES.length;
const NAME_SLIDE_INDEX = LANGUAGE_SLIDE_INDEX + 1;
const TOTAL_STEPS = SLIDES.length + 2;
const NAME_MATERIAL: MaterialName = 'gold';

interface Props { onDone: () => void }

/** Small outlined feature tag. */
function Tag({ label, material }: { label: string; material: MaterialName }) {
  return (
    <Surface3D material={material} radius={999} depth={2} stroke={1.5} grow={false} contentStyle={s.tag}>
      <T3D localize variant="label" size={10} stroke={0}>{label}</T3D>
    </Surface3D>
  );
}

export default function OnboardingScreen({ onDone }: Props) {
  const language = useLanguage();
  const languageState = useLanguageState();
  const { width, height } = useWindowDimensions();
  const [languageConfirmed, setLanguageConfirmed] = useState(false);
  const setEmpireNamee = useGameStore(st => st.setEmpireNamee);
  const setAvatarId    = useGameStore(st => st.setAvatarId);
  const storeAvatarId  = useGameStore(st => st.avatarId);

  const [page, setPage] = useState(0);
  const [empireInput, setEmpireInput] = useState('');

  // ⚠️ `useState(storeAvatarId)` would be WRONG, and quietly so.
  //
  // zustand's persist middleware rehydrates ASYNCHRONOUSLY from AsyncStorage,
  // so the value present at this component's first render is the slice's
  // hard-coded default, not the save's. A `useState` seed freezes that default
  // — and then `handleStart` writes the frozen value back over whatever
  // rehydration restored a moment later, i.e. onboarding silently resets an
  // identity nobody asked it to touch.
  //
  // Holding `null` for "the player has not chosen on this screen" and falling
  // through to the live store value removes the whole class: before a tap the
  // grid tracks the store (including across rehydration), after a tap the tap
  // wins, and an untouched Start writes the store's own value back unchanged.
  const [avatarPick, setAvatarPick] = useState<string | null>(null);
  const avatarSelected = avatarPick ?? storeAvatarId;
  const scrollRef = useRef<ScrollView>(null);
  const lastWidth = useRef(width);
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
  const isLanguageStep = page === LANGUAGE_SLIDE_INDEX;

  useEffect(() => {
    lastWidth.current = width;
    if (page < SLIDES.length) scrollRef.current?.scrollTo({ x: page * width, animated: false });
  }, [width, page]);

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
      scrollRef.current?.scrollTo({ x: next * width, animated: true });
    }
  };

  const handleStart = () => {
    if (!languageConfirmed || languageState.saving) { setPage(LANGUAGE_SLIDE_INDEX); return; }
    const trimmed = normalizeIdentityName(empireInput);
    if (trimmed && empireNameError(trimmed)) return;
    if (trimmed.length > 0) setEmpireNamee(trimmed);
    // Written unconditionally, unlike the name: there is no "no identity"
    // state to preserve — the picker always has exactly one selection, and if
    // the player never touched it that write is the store's own default going
    // back in unchanged. `avatarId` is already in `partialize` and in
    // `SAVE_KEYS`, so the choice survives a restart AND a reinstall with no
    // SAVE_VERSION bump.
    setAvatarId(avatarSelected);
    onDone();
  };

  const isLastInfo = page === SLIDES.length - 1;

  return (
    <KeyboardAvoidingView style={s.flex1} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <GameBackground style={s.root}>
        <SafeAreaView style={s.safe} edges={['top', 'bottom']}>

          {/* Skip — info slides only */}
          {!isLastInfo && !isNameStep && !isLanguageStep && (
            <Pressable
              style={s.skip}
              onPress={() => goTo(LANGUAGE_SLIDE_INDEX)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t('Skip')}
            >
              <Caption localize size={13}>Skip</Caption>
            </Pressable>
          )}

          {isLanguageStep ? (
            <View style={[s.slideWrap, s.languageStep]} testID="onboarding-language-step">
              <View style={s.languageHeading}>
                <Slot3D size={44} material="teal" icon={<Icon3D name="globe" size={25} material="paper" />} />
                <T3D localize variant="display" size={24} containerStyle={s.languageTitle}>Choose language</T3D>
              </View>
              <LanguageOptions maxGridHeight={Math.max(140, height - 370)} />
            </View>
          ) : isNameStep ? (
            /* ── NAME YOUR EMPIRE ── */
            <Animated.View style={[s.slideWrap, { width, opacity: nameFade }]}>
              {/* ⚠️ This step asks TWO questions now, so its body scrolls.
                  The four info slides centre their content in a fixed-height
                  panel (`slideBody`); the identity grid plus its dossier adds
                  ~260px on top of the logo, title, blurb and input, which
                  overflows that panel on a 360×640 phone — and a `Panel` clips
                  its face to the radius, so the overflow is not merely ugly,
                  it is unreachable. `nameBody` gives the ScrollView the panel's
                  height and the content centres only when it fits. */}
              <Panel padding={20} elevation="lg" style={s.flex1} bodyStyle={s.nameBody}>
                <ScrollView
                  style={s.flex1}
                  contentContainerStyle={s.nameScroll}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                >
                  {/* ⚠️ The wordmark used to open this step and is deliberately
                      gone. Measured at 360×640: the step's content ran 663px in
                      a 447px frame, so 216px sat below a fold with no cue —
                      including THREE OF THE SIX identities, under a chip
                      reading "6 Archetypes". 86px of that was a decorative
                      image, on the one step that asks the player to do
                      something. The brand is already on the loading screen and
                      across the four slides they just paged through. */}
                  <T3D localize variant="display" size={24} align="center">Name Your Empire</T3D>
                  <Body localize align="center" ink="soft">
                    Your name appears on your profile and the global leaderboard.
                  </Body>

                  <Well style={s.inputWrap} contentStyle={s.inputWell}>
                    <Input3D
                      style={s.input}
                      placeholder="e.g. Dark Horse Corp"
                      value={empireInput}
                      onChangeText={setEmpireInput}
                      maxLength={EMPIRE_NAME_MAX}
                      // ⚠️ NOT `autoFocus`. It was correct while this step held
                      // one field and nothing else; with the identity grid
                      // below, raising the keyboard on mount covers the half of
                      // the step the player has not been told about yet, and
                      // the only cue that it exists is a scrollbar that is
                      // hidden. The field is the first thing under the title —
                      // tapping it is not a discovery problem.
                      autoCapitalize="words"
                      returnKeyType="done"
                      onSubmitEditing={handleStart}
                    />
                    <Caption size={10} align="center">{Array.from(empireInput.trim()).length}/{EMPIRE_NAME_MAX}</Caption>
                    {!!empireInput.trim() && !!empireNameError(empireInput) && <Caption localize size={11} ink="bad" align="center">{empireNameError(empireInput)}</Caption>}
                  </Well>

                  {/* The "you can set this later" caption that lived here is
                      gone too: the primary button already reads "Start Without
                      a Name", which says the same thing as an ACTION and stays
                      visible no matter where the step is scrolled to. */}

                  {/* Second question, same step. The picker draws its own
                      "Choose Character Identity" header, so it reads as a
                      labelled section under the display title rather than as
                      loose controls. Both choices commit together on Start. */}
                  <View style={s.avatarSection}>
                    <AvatarPicker selected={avatarSelected} onSelect={setAvatarPick} />
                  </View>
                </ScrollView>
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
              {...directionProps('ltr', s.flex1)}
            >
              {SLIDES.map((sl, i) => (
                  <Animated.View key={sl.title} {...directionProps(language.rtl ? 'rtl' : 'ltr', s.slideWrap)} style={[
                    directionProps(language.rtl ? 'rtl' : 'ltr', s.slideWrap).style, { width, opacity: i === page ? fadeAnim : 1 }]}>
                    <Panel padding={24} elevation="lg" style={s.flex1} bodyStyle={s.slideBody}>
                      <Slot3D
                        size={104}
                        material={sl.material}
                        icon={<Icon3D name={sl.glyph} size={52} material={glyphOn(sl.material)} />}
                      />

                      <T3D localize variant="display" size={26} align="center">{sl.title}</T3D>
                      <Body localize align="center" ink="soft" style={s.bodyText}>{sl.body}</Body>

                      <View style={s.tagsRow}>
                        {sl.tags.map(t => <Tag key={t} label={t} material={sl.material} />)}
                      </View>
                    </Panel>
                  </Animated.View>
              ))}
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
                    onPress={() => goTo(i === NAME_SLIDE_INDEX && !languageConfirmed ? LANGUAGE_SLIDE_INDEX : i)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={(i + 1) + ' / ' + TOTAL_STEPS}
                    accessibilityState={{ selected: active }}
                  >
                    {/* An inactive page dot is `slate` — it is a Pressable that
                        navigates, so `dim` ("locked / unaffordable") reads as
                        "you cannot tap this" about the one control on screen
                        whose entire job is to be tapped. */}
                    <Surface3D
                      material={active ? mat : 'slate'}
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

            <View style={s.actions}>
            {(isLanguageStep || isNameStep) && <IconBtn3D material="steel" size={48}
              accessibilityLabel="Back" onPress={() => goTo(page - 1)}
              icon={<View style={language.rtl ? { transform: [{ scaleX: -1 }] } : undefined}><ArrowLeft size={18} color="#FFFFFF" /></View>} />}
            <View style={s.flex1}>
            {isNameStep ? (
              <Btn3D
                label={empireInput.trim().length > 0 ? 'Start Building' : 'Start Without a Name'}
                icon={<Icon3D name="sparkle" size={18} material="paper" />}
                material="green"
                size="lg"
                fullWidth
                glow
                haptic="success"
                disabled={!!empireInput.trim() && !!empireNameError(empireInput)}
                onPress={handleStart}
              />
            ) : (
              <Btn3D
                label={isLanguageStep ? 'Continue' : 'Next'}
                material="blue"
                size="lg"
                fullWidth
                trailing={<Icon3D name="arrowRight" size={18} material="paper" />}
                disabled={isLanguageStep && (languageState.saving || languageState.error)}
                onPress={() => {
                  if (isLanguageStep) {
                    if (languageState.saving || languageState.error) return;
                    setLanguageConfirmed(true);
                    goTo(NAME_SLIDE_INDEX);
                  } else goTo(page + 1);
                }}
              />
            )}
            </View>
            </View>
          </View>

        </SafeAreaView>
      </GameBackground>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  flex1: { flex: 1 },
  root:  { flex: 1 },
  safe:  { flex: 1, justifyContent: 'space-between' },

  skip: { alignSelf: 'flex-end', paddingHorizontal: 20, paddingTop: 8 },

  slideWrap: { flex: 1, paddingHorizontal: 20, paddingVertical: 12 },
  languageStep: { gap: 16, justifyContent: 'center', minHeight: 0 },
  languageHeading: { flexDirection: 'row', alignItems: 'center', gap: 12, maxWidth: 560, width: '100%', alignSelf: 'center' },
  languageTitle: { flex: 1, minWidth: 0 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  slideBody: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },

  // The panel body is the ScrollView's frame, so it must NOT centre or gap —
  // both belong to the scrolling content, or a list taller than the frame gets
  // pushed off both ends at once.
  nameBody:   { flex: 1 },
  nameScroll: { alignItems: 'center', gap: 10, flexGrow: 1, justifyContent: 'center' },
  avatarSection: { alignSelf: 'stretch', marginTop: 2 },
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

  bottom:  { paddingHorizontal: 20, paddingBottom: 24, gap: 18 },
  dotsRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  dot:       { width: 8, height: 8 },
  dotActive: { width: 24 },
});
