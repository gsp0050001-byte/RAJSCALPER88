import { useEffect, useState, useRef } from "react";
import { ActivityIndicator, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Brand } from "../components/trading";
import { B, T, Card, usePalette } from "../components/ui";
import { db } from "../services/db";
import { callbackCode } from "../services/authLinks";

export async function confirmLink(code: string) {
  try {
    const { data, error } = await db.auth.exchangeCodeForSession(code);
    return !error && Boolean(data.session?.user.email_confirmed_at);
  } catch {
    return false;
  }
}
export function AuthCallback({ google }: { google: boolean }) {
  const c = usePalette(),
    router = useRouter(),
    code = callbackCode(useLocalSearchParams());
  const request = useRef<{ code: string; result: Promise<boolean> } | null>(
    null,
  );
  const [done, setDone] = useState<{ code: string; ok: boolean } | null>(null);
  const status = !code
    ? "invalid"
    : done?.code !== code
      ? "checking"
      : done.ok
        ? "success"
        : "failed";
  useEffect(() => {
    if (!code) return;
    let active = true;
    if (request.current?.code !== code)
      request.current = { code, result: confirmLink(code) };
    request.current.result.then((ok) => {
      if (active) setDone({ code, ok });
    });
    return () => {
      active = false;
    };
  }, [code]);
  const success = status === "success",
    checking = status === "checking";
  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(() => router.replace("/"), 2000);
    return () => clearTimeout(timer);
  }, [success, router]);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          width: "100%",
          maxWidth: 520,
          alignSelf: "center",
          padding: 22,
          gap: 32,
        }}
      >
        <Brand />
        <Card>
          {checking ? (
            <ActivityIndicator size="large" color={c.green} />
          ) : (
            <Ionicons
              name={success ? "checkmark-circle" : "alert-circle-outline"}
              size={60}
              color={success ? c.green : c.red}
            />
          )}
          <T bold size={26}>
            {checking
              ? "Checking your link…"
              : success
                ? google
                  ? "Signed in"
                  : "Email verified"
                : google
                  ? "Sign-in interrupted"
                  : status === "invalid"
                    ? "Invalid or expired link"
                    : "Unable to finish sign-in"}
          </T>
          <T color={c.muted}>
            {checking
              ? "Connecting to RajScalper88."
              : success
                ? "Your account is ready. Opening your dashboard…"
                : google
                  ? "Try Google again or sign in with email."
                  : "Try signing in if your email is already confirmed. Otherwise, request a fresh link by signing up again and open the newest email on the same phone."}
          </T>
          {!checking && (
            <B
              primary
              label={success ? "Open dashboard" : "Return to app"}
              on={() => router.replace("/")}
            />
          )}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}
