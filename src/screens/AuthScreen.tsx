import React, { useRef, useState, useEffect } from "react";
import {
  View,
  StyleSheet,
  Pressable,
  Image,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  Animated,
  ScrollView,
  BackHandler,
  type TextInputProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../store/authStore";
import { useGameStore } from "../store/gameStore";
import { getAvatar } from "../data/avatars";
import { empireName, empireNameError, normalizeIdentityName, normalizePlayerBio, playerNameError, PLAYER_NAME_MAX, EMPIRE_NAME_MAX } from "../utils/playerName";
import { Icons, type IconName } from "../theme/icons";
import { shakeDurations } from "../theme/motion";
import { GameBackground } from "../components/ui/GameBackground";
import {
  CheckEmailModal,
  type CheckEmailKind,
} from "../components/CheckEmailModal";
import { handleAuthDeepLink, looksLikeEmail } from "../lib/authLink";
import {
  Panel,
  Well,
  Btn3D,
  Slot3D,
  Icon3D,
  Tabs3D,
  Input3D,
  T3D,
  Value,
  ValueSm,
  Caption,
  Label,
  useInk,
  glyphOn,
  type MaterialName,
  type InkRole,
} from "../components/ui3d";

type Mode = "signin" | "signup" | "reset";

/**
 * A vector icon that takes its colour from the surface it lands on.
 *
 * It has to be a COMPONENT, not an element the parent builds inline: colour
 * must be resolved during render inside the <Well>, not at the point where the
 * element is authored. Pinning these to `inkOnDark` was the same defect as the
 * white TextInput — invisible the moment the recess renders light.
 */
function InkIcon({
  icon,
  size = 16,
  role = "muted",
}: {
  icon: IconName;
  size?: number;
  role?: InkRole;
}) {
  const palette = useInk();
  const Ic = Icons[icon];
  return <Ic size={size} color={palette[role]} />;
}

// ─────────────────────────────────────────────────────────────────────────────
// INPUT FIELD — a recessed Well that lights up on focus
// ─────────────────────────────────────────────────────────────────────────────
function Field({
  icon,
  placeholder,
  value,
  onChange,
  secureTextEntry,
  keyboardType,
  autoCapitalize,
  autoComplete,
  maxLength,
  rightEl,
  returnKeyType,
  onSubmitEditing,
}: {
  icon: IconName;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  secureTextEntry?: boolean;
  keyboardType?: any;
  autoCapitalize?: any;
  autoComplete?: any;
  maxLength?: number;
  rightEl?: React.ReactNode;
  returnKeyType?: TextInputProps["returnKeyType"];
  onSubmitEditing?: () => void;
}) {
  const [focused, setFocused] = useState(false);

  return (
    <Well
      style={[fi.wrap, focused && fi.wrapFocused]}
      contentStyle={fi.content}
    >
      <InkIcon icon={icon} role={focused ? "money" : "muted"} />
      <Input3D
        style={fi.input}
        placeholder={placeholder}
        value={value}
        onChangeText={onChange}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize ?? "none"}
        autoComplete={autoComplete}
        autoCorrect={false}
        maxLength={maxLength}
        returnKeyType={returnKeyType}
        onSubmitEditing={onSubmitEditing}
        accessibilityLabel={placeholder}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      {rightEl}
    </Well>
  );
}

const fi = StyleSheet.create({
  wrap: { alignSelf: "stretch", borderColor: "rgba(0,0,0,0.35)" },
  wrapFocused: { borderColor: "#FFD24A" },
  content: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  // No `color` here on purpose — Input3D resolves it from the surface.
  input: {
    flex: 1,
    fontSize: 15,
    fontFamily: "Fredoka_500Medium",
    paddingVertical: 0,
  },
});

/**
 * Circular social / guest entry point.
 *
 * `disabled` exists because opening the OAuth browser sheet is not instant:
 * `signInWithOAuth` is a round trip before the sheet appears, and without a
 * held state the button looks inert and gets pressed again — which starts a
 * second auth session and leaves an orphaned one behind. It goes `dim`, which
 * is what `dim` means, and the caption says which one is in flight.
 */
function SocialButton({
  icon,
  image,
  label,
  material,
  onPress,
  disabled,
  busy,
}: {
  icon?: React.ReactNode;
  image?: any;
  label: string;
  material: MaterialName;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
}) {
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      style={so.wrap}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
    >
      <Slot3D size={54} material={disabled ? "dim" : material} icon={icon} image={image} />
      <Caption size={11}>{busy ? "Opening…" : label}</Caption>
    </Pressable>
  );
}

const so = StyleSheet.create({
  wrap: { alignItems: "center", gap: 6 },
});

// ─────────────────────────────────────────────────────────────────────────────
// MAIN SCREEN
// ─────────────────────────────────────────────────────────────────────────────
export default function AuthScreen() {
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const [empire, setEmpire] = useState(() => empireName(useGameStore.getState().empireNamee));
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [checking, setChecking] = useState(false);
  const [oauthBusy, setOauthBusy] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(() => Keyboard.isVisible());

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", () => setKeyboardVisible(true));
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setKeyboardVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  /**
   * The 'we sent you an email' dialog.
   *
   * ⚠️ This used to be `setInfo(...)` immediately followed by
   * `switchMode('signin')` — and `switchMode` clears `info`, in the same
   * handler, so the sign-up confirmation was wiped before React ever painted
   * it. Signing up looked like it had done nothing at all. It is a dialog now
   * for that reason and because the next step is in the player's inbox, not on
   * this screen. It carries the address it was sent to so a typo is
   * self-diagnosing.
   */
  const [sentTo, setSentTo] = useState<{
    kind: CheckEmailKind;
    email: string;
  } | null>(null);

  /**
   * Whether the RESET LINK request is in flight, tracked apart from `loading`.
   *
   * The forgot-password button and the main CTA share `loading`, so a single
   * flag would put "Sending…" on the forgot link while a plain Sign In was
   * running. Two different requests, two different labels.
   */
  const [resetSending, setResetSending] = useState(false);

  /**
   * The password was changed and the player has not acknowledged it yet.
   *
   * ⚠️ THE CONFIRMATION USED TO BE UNREACHABLE. The success path read
   * `setInfo("Password updated!")` followed immediately by
   * `switchMode("signin")`, and `switchMode` clears `info` — so the message was
   * wiped in the same render batch that set it. It could not have been seen
   * even in principle, and `setResetMode(false)` on the line between them
   * unmounts this whole screen anyway (App.tsx routes on `passwordResetMode`,
   * and a recovery link is a real session, so clearing the flag drops the
   * player straight into the game). The one thing they needed to know — that
   * the new password took — was the one thing never shown.
   *
   * Holding reset mode until they press Continue is what makes the
   * confirmation a state rather than a message: nothing can race it away.
   */
  const [resetDone, setResetDone] = useState(false);

  /**
   * ⚠️ `disabled={busy}` DOES NOT STOP A DOUBLE TAP, AND NEITHER DOES A
   * `if (loading) return` GUARD. Both read state, and state is a snapshot: a
   * second press that lands in the same tick as the first sees `loading` still
   * false in its own closure, and React has not re-rendered yet so the prop is
   * still `disabled={false}`. Measured on the sign-in screen — five taps on
   * "Forgot password?" fired FIVE `/auth/v1/recover` requests through both
   * supposed guards.
   *
   * That is not a theoretical race. Supabase rate-limits recovery per address,
   * so taps 2–5 come back "you can only request this after 60 seconds" — and
   * the LAST reply wins the banner, so the screen ends up reporting a failure
   * for an email that was, in fact, sent. The player then waits for nothing.
   *
   * A ref is written synchronously, so it is the only guard that closes the
   * same-tick window. It is shared by every network handler on this screen
   * because they are mutually exclusive anyway — the same thing `busy` already
   * says at render level, said in a place that is true immediately.
   */
  const inFlight = useRef(false);

  const shakeAnim = useRef(new Animated.Value(0)).current;
  const setGuest = useAuthStore((s) => s.setGuest);
  const guestSignInOpen = useAuthStore((s) => s.guestSignInOpen);
  const closeGuestSignIn = useAuthStore((s) => s.closeGuestSignIn);
  const setSession = useAuthStore((s) => s.setSession);
  const passwordResetMode = useAuthStore((s) => s.passwordResetMode);
  const setResetMode = useAuthStore((s) => s.setPasswordResetMode);

  useEffect(() => {
    if (!guestSignInOpen || passwordResetMode) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!inFlight.current) closeGuestSignIn();
      return true;
    });
    return () => subscription.remove();
  }, [guestSignInOpen, passwordResetMode, closeGuestSignIn]);

  useEffect(() => {
    if (passwordResetMode) setMode("reset");
  }, [passwordResetMode]);

  const shake = () =>
    Animated.sequence([
      Animated.timing(shakeAnim, {
        toValue: 10,
        duration: shakeDurations[0],
        useNativeDriver: true,
      }),
      Animated.timing(shakeAnim, {
        toValue: -10,
        duration: shakeDurations[1],
        useNativeDriver: true,
      }),
      Animated.timing(shakeAnim, {
        toValue: 6,
        duration: shakeDurations[2],
        useNativeDriver: true,
      }),
      Animated.timing(shakeAnim, {
        toValue: -6,
        duration: shakeDurations[3],
        useNativeDriver: true,
      }),
      Animated.timing(shakeAnim, {
        toValue: 0,
        duration: shakeDurations[4],
        useNativeDriver: true,
      }),
    ]).start();

  const switchMode = (m: Mode) => {
    setMode(m);
    setError("");
    setInfo("");
  };

  const handleSubmit = async () => {
    setError("");
    setInfo("");
    if (mode === "reset") {
      if (!password.trim()) {
        setError("Enter a new password.");
        shake();
        return;
      }
      if (password.length < 6) {
        setError("Password must be at least 6 characters.");
        shake();
        return;
      }
      if (password !== confirmPass) {
        setError("Passwords do not match.");
        shake();
        return;
      }
      if (inFlight.current) return;
      inFlight.current = true;
      Keyboard.dismiss();
      setLoading(true);
      try {
        const { error: err } = await supabase.auth.updateUser({ password });
        if (err) {
          setError(err.message);
          shake();
          return;
        }
        setResetDone(true);
      } catch {
        setError("Something went wrong.");
        shake();
      } finally {
        inFlight.current = false;
        setLoading(false);
      }
      return;
    }
    if (!email.trim() || !password.trim()) {
      setError("Please fill in all fields.");
      shake();
      return;
    }
    if (!looksLikeEmail(email.trim())) {
      setError("That does not look like an email address.");
      shake();
      return;
    }
    const identityError = mode === "signup" ? playerNameError(username) || empireNameError(empire) : null;
    if (identityError) {
      setError(identityError);
      shake();
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      shake();
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    Keyboard.dismiss();
    setLoading(true);
    try {
      if (mode === "signup") {
        setChecking(true);
        const { data: taken, error: rpcErr } = await supabase.rpc(
          "is_username_taken",
          { uname: normalizeIdentityName(username) }
        );
        setChecking(false);
        if (rpcErr) {
          console.error("is_username_taken RPC failed:", rpcErr);
          setError(`Could not verify username: ${rpcErr.message}`);
          shake();
          return;
        }
        if (taken) {
          setError("Username already taken.");
          shake();
          return;
        }
        const { data, error: err } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: {
            username: normalizeIdentityName(username), empire_name: normalizeIdentityName(empire),
            avatar_id: getAvatar(useGameStore.getState().avatarId).id,
            player_bio: normalizePlayerBio(useGameStore.getState().playerBio),
          } },
        });
        if (err) {
          setError(err.message);
          shake();
          return;
        }
        useGameStore.getState().setEmpireNamee(normalizeIdentityName(empire));
        if (data.session) setSession(data.session);
        else {
          // Order matters: `switchMode` clears the banners, so the dialog is
          // opened AFTER it rather than being cleared by it.
          const sent = email.trim();
          switchMode("signin");
          setPassword("");
          setConfirmPass("");
          setSentTo({ kind: "confirm", email: sent });
        }
      } else {
        const { data, error: err } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (err) {
          setError(
            err.message.includes("Invalid login")
              ? "Wrong email or password."
              : err.message
          );
          shake();
          return;
        }
        if (data.session) setSession(data.session);
      }
    } catch {
      setError("Something went wrong.");
      shake();
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  };

  /**
   * ⚠️ THE SUCCESS URL IS CONSUMED HERE, NOT LEFT TO THE DEEP-LINK LISTENER.
   *
   * `openAuthSessionAsync` CAPTURES the redirect: on iOS the
   * ASWebAuthenticationSession swallows it and hands the URL back in
   * `result.url`, and no `Linking` 'url' event is ever emitted. The old code
   * only inspected `result.type === 'cancel'` and dropped `result.url` on the
   * floor, so it was relying on a listener in App.tsx that does not fire on
   * that platform — Google sign-in simply did nothing, with no error to show
   * for it. Handing the URL to the same `handleAuthDeepLink` the listener uses
   * makes both platforms take one code path instead of two.
   *
   * `dismiss` is a distinct outcome from `cancel` (swipe-down vs the Cancel
   * button) and both mean 'the player backed out', so neither is an error
   * worth a red banner — but the busy state has to come off either way, which
   * is what the `finally` is for.
   */
  const handleOAuth = async (provider: "google") => {
    if (oauthBusy) return;
    setError("");
    setInfo("");
    // See `inFlight` — a second tap on the provider button in the same tick
    // opens a second auth session on top of the first.
    if (inFlight.current) return;
    inFlight.current = true;
    setOauthBusy(true);
    try {
      const redirectUri = Linking.createURL("/auth/callback");
      const { data, error: err } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: redirectUri, skipBrowserRedirect: true },
      });
      if (err || !data.url) {
        setError(err?.message ?? `Could not start ${provider} sign-in.`);
        return;
      }
      const result = await WebBrowser.openAuthSessionAsync(
        data.url,
        redirectUri
      );
      if (result.type === "success" && result.url) {
        const ok = await handleAuthDeepLink(result.url);
        if (!ok) setError("Google sign-in did not complete. Try again.");
        return;
      }
      if (result.type === "cancel" || result.type === "dismiss")
        setInfo("Sign-in cancelled.");
    } catch {
      setError("Could not reach the sign-in page. Check your connection.");
    } finally {
      inFlight.current = false;
      setOauthBusy(false);
    }
  };

  /**
   * ⚠️ The result of `resetPasswordForEmail` is CHECKED.
   *
   * It used to be discarded and the success message printed unconditionally,
   * so the two failures that actually happen in the field — Supabase's
   * per-address rate limit ('you can only request this after 60 seconds') and
   * a plain network drop — both reported 'Reset link sent'. A player then
   * waits on an email that was never sent, and the app told them it was.
   *
   * `busy` also matters here: without it the button re-fires on every tap and
   * every extra tap is another rate-limit rejection the player cannot see.
   */
  const handleForgotPassword = async () => {
    setError("");
    setInfo("");
    const addr = email.trim();
    if (!addr) {
      setError("Enter your email first, then tap forgot password.");
      return;
    }
    if (!looksLikeEmail(addr)) {
      setError("That does not look like an email address.");
      shake();
      return;
    }
    // See `inFlight` — the guard has to sit here, immediately before the only
    // async call, so the validation returns above can never leave it stuck on.
    if (inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    setResetSending(true);
    try {
      const { error: err } = await supabase.auth.resetPasswordForEmail(addr, {
        redirectTo: Linking.createURL("/auth/callback"),
      });
      if (err) {
        setError(err.message);
        shake();
        return;
      }
      setSentTo({ kind: "reset", email: addr });
    } catch {
      setError("Could not reach the server. Check your connection.");
      shake();
    } finally {
      inFlight.current = false;
      setLoading(false);
      setResetSending(false);
    }
  };

  /**
   * Leave the reset form without setting a new password.
   *
   * ⚠️ The reset screen had NO WAY OUT. `passwordResetMode` was cleared only
   * by a successful `updateUser`, and App.tsx routes to AuthScreen whenever it
   * is true — so a player who opened the link and changed their mind was stuck
   * on this form for good. Signing out would have been the obvious escape and
   * is the wrong one: `authStore.signOut()` wipes the local save.
   *
   * A recovery link is a real session, so simply dropping reset mode lands
   * them in the game signed in, with the old password still valid. Nothing is
   * destroyed and nothing is half-applied.
   */
  const handleCancelReset = () => {
    setError("");
    setInfo("");
    setPassword("");
    setConfirmPass("");
    setResetDone(false);
    setResetMode(false);
    setMode("signin");
  };

  /** Acknowledge the change and go on into the game. See `resetDone`. */
  const handleResetAck = () => {
    setPassword("");
    setConfirmPass("");
    setResetDone(false);
    setResetMode(false);
    setMode("signin");
  };

  const isSignIn = mode === "signin";
  const isReset = mode === "reset";
  const busy = loading || checking || oauthBusy;

  const passwordToggle = (
    <Pressable
      onPress={() => setShowPass((v) => !v)}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel="Toggle password visibility"
    >
      <InkIcon icon={showPass ? "eyeOff" : "eye"} />
    </Pressable>
  );

  return (
    <GameBackground style={s.root}>
      <SafeAreaView style={s.safe} edges={["top", "bottom"]}>
        <KeyboardAvoidingView style={s.kav} behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <ScrollView
            style={s.formScroll}
            contentContainerStyle={[s.scroll, keyboardVisible && s.scrollFocused]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            {/* ══ HERO ══════════════════════════════════════════════════════ */}
            {!keyboardVisible && <View style={s.hero}>
              {/* The wordmark is the brand mark itself, so it is a bare
                  transparent <Image> — NOT a Slot3D. A slot paints a material:
                  a gold gradient face, a 2.5px stroke, a rim hairline and a
                  gloss sweep. Putting an already-finished 3D logo inside one
                  framed it in a yellow tile and cropped it to a square, which
                  is the artwork fighting the kit rather than using it.
                  It also replaces the "Business Empire" caption that used to
                  sit under it — the logo prints that name in 40px letters, so
                  the caption was the same fact twice. */}
              <Image
                source={require("../../assets/icons/logo_wordmark.png")}
                style={s.logo}
                resizeMode="contain"
                accessible
                accessibilityRole="image"
                accessibilityLabel="Business Empire"
              />
              <T3D variant="display" size={32} align="center">
                {isReset
                  ? "Reset Password"
                  : isSignIn
                  ? "Welcome Back"
                  : "Start Your Empire"}
              </T3D>
            </View>}

            {/* ══ FORM CARD ═════════════════════════════════════════════════ */}
            <Panel padding={16} elevation="lg">
              {resetDone ? (
                /* See `resetDone` — a STATE, not a message that gets cleared
                   on the next line. The player leaves on their own press. */
                <View style={s.doneBox}>
                  <Slot3D
                    size={56}
                    material="green"
                    icon={
                      <Icon3D
                        name="shield"
                        size={26}
                        material={glyphOn("green")}
                      />
                    }
                  />
                  <Value size={17} align="center">
                    Password updated
                  </Value>
                  <Caption size={12} align="center">
                    Your new password is live. Use it the next time you sign
                    in — this device is already signed in, so your empire is
                    waiting exactly where you left it.
                  </Caption>
                  <Btn3D
                    label="Continue"
                    material="blue"
                    size="lg"
                    fullWidth
                    glow
                    haptic="success"
                    onPress={handleResetAck}
                    style={s.cta}
                  />
                </View>
              ) : (
              <>
              {!isReset && (
                <Tabs3D
                  tabs={[
                    { key: "signin", label: "Sign In" },
                    { key: "signup", label: "Sign Up" },
                  ]}
                  active={mode}
                  onChange={(k) => switchMode(k as Mode)}
                  material="gold"
                  style={s.tabs}
                />
              )}

              {isReset && (
                <View style={s.resetRow}>
                  <Slot3D
                    size={40}
                    material="gold"
                    icon={<Icons.key size={19} color="#FFFFFF" />}
                  />
                  <Value size={15} containerStyle={s.shrink}>
                    Set a new password
                  </Value>
                </View>
              )}

              {/* Fields — the shake is the error feedback */}
              <Animated.View
                style={[s.fields, { transform: [{ translateX: shakeAnim }] }]}
              >
                {isReset ? (
                  <>
                    <Field
                      icon="key"
                      placeholder="New password (6+ characters)"
                      value={password}
                      onChange={setPassword}
                      secureTextEntry={!showPass}
                      rightEl={passwordToggle}
                    />
                    <Field
                      icon="key"
                      placeholder="Confirm new password"
                      value={confirmPass}
                      onChange={setConfirmPass}
                      secureTextEntry={!showPass}
                      returnKeyType="done"
                      onSubmitEditing={() => { void handleSubmit(); }}
                    />
                  </>
                ) : (
                  <>
                    {mode === "signup" && (<>
                      <Field
                        icon="user"
                        placeholder="Public player name"
                        value={username}
                        onChange={setUsername}
                        maxLength={PLAYER_NAME_MAX}
                      />
                      <Field icon="briefcase" placeholder="Empire name" value={empire} onChange={setEmpire}
                        autoCapitalize="words" maxLength={EMPIRE_NAME_MAX} />
                    </>)}
                    <Field
                      icon="mail"
                      placeholder="Your e-mail address"
                      value={email}
                      onChange={setEmail}
                      keyboardType="email-address"
                      autoComplete="email"
                    />
                    <Field
                      icon="key"
                      placeholder="Password"
                      value={password}
                      onChange={setPassword}
                      secureTextEntry={!showPass}
                      rightEl={passwordToggle}
                      returnKeyType="done"
                      onSubmitEditing={() => { void handleSubmit(); }}
                    />
                  </>
                )}
              </Animated.View>

              {isSignIn && (
                /* ⚠️ This carried no `disabled`, while the handler's own
                   header comment claimed `busy` was what stopped it re-firing.
                   Every extra tap is another Supabase rate-limit rejection the
                   player cannot see — and the FIRST one may already have
                   worked, so the screen ends up reporting a failure for a mail
                   that was sent. */
                <Pressable
                  onPress={handleForgotPassword}
                  hitSlop={10}
                  disabled={busy}
                  style={s.forgotBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Forgot password"
                  accessibilityState={{ disabled: busy }}
                >
                  <ValueSm size={12} ink={busy ? "muted" : "money"}>
                    {resetSending ? "Sending link…" : "Forgot password?"}
                  </ValueSm>
                </Pressable>
              )}

              {!!error && (
                <Well contentStyle={s.banner} style={s.bannerWrap}>
                  <InkIcon icon="warning" size={14} role="bad" />
                  <ValueSm size={12} ink="bad" containerStyle={s.shrink}>
                    {error}
                  </ValueSm>
                </Well>
              )}
              {!!info && (
                <Well contentStyle={s.banner} style={s.bannerWrap}>
                  {/* ⚠️ `Icons.sparkles` is one of the BITMAP overrides, and
                      `createImageGameIcon` paints an <Image> at size × 2.4 in a
                      size × size box with no `overflow: hidden` — so at 14 this
                      was a 34px picture spilling out of the banner, with
                      InkIcon's `role="good"` colour discarded outright. */}
                  <Icon3D name="sparkle" size={15} material="green" flat />
                  <ValueSm size={12} ink="good" containerStyle={s.shrink}>
                    {info}
                  </ValueSm>
                </Well>
              )}

              {/* The escape hatch. See handleCancelReset — without it this
                  form is the only screen in the app with no way off it. */}
              {isReset && (
                <Pressable
                  onPress={handleCancelReset}
                  hitSlop={10}
                  disabled={busy}
                  style={s.cancelReset}
                  accessibilityRole="button"
                  accessibilityLabel="Keep my current password"
                >
                  <Caption size={12}>
                    Changed your mind? Keep my current password
                  </Caption>
                </Pressable>
              )}

              {!isReset && (
                <>
                  <View style={s.orRow}>
                    <View style={s.orLine} />
                    <Label size={10}>Or sign in with</Label>
                    <View style={s.orLine} />
                  </View>

                  {/* Google only. The Apple button that used to sit here was
                      gated behind `Platform.OS === "ios"`, so on this app's one
                      shipping target it never rendered — removing it takes away
                      no sign-in route any player could reach. */}
                  <View style={s.socialRow}>
                    <SocialButton
                      label="Google"
                      material="paper"
                      icon={<Icons.google size={24} />}
                      disabled={busy}
                      busy={oauthBusy}
                      onPress={() => handleOAuth("google")}
                    />
                  </View>

                  <View style={s.switchRow}>
                    <Caption size={12}>
                      {isSignIn
                        ? "Don't have an account? "
                        : "Already have an account? "}
                    </Caption>
                    <Pressable
                      onPress={() => switchMode(isSignIn ? "signup" : "signin")}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel={isSignIn ? "Sign up" : "Sign in"}
                    >
                      <ValueSm size={12} ink="money">
                        {isSignIn ? "Sign up" : "Sign in"}
                      </ValueSm>
                    </Pressable>
                  </View>
                </>
              )}
              </>
              )}
            </Panel>
          </ScrollView>
          {!resetDone && <View style={s.actionFooter}>
            <Btn3D
              label={busy ? checking ? "Checking…" : "Please wait…" : isReset ? "Update Password" : isSignIn ? "Sign In" : "Sign Up"}
              material="blue"
              size="lg"
              fullWidth
              glow={!busy}
              disabled={busy}
              haptic="success"
              onPress={handleSubmit}
            />
            {!isReset && !keyboardVisible && <Btn3D label={guestSignInOpen ? 'Back to Empire' : 'Continue as Guest'} material="steel" fullWidth
              disabled={busy} onPress={() => {
                if (inFlight.current) return;
                Keyboard.dismiss();
                if (guestSignInOpen) closeGuestSignIn();
                else setGuest();
              }} />}
          </View>}
        </KeyboardAvoidingView>
      </SafeAreaView>

      <CheckEmailModal
        visible={sentTo !== null}
        kind={sentTo?.kind ?? "confirm"}
        email={sentTo?.email ?? ""}
        onClose={() => setSentTo(null)}
      />
    </GameBackground>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
  kav: { flex: 1 },
  actionFooter: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 8, flexShrink: 0 },
  formScroll: { flex: 1, minHeight: 0 },
  scroll: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 24,
    gap: 22,
  },
  scrollFocused: { justifyContent: "flex-start", paddingVertical: 12 },
  shrink: { flex: 1, minWidth: 0 },

  hero: { alignItems: "center", gap: 8 },

  /**
   * ⚠️ EXPLICIT width AND height — never `aspectRatio`.
   *
   * `aspectRatio: 1.927` is correct under Yoga but react-native-web resolves
   * the hero's COLUMN flex first: `flex-basis: auto` takes the child's content
   * height as the main size, which wins over `aspect-ratio`, and the box
   * measured 320x262 (the asset's raw height) instead of 320x166. Sizing both
   * axes by hand is identical on both renderers.
   *
   * 300 fits the narrowest phone this app targets — `scroll` pads 16 each
   * side, so a 360dp screen leaves 328 — and `maxWidth` catches anything
   * narrower. `resizeMode="contain"` means a clamped box only ever adds
   * transparent slack; it can never stretch or crop the letters.
   */
  logo: { width: 300, maxWidth: "100%", height: 156 },

  tabs: { marginBottom: 14 },
  fields: { gap: 10 },

  resetRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 14,
  },

  forgotBtn: { alignSelf: "flex-end", paddingVertical: 8 },
  doneBox: { alignItems: "center", gap: 10, paddingVertical: 4 },

  bannerWrap: { marginTop: 4 },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },

  cta: { marginTop: 12 },
  cancelReset: { alignSelf: "center", paddingVertical: 12, marginTop: 4 },

  orRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 18,
    marginBottom: 14,
  },
  orLine: { flex: 1, height: 1.5, backgroundColor: "rgba(255,255,255,0.14)" },

  socialRow: { flexDirection: "row", justifyContent: "center", gap: 22 },

  switchRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 18,
  },
});
