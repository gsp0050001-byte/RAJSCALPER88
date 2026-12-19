import { useState, useEffect, useRef } from "react";
import { ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Card, B, T, Field, usePalette } from "../components/ui";
import { Brand } from "../components/trading";
import { db } from "../services/db";
export default function Reset() {
  const c = usePalette(),
    router = useRouter(),
    { code } = useLocalSearchParams<{ code: string }>();
  const [state, change] = useState("checking"),
    [pass, setPass] = useState(""),
    [repeat, setRepeat] = useState("");
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!code) {
      change("expired");
      return;
    }
    db.auth
      .exchangeCodeForSession(code)
      .then(({ error, data }) =>
        change(!error && data.session ? "ready" : "expired"),
      )
      .catch(() => change("expired"));
  }, [code]);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: 20,
          gap: 24,
          maxWidth: 540,
          width: "100%",
          alignSelf: "center",
        }}
      >
        <Brand />
        <Card>
          <T bold size={25}>
            Reset password
          </T>
          {state === "checking" ? (
            <T>Checking your link…</T>
          ) : state === "expired" ? (
            <T>
              This link is invalid or expired. Request a new link and open it on
              the same phone.
            </T>
          ) : state === "saved" ? (
            <T>Password updated.</T>
          ) : (
            <>
              <T>Choose at least eight characters.</T>
              <Field label="New password" value={pass} on={setPass} secret />
              <Field
                label="Confirm new password"
                value={repeat}
                on={setRepeat}
                secret
              />
              <B
                label="Save password"
                primary
                on={async () => {
                  if (pass.length < 8 || pass !== repeat)
                    throw Error(
                      "Use at least eight characters and make sure both passwords match.",
                    );
                  const { error } = await db.auth.updateUser({
                    password: pass,
                  });
                  if (error) throw error;
                  setPass("");
                  setRepeat("");
                  change("saved");
                }}
              />
            </>
          )}
          <B
            label={state === "saved" ? "Continue" : "Back"}
            on={() => router.replace("/")}
          />
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}
