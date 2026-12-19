import { redirects } from "../services/authLinks";
import { Linking } from "react-native";
import { googleEnabled } from "../services/db";
import { Artwork, Wizard } from "./welcome";
import * as Secure from "expo-secure-store";
import { rememberSession } from "../services/db";
import { useScreenBack } from "../hooks/navigation";
import { useState, useEffect, useRef } from "react";
import {
  ScrollView,
  Keyboard,
  TouchableOpacity,
  View,
  Text,
  Pressable,
  TextInput,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { B, Card, T, dialog, usePalette, usePrefs } from "../components/ui";
import { db, configured } from "../services/db";
import { Brand } from "../components/trading";

type Page = "login" | "register" | "wizard";
export function Login() {
  const c = usePalette(),
    theme = usePrefs();
  const [page, go] = useState<Page>(() =>
      Secure.getItem("setup-complete") === "yes" ? "login" : "wizard",
    ),
    [step, jump] = useState(0),
    [confirm, setConfirm] = useState(""),
    [shown, show] = useState(false),
    [repeated, reveal] = useState(false),
    [remember, keep] = useState(true);
  function finish() {
    Secure.setItem("setup-complete", "yes");
    navigate("login");
  }
  const [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [reg, setReg] = useState(false),
    [notice, inform] = useState(""),
    [error, warn] = useState("");
  function navigate(p: Page) {
    warn("");
    setPassword("");
    setConfirm("");
    show(false);
    reveal(false);
    inform("");
    go(p);
    if (p === "login" || p === "register") setReg(p === "register");
  }
  function back() {
    if (page === "wizard") {
      if (step > 0) jump(step - 1);
      else finish();
    } else {
      navigate("login");
    }
  }
  useScreenBack(false, page + step, back, page === "login");
  const [busy, setBusy] = useState(false);
  const [keyboardTop, setKeyboardTop] = useState<number>();
  const [top, setTop] = useState(0);
  const typing = keyboardTop !== undefined;
  const frame = useRef<View>(null);
  const scroll = useRef<ScrollView>(null);
  const revealSubmit = () => {
    if (
      confirmation.current?.isFocused() ||
      (!reg && passwordInput.current?.isFocused())
    )
      scroll.current?.scrollToEnd({ animated: false });
  };
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", (e) =>
      setKeyboardTop(e.endCoordinates.screenY),
    );
    const hide = Keyboard.addListener("keyboardDidHide", () =>
      setKeyboardTop(undefined),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const submitting = useRef(false);
  const confirmation = useRef<TextInput>(null);
  const passwordInput = useRef<TextInput>(null);
  const [google, setGoogle] = useState(false);
  useEffect(() => {
    googleEnabled()
      .then(setGoogle)
      .catch(() => setGoogle(false));
  }, []);
  async function startGoogle() {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    warn("");
    try {
      rememberSession(remember);
      const { data, error } = await db.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: redirects.oauth, skipBrowserRedirect: true },
      });
      if (error || !data.url) throw error;
      await Linking.openURL(data.url);
    } catch {
      warn("Google sign-in is unavailable. Try again or use email.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  async function submit() {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    Keyboard.dismiss();
    warn("");
    try {
      await request();
    } catch {
      warn("Unable to connect. Check your connection and try again.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  async function request() {
    const address = email.trim();
    inform("");
    if (!configured) return warn("Sign-in unavailable.");
    if (reg && name.trim().length < 2) return warn("Enter your full name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))
      return warn("Enter a valid email address.");
    if (!password || (reg && password.length < 8))
      return warn(
        reg ? "Choose at least 8 characters." : "Enter your password.",
      );
    if (reg && password !== confirm) return warn("The passwords do not match.");
    rememberSession(reg || remember);
    const credentials = { email: address, password };
    const { data, error } = reg
      ? await db.auth.signUp({
          ...credentials,
          options: {
            emailRedirectTo: redirects.verify,
            data: { display_name: name.trim() },
          },
        })
      : await db.auth.signInWithPassword(credentials);
    if (error) return warn(error.message);
    if (reg && !data.session) {
      navigate("login");
      inform(
        "Open the newest confirmation email on this phone to finish signing in.",
      );
    }
  }
  const input = (
    label: string,
    value: string,
    on: (s: string) => void,
    max: number,
  ) => (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: c.bg,
        borderWidth: 1,
        borderColor: c.outline,
        paddingHorizontal: 14,
        borderRadius: 13,
        gap: 10,
      }}
    >
      <Ionicons
        name={
          label === "Email"
            ? "mail-outline"
            : label === "Your name"
              ? "person-outline"
              : "lock-closed-outline"
        }
        size={19}
        color={c.muted}
      />
      <TextInput
        style={{
          color: c.text,
          flex: 1,
          fontSize: 17,
          minHeight: 48,
        }}
        ref={
          label === "Password"
            ? passwordInput
            : label === "Confirm password"
              ? confirmation
              : undefined
        }
        onFocus={
          label.toLowerCase().includes("password")
            ? () => requestAnimationFrame(revealSubmit)
            : undefined
        }
        returnKeyType={
          label === "Confirm password"
            ? "go"
            : label === "Password"
              ? reg
                ? "next"
                : "go"
              : label === "Email"
                ? "next"
                : "done"
        }
        onSubmitEditing={() => {
          if (label === "Confirm password" || (!reg && label === "Password"))
            void submit();
          if (reg && label === "Password") confirmation.current?.focus();
          if (label === "Email") passwordInput.current?.focus();
        }}
        accessibilityLabel={label}
        keyboardType={label === "Email" ? "email-address" : "default"}
        autoCapitalize={label === "Your name" ? "words" : "none"}
        autoCorrect={false}
        selectionColor={c.green}
        secureTextEntry={
          label === "Password"
            ? !shown
            : label === "Confirm password"
              ? !repeated
              : false
        }
        autoComplete={
          label === "Email"
            ? "email"
            : label.toLowerCase().includes("password")
              ? reg
                ? "new-password"
                : "current-password"
              : "name"
        }
        placeholder={label}
        placeholderTextColor={c.muted}
        value={value}
        onChangeText={(x) => {
          warn("");
          on(x);
        }}
        maxLength={max}
      />
      {label.toLowerCase().includes("password") && (
        <Pressable
          hitSlop={10}
          accessibilityLabel={"Toggle visibility of " + label}
          onPress={() =>
            label === "Password" ? show(!shown) : reveal(!repeated)
          }
        >
          <Ionicons
            size={21}
            name={
              (label === "Password" ? shown : repeated)
                ? "eye-off-outline"
                : "eye-outline"
            }
            color={c.muted}
          />
        </Pressable>
      )}
    </View>
  );
  const score = !password
    ? 0
    : password.length < 8
      ? 1
      : 2 +
        Number(password.length >= 12) +
        Number(
          /[A-Za-z]/.test(password) &&
            /\d/.test(password) &&
            /[^a-zA-Z0-9]/.test(password),
        );
  async function forgot() {
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))
      return warn("Enter your email first.");
    rememberSession(true);
    const { error } = await db.auth.resetPasswordForEmail(address, {
      redirectTo: redirects.reset,
    });
    if (error) throw error;
    warn("");
    inform("If the account exists, open the reset email on this phone.");
  }
  const message = error ? <T color={c.red}>{error}</T> : null;
  return (
    <View
      ref={frame}
      collapsable={false}
      style={{ flex: 1 }}
      onLayout={() => frame.current?.measureInWindow((_x, y) => setTop(y))}
    >
      <ScrollView
        ref={scroll}
        onLayout={revealSubmit}
        onContentSizeChange={revealSubmit}
        style={{
          flex: 1,
          maxHeight:
            keyboardTop === undefined
              ? undefined
              : Math.max(1, keyboardTop - top - 12),
        }}
        key={page + step}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: 1,
          padding: 18,
          gap: 12,
          width: "100%",
          maxWidth: 540,
          alignSelf: "center",
          paddingBottom: 16,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <Brand />
          <Pressable
            accessibilityLabel="Toggle theme"
            hitSlop={12}
            onPress={() => theme.set(c.dark ? "Light" : "Dark")}
          >
            <Ionicons
              name={c.dark ? "sunny-outline" : "moon-outline"}
              color={c.text}
              size={24}
            />
          </Pressable>
        </View>
        {page === "wizard" ? (
          <Wizard step={step} jump={jump} finish={finish} />
        ) : (
          <>
            {!typing && (
              <>
                <Artwork index={reg ? 1 : 0} />
                <View style={{ gap: 3 }}>
                  <T bold size={28}>
                    {reg ? "Create your account" : "Welcome back"}
                  </T>
                  <T color={c.muted}>
                    {reg
                      ? "Join the RajScalper88 community."
                      : "Sign in to your signals and groups."}
                  </T>
                </View>
              </>
            )}
            <Card>
              <View
                style={{
                  flexDirection: "row",
                  backgroundColor: c.bg,
                  borderRadius: 12,
                  padding: 4,
                  marginBottom: 4,
                }}
              >
                {["Sign in", "Sign up"].map((x, i) => (
                  <Pressable
                    key={x}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: reg === !!i }}
                    disabled={busy}
                    onPress={() => {
                      Keyboard.dismiss();
                      if (reg !== !!i) navigate(i ? "register" : "login");
                    }}
                    style={{
                      flex: 1,
                      minHeight: 44,
                      justifyContent: "center",
                      alignItems: "center",
                      backgroundColor: reg === !!i ? c.green : "transparent",
                      borderRadius: 9,
                      borderWidth: 1,
                      borderColor: reg === !!i ? c.line : "transparent",
                    }}
                  >
                    <T bold size={14} color={reg === !!i ? c.ink : c.muted}>
                      {x}
                    </T>
                  </Pressable>
                ))}
              </View>
              {reg && (
                <>
                  <T bold size={13}>
                    Full name
                  </T>
                  {input("Your name", name, setName, 60)}
                </>
              )}
              <T bold size={13}>
                Email
              </T>
              {input("Email", email, setEmail, 254)}
              <T bold size={13}>
                Password
              </T>
              {input("Password", password, setPassword, 128)}
              {reg ? (
                <>
                  {!!password && (
                    <>
                      <View style={{ flexDirection: "row", gap: 5 }}>
                        {[1, 2, 3, 4].map((i) => (
                          <View
                            key={i}
                            style={{
                              flex: 1,
                              height: 4,
                              borderRadius: 3,
                              backgroundColor:
                                i > score
                                  ? c.line
                                  : score < 2
                                    ? c.red
                                    : score < 4
                                      ? c.gold
                                      : c.green,
                            }}
                          />
                        ))}
                      </View>
                      <T color={c.muted} size={13}>
                        {["", "Too short", "Fair", "Good", "Strong"][score]}
                      </T>
                    </>
                  )}
                  <T bold size={13}>
                    Confirm password
                  </T>
                  {input("Confirm password", confirm, setConfirm, 128)}
                </>
              ) : (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 4,
                  }}
                >
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: remember }}
                    style={{
                      minHeight: 44,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 5,
                    }}
                    onPress={() => keep(!remember)}
                  >
                    <Ionicons
                      name={remember ? "checkbox" : "square-outline"}
                      size={21}
                      color={c.green}
                    />
                    <T size={14}>Remember me</T>
                  </Pressable>
                  <B label="Forgot password?" on={forgot} />
                </View>
              )}
              <TouchableOpacity
                testID={reg ? "submit-signup" : "submit-login"}
                accessibilityRole="button"
                accessibilityLabel={reg ? "Sign up" : "Sign in"}
                onPress={submit}
                disabled={busy}
                activeOpacity={0.78}
                style={{
                  width: "100%",
                  flexShrink: 0,
                  minHeight: 52,
                  paddingVertical: 12,
                  borderRadius: 12,
                  backgroundColor: c.green,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: busy ? 0.7 : 1,
                }}
              >
                <Text style={{ fontSize: 17, fontWeight: "700", color: c.ink }}>
                  {busy ? "Please wait…" : reg ? "Sign up" : "Sign in"}
                </Text>
              </TouchableOpacity>
              {google && !reg && !typing && (
                <B label="Continue with Google" on={startGoogle} />
              )}
              {notice ? <T color={c.green}>{notice}</T> : null}
              {message}
              {reg && !typing && (
                <T size={13} color={c.muted}>
                  Use at least 8 characters. Confirm your email before logging
                  in.
                </T>
              )}
            </Card>
            {!typing && (
              <View style={{ gap: 12, alignItems: "center" }}>
                <Pressable
                  hitSlop={6}
                  onPress={() => navigate(reg ? "login" : "register")}
                >
                  <T bold color={c.green}>
                    {reg ? "Already registered? Log in" : "New here? Sign up"}
                  </T>
                </Pressable>

                <Pressable
                  onPress={() =>
                    dialog(
                      "Login help",
                      "Confirm your email before signing in. Check your spam folder for the confirmation link.",
                    )
                  }
                >
                  <T color={c.muted} size={13}>
                    Login help · v0.8.3
                  </T>
                </Pressable>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}
