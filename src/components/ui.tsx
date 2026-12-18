import { create } from "zustand";
import {
  useColorScheme,
  Text,
  View,
  Pressable,
  TextInput,
  Image,
  Modal,
  ScrollView,
  Alert,
} from "react-native";
import { useState, ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import * as Secure from "expo-secure-store";
import { db, result } from "../services/db";
export const usePrefs = create<{ mode: string; set: (s: string) => void }>(
  (set) => ({
    mode: Secure.getItem("theme") || "System",
    set: (mode) => {
      Secure.setItem("theme", mode);
      set({ mode });
    },
  }),
);
export function usePalette() {
  const mode = usePrefs((s) => s.mode),
    system = useColorScheme();
  return (mode === "System" ? system === "dark" : mode === "Dark")
    ? {
        bg: "#0b1118",
        card: "#19232e",
        text: "#f2f7fa",
        muted: "#afbecb",
        line: "#344251",
        green: "#20e59b",
        gold: "#ffcd61",
        red: "#ff9199",
        ink: "#062218",
        dark: true,
      }
    : {
        bg: "#f2f6f9",
        card: "#fff",
        text: "#132332",
        muted: "#506171",
        line: "#cedae2",
        green: "#00734c",
        gold: "#895600",
        red: "#ae2035",
        ink: "#fff",
        dark: false,
      };
}
export function T({
  children,
  size = 15,
  color,
  bold = false,
}: {
  children: ReactNode;
  size?: number;
  color?: string;
  bold?: boolean;
}) {
  const c = usePalette();
  return (
    <Text
      style={{
        color: color || c.text,
        fontSize: size,
        fontWeight: bold ? "700" : "400",
        lineHeight: size * 1.4,
      }}
    >
      {children}
    </Text>
  );
}
export function Card({ children }: { children: ReactNode }) {
  const c = usePalette();
  return (
    <View
      className="rounded-2xl p-4 gap-3"
      style={{ backgroundColor: c.card, borderWidth: 1, borderColor: c.line }}
    >
      {children}
    </View>
  );
}
export function Row({ children }: { children: ReactNode }) {
  return (
    <View className="flex-row flex-wrap items-center gap-2">{children}</View>
  );
}
export function B({
  label,
  on,
  primary = false,
}: {
  label: string;
  on: () => any;
  primary?: boolean;
}) {
  const c = usePalette(),
    [busy, set] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      disabled={busy}
      style={({ pressed }) => ({
        opacity: busy || pressed ? 0.6 : 1,
        borderRadius: 12,
        borderColor: primary ? c.green : c.line,
        borderWidth: 1,
        paddingHorizontal: 13,
        minHeight: 46,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: primary ? c.green : c.card,
      })}
      onPress={async () => {
        set(true);
        try {
          await on();
        } catch (e: any) {
          Alert.alert("Could not complete", e.message);
        } finally {
          set(false);
        }
      }}
    >
      <T size={14} bold color={primary ? c.ink : c.text}>
        {busy ? "Working…" : label}
      </T>
    </Pressable>
  );
}
export function Field({
  label,
  value,
  on,
  number = false,
  secret = false,
}: {
  label: string;
  value: string;
  on: (v: string) => void;
  number?: boolean;
  secret?: boolean;
}) {
  const c = usePalette();
  return (
    <TextInput
      accessibilityLabel={label}
      placeholder={label}
      placeholderTextColor={c.muted}
      secureTextEntry={secret}
      keyboardType={number ? "decimal-pad" : "default"}
      autoCapitalize="none"
      style={{
        borderWidth: 1,
        borderColor: c.line,
        borderRadius: 10,
        color: c.text,
        padding: 13,
        fontSize: 16,
        minHeight: 50,
      }}
      value={value || ""}
      onChangeText={on}
    />
  );
}
export function Photo({ bucket, path }: { bucket: string; path: string }) {
  const [zoom, set] = useState(false);
  const q = useQuery({
    queryKey: ["photo", bucket, path],
    queryFn: async () =>
      (await result(db.storage.from(bucket).createSignedUrl(path, 60)))
        .signedUrl,
  });
  if (!q.data) return <T>{q.error ? "Image unavailable" : "Loading image…"}</T>;
  const image = (
    <Image
      source={{ uri: q.data }}
      resizeMode="contain"
      style={{ height: 220, width: "100%", borderRadius: 12 }}
    />
  );
  return (
    <>
      <Pressable onPress={() => set(true)}>{image}</Pressable>
      <Modal visible={zoom} onRequestClose={() => set(false)}>
        <ScrollView style={{ backgroundColor: "#111" }}>
          <B label="Close" on={() => set(false)} />
          <ScrollView horizontal>
            <Image
              source={{ uri: q.data }}
              resizeMode="contain"
              style={{ width: 900, height: 780 }}
            />
          </ScrollView>
        </ScrollView>
      </Modal>
    </>
  );
}
