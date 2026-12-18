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

const tour = [
  {
    title: "Choose your trading style",
    copy: "Pick a time horizon for your first visit.",
    items: ["Scalping", "Intraday", "Swing trading"],
  },
  {
    title: "Choose a market",
    copy: "Select a group to explore. Membership controls live access.",
    items: ["VIP Scalpers", "BankNifty Intraday", "Gold Swing"],
  },
  {
    title: "Make it yours",
    copy: "Choose how your workspace looks. You can change this in your profile.",
    items: ["System", "Dark", "Light"],
  },
];
type Page = "login" | "register" | "wizard";
export function Login() {
  const c = usePalette(),
    theme = usePrefs();
  const [page, go] = useState<Page>("login"),
    [step, jump] = useState(0),
    [style, select] = useState("Scalping"),
    [group, choose] = useState("VIP Scalpers");
  const [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [reg, setReg] = useState(false),
    [notice, inform] = useState(""),
    [error, warn] = useState("");
  function navigate(p: Page) {
    warn("");
    setPassword("");
    inform("");
    go(p);
    if (p === "login" || p === "register") setReg(p === "register");
  }
  function back() {
    if (page === "wizard" && step > 0) jump(step - 1);
    else {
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
    if (passwordInput.current?.isFocused())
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
  const passwordInput = useRef<TextInput>(null);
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
    if (reg && name.trim().length < 2) return warn("Enter your display name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))
      return warn("Enter a valid email address.");
    if (!password || (reg && password.length < 8))
      return warn(
        reg ? "Choose at least 8 characters." : "Enter your password.",
      );
    const credentials = { email: address, password };
    const { data, error } = reg
      ? await db.auth.signUp({
          ...credentials,
          options: { data: { display_name: name.trim(), style, group } },
        })
      : await db.auth.signInWithPassword(credentials);
    if (error) return warn(error.message);
    if (reg && !data.session) {
      navigate("login");
      inform(
        "Check your inbox and confirm your email, then return here to sign in.",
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
      <TextInput
        style={{
          color: c.text,
          flex: 1,
          fontSize: 17,
          minHeight: 48,
        }}
        ref={label === "Password" ? passwordInput : undefined}
        onFocus={
          label === "Password"
            ? () => requestAnimationFrame(revealSubmit)
            : undefined
        }
        returnKeyType={
          label === "Password" ? "go" : label === "Email" ? "next" : "done"
        }
        onSubmitEditing={() => {
          if (label === "Password") void submit();
          if (label === "Email") passwordInput.current?.focus();
        }}
        accessibilityLabel={label}
        keyboardType={label === "Email" ? "email-address" : "default"}
        autoCapitalize={label === "Your name" ? "words" : "none"}
        autoCorrect={false}
        selectionColor={c.green}
        secureTextEntry={label === "Password"}
        autoComplete={
          label === "Email"
            ? "email"
            : label === "Password"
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
    </View>
  );
  const selected = [style, group, theme.mode][step],
    current = tour[step];
  const title = (s: string) => (
    <Text
      style={{
        fontSize: 29,
        fontWeight: "800",
        letterSpacing: -1,
        color: c.text,
      }}
    >
      {s}
    </Text>
  );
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
          <>
            <View
              style={{ flexDirection: "row", justifyContent: "space-between" }}
            >
              <T bold color={c.green}>
                STEP {step + 1} OF 3
              </T>
              <B label="Skip" on={() => navigate("login")} />
            </View>
            <View style={{ flexDirection: "row", gap: 6 }}>
              {tour.map((x, i) => (
                <View
                  key={x.title}
                  style={{
                    flex: 1,
                    height: 5,
                    borderRadius: 8,
                    backgroundColor: i <= step ? c.green : c.line,
                  }}
                />
              ))}
            </View>
            {title(current.title)}
            <T color={c.muted}>{current.copy}</T>
            {current.items.map((x) => (
              <B
                key={x}
                label={(selected === x ? "✓  " : "") + x}
                primary={selected === x}
                on={() =>
                  step === 0 ? select(x) : step === 1 ? choose(x) : theme.set(x)
                }
              />
            ))}
            <B
              primary
              label={step === 2 ? "Continue to registration" : "Continue  →"}
              on={() => (step < 2 ? jump(step + 1) : navigate("register"))}
            />
            <B label="Back" on={back} />
          </>
        ) : (
          <>
            {!typing && (
              <View style={{ gap: 4 }}>
                <T bold size={24}>
                  {reg ? "Create your account" : "Welcome back"}
                </T>
                <T size={14} color={c.muted}>
                  Use your email and password
                </T>
              </View>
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
                {["Log in", "Sign up"].map((x, i) => (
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
                      backgroundColor: reg === !!i ? c.card : "transparent",
                      borderRadius: 9,
                      borderWidth: 1,
                      borderColor: reg === !!i ? c.line : "transparent",
                    }}
                  >
                    <T bold size={14} color={reg === !!i ? c.green : c.muted}>
                      {x}
                    </T>
                  </Pressable>
                ))}
              </View>
              {reg && (
                <>
                  <T bold size={13}>
                    Display name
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
              <TouchableOpacity
                testID={reg ? "submit-signup" : "submit-login"}
                accessibilityRole="button"
                accessibilityLabel={reg ? "Sign up" : "Log in"}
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
                  {busy ? "Please wait…" : reg ? "Sign up" : "Log in"}
                </Text>
              </TouchableOpacity>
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
                <B
                  label="Start guided setup"
                  on={() => {
                    jump(0);
                    navigate("wizard");
                  }}
                />
                <Pressable
                  onPress={() =>
                    dialog(
                      "Login help",
                      "Confirm your email before signing in. Check your spam folder for the confirmation link.",
                    )
                  }
                >
                  <T color={c.muted} size={13}>
                    Login help · v0.5.0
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
