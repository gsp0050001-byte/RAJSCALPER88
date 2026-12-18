import { useState, useEffect } from "react";
import {
  ScrollView,
  View,
  Text,
  Pressable,
  BackHandler,
  TextInput,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { B, Card, T, Row, usePalette, usePrefs } from "../components/ui";
import { db, result, configured } from "../services/db";
import { Brand } from "../components/trading";
import { Preview } from "./preview";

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
type Page = "login" | "register" | "code" | "wizard" | "demo";
export function Login() {
  const c = usePalette(),
    theme = usePrefs();
  const [page, go] = useState<Page>("login"),
    [step, jump] = useState(0),
    [style, select] = useState("Scalping"),
    [group, choose] = useState("VIP Scalpers");
  const [name, setName] = useState(""),
    [digits, setDigits] = useState(""),
    [pin, setPin] = useState(""),
    [reg, setReg] = useState(false),
    [wait, setWait] = useState(0),
    [error, warn] = useState("");
  const mobile = "+91" + digits;
  function navigate(p: Page) {
    warn("");
    setPin("");
    go(p);
    if (p === "login" || p === "register") setReg(p === "register");
  }
  function back() {
    if (page === "wizard" && step > 0) jump(step - 1);
    else if (page === "code") navigate(reg ? "register" : "login");
    else {
      if (page === "demo") {
        setName("");
        setDigits("");
      }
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
  useEffect(() => {
    if (!wait) return;
    const id = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);
  async function request() {
    if (reg && name.trim().length < 2)
      return warn("Please enter your display name.");
    if (!/^[0-9]{10}$/.test(digits))
      return warn("Enter a 10-digit mobile number.");
    if (configured) {
      if (wait > 0)
        return warn(
          "Please wait " + wait + " seconds before requesting another code.",
        );
      await result(
        db.auth.signInWithOtp({
          phone: mobile,
          options: {
            shouldCreateUser: reg,
            ...(reg
              ? { data: { display_name: name.trim(), style, group } }
              : {}),
          },
        }),
      );
      setWait(60);
    }
    navigate("code");
  }
  async function verify() {
    if (!/^[0-9]{6}$/.test(pin))
      return warn("Enter the six-digit verification code.");
    if (!configured) {
      if (pin !== "246810") return warn("Use the practice code 246810.");
      navigate("demo");
      return;
    }
    await result(db.auth.verifyOtp({ phone: mobile, token: pin, type: "sms" }));
  }
  const input = (
    label: string,
    value: string,
    on: (s: string) => void,
    max: number,
    numeric = true,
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
      {label === "Mobile number" && <T bold>+91</T>}
      <TextInput
        style={{
          color: c.text,
          flex: 1,
          fontSize: 17,
          minHeight: 55,
          letterSpacing: max === 6 ? 6 : 0,
        }}
        accessibilityLabel={label}
        keyboardType={numeric ? "number-pad" : "default"}
        autoComplete={max === 6 ? "sms-otp" : "off"}
        placeholder={label}
        placeholderTextColor={c.muted}
        value={value}
        onChangeText={(x) => {
          warn("");
          on(numeric ? x.replace(/\D/g, "") : x);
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
  if (page === "demo" && !configured)
    return (
      <Preview initial={group} name={name} styleName={style} exit={back} />
    );
  const message = error ? <T color={c.red}>{error}</T> : null;
  return (
    <ScrollView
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
      ) : page === "code" ? (
        <Card>
          {title("Verify your number")}
          <T color={c.muted}>
            {configured ? "Code sent to " : "Practice verification for "}+91
            ••••••{digits.slice(-4)}
          </T>
          {!configured && (
            <T color={c.gold}>Demo code 246810 · No account will be created.</T>
          )}
          {input("Code", pin, setPin, 6)}
          {message}
          <B
            primary
            label={configured ? "Verify and continue" : "Open demo workspace"}
            on={verify}
          />
          {configured &&
            (wait ? (
              <T>Resend available in {wait}s</T>
            ) : (
              <B label="Resend code" on={request} />
            ))}
          <B label="Change number" on={back} />
        </Card>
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
                {input("Your name", name, setName, 60, false)}
              </>
            )}
            <T bold size={13}>
              Mobile number
            </T>
            {input("Mobile number", digits, setDigits, 10)}
            {message}
            <B
              primary
              label={reg ? "Register with OTP  →" : "Continue with OTP  →"}
              on={request}
            />
            <T size={13} color={c.muted}>
              {configured
                ? "A verification code will be sent by SMS."
                : "Practice mode · Use any ten digits. No SMS will be sent."}
            </T>
            {!configured && (
              <B
                label="Explore member & admin demo"
                on={() => navigate("demo")}
              />
            )}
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
                configured
                  ? "Sign in with the mobile number you registered. Never share your verification code."
                  : "Use any ten digits and the practice code 246810. No account is created.",
              )
            }
          >
            <T color={c.muted}>Help & privacy</T>
          </Pressable>
        </>
      )}
    </ScrollView>
  );
}
