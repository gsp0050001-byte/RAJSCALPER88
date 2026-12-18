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
        bg: "#070e16",
        card: "#101c28",
        text: "#f2f7fa",
        muted: "#afbecb",
        line: "#344251",
        green: "#4be7b2",
        gold: "#ffcd61",
        red: "#ff9199",
        ink: "#062218",
        dark: true,
      }
    : {
        bg: "#f5f8fa",
        card: "#fff",
        text: "#0e2336",
        muted: "#506171",
        line: "#dce5ea",
        green: "#00835f",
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
        letterSpacing: size >= 20 ? -0.65 : 0,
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
      style={{
        backgroundColor: c.card,
        borderRadius: 16,
        padding: 15,
        gap: 10,
        borderWidth: 1,
        borderColor: c.line,
        elevation: c.dark ? 0 : 2,
        shadowColor: "#8298a8",
      }}
    >
      {children}
    </View>
  );
}
export function Row({ children }: { children: ReactNode }) {
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 8,
      }}
    >
      {children}
    </View>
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
        minHeight: primary ? 46 : 41,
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
