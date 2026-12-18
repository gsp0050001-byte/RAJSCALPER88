import { useState, useEffect, useRef } from "react";
import {
  ScrollView,
  Keyboard,
  KeyboardAvoidingView,
  View,
  Text,
  Pressable,
  BackHandler,
  TextInput,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { B, Card, T, Row, usePalette, usePrefs } from "../components/ui";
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
  useEffect(() => {
    const h = BackHandler.addEventListener("hardwareBackPress", () => {
      if (page === "login") return false;
      back();
      return true;
    });
    return () => h.remove();
  });
  const submitting = useRef(false);
  const passwordInput = useRef<TextInput>(null);
  async function submit() {
    if (submitting.current) return;
    submitting.current = true;
    Keyboard.dismiss();
    warn("");
    try {
      await request();
    } catch {
      warn("Unable to connect. Check your connection and try again.");
    } finally {
      submitting.current = false;
    }
  }
  async function request() {
    const address = email.trim();
    inform("");
    if (!configured) return warn("Sign-in unavailable.");
    if (reg && name.trim().length < 2) return warn("Enter your display name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return warn("Enter a valid email address.");
    if (!password || (reg && password.length < 8)) return warn(reg ? "Choose at least 8 characters." : "Enter your password.");
    const credentials = {email: address, password};
    const {data, error} = reg
      ? await db.auth.signUp({...credentials, options:{data:{display_name:name.trim(), style, group}}})
      : await db.auth.signInWithPassword(credentials);
    if (error) return warn(error.message);
    if (reg && !data.session) {
      navigate("login");
      inform("Check your inbox and confirm your email, then return here to sign in.");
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
        borderColor: c.line,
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
          minHeight: 55,
        }}
        ref={label === "Password" ? passwordInput : undefined}
        returnKeyType={label === "Password" ? "go" : label === "Email" ? "next" : "done"}
        onSubmitEditing={() => {
          if (label === "Password") void submit();
          if (label === "Email") passwordInput.current?.focus();
        }}
        accessibilityLabel={label}
        keyboardType={label === "Email" ? "email-address" : "default"}
        autoCapitalize={label === "Your name" ? "words" : "none"}
        autoCorrect={false}
        secureTextEntry={label === "Password"}
        autoComplete={label === "Email" ? "email" : label === "Password" ? (reg ? "new-password" : "current-password") : "name"}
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
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
    <ScrollView
      style={{ flex: 1 }}
      key={page + step}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        padding: 18,
        gap: 17,
        width: "100%",
        maxWidth: 540,
        alignSelf: "center",
        paddingBottom: 44,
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
          <View
            style={{
              alignItems: "center",
              gap: 6,
              paddingTop: 10,
              paddingBottom: 6,
            }}
          >
            <View
              style={{
                width: 68,
                height: 68,
                borderRadius: 23,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: c.green + "15",
              }}
            >
              <Ionicons name="pulse" color={c.green} size={45} />
            </View>
            <Text
              style={{
                color: c.text,
                fontWeight: "800",
                fontSize: 26,
                letterSpacing: -1,
              }}
            >
              {reg ? "Create your account" : "Welcome to rajscalper88"}
            </Text>
            <T color={c.muted} size={14}>
              {reg
                ? "Join your trading community"
                : "See the setup. Know the levels."}
            </T>
          </View>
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
              {["Login", "Register"].map((x, i) => (
                <Pressable
                  key={x}
                  onPress={() => navigate(i ? "register" : "login")}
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
            <T bold size={13}>Password</T>
            {input("Password", password, setPassword, 128)}

            <T size={13} color={c.muted}>
              {reg ? "Use at least 8 characters. Confirm your email before signing in." : "Use the email you registered with."}
            </T>
          </Card>
          <B
            label="Start guided setup  →"
            on={() => {
              jump(0);
              navigate("wizard");
            }}
          />
          <Pressable
            onPress={() =>
              Alert.alert(
                "Help & privacy",
                "Confirm your email before signing in. Check your spam folder for the confirmation link.",
              )
            }
          >
            <T color={c.muted}>Help & privacy</T>
          </Pressable>
        </>
      )}
    </ScrollView>
    {page !== "wizard" && (
      <View style={{borderTopWidth: 1, borderColor: c.line, backgroundColor: c.card}}>
        <View style={{width: "100%", maxWidth: 540, alignSelf: "center", paddingHorizontal: 18, paddingVertical: 12, gap: 8}}>
          {notice ? <T color={c.green}>{notice}</T> : null}
          {message}
          <B primary label={reg ? "Create account" : "Log in to dashboard"} on={submit} />
        </View>
      </View>
    )}
    </KeyboardAvoidingView>
  );
}
