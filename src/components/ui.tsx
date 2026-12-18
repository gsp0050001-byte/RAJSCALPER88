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
  Switch,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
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
        line: "#46596d",
        green: "#4be7b2",
        gold: "#ffcd61",
        red: "#ff9199",
        ink: "#062218",
        dark: true,
        shadow: "#000000",
        overlay: "#030912cc",
        outline: "#788fa6",
      }
    : {
        bg: "#f5f8fa",
        card: "#fff",
        text: "#0e2336",
        muted: "#506171",
        line: "#c1cfd9",
        green: "#006e50",
        gold: "#895600",
        red: "#a21e31",
        ink: "#fff",
        dark: false,
        shadow: "#344b60",
        overlay: "#10213199",
        outline: "#6b7f90",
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
        flexShrink: 1,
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
        shadowColor: c.shadow,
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
      key={String(c.dark) + String(primary)}
      accessibilityRole="button"
      disabled={busy}
      style={{
        maxWidth: "100%",
        opacity: busy ? 0.7 : 1,
        borderRadius: 12,
        borderColor: primary ? c.green : c.outline,
        borderWidth: 1,
        paddingHorizontal: 13,
        minHeight: primary ? 48 : 44,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: primary ? c.green : c.card,
      }}
      onPress={async () => {
        set(true);
        try {
          await on();
        } catch (e: any) {
          void dialog("Could not complete", e?.message || "Try again.");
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
  multiline = false,
}: {
  label: string;
  value: string;
  on: (v: string) => void;
  number?: boolean;
  secret?: boolean;
  multiline?: boolean;
}) {
  const c = usePalette();
  return (
    <TextInput
      accessibilityLabel={label}
      placeholder={label}
      placeholderTextColor={c.muted}
      multiline={multiline}
      textAlignVertical={multiline ? "top" : "center"}
      selectionColor={c.green}
      keyboardAppearance={c.dark ? "dark" : "light"}
      secureTextEntry={secret}
      keyboardType={number ? "decimal-pad" : "default"}
      autoCapitalize="none"
      style={{
        borderWidth: 1,
        borderColor: c.outline,
        borderRadius: 10,
        color: c.text,
        padding: 13,
        fontSize: 16,
        backgroundColor: c.bg,
        minHeight: multiline ? 106 : 50,
      }}
      value={value || ""}
      onChangeText={on}
    />
  );
}
export function Photo({ bucket, path }: { bucket: string; path: string }) {
  const c = usePalette();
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
        <ScrollView style={{ backgroundColor: c.bg, paddingTop: 32 }}>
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

type Prompt = {
  title: string;
  message: string;
  confirm: boolean;
  finish: (ok: boolean) => void;
};
const prompts = create<{ current?: Prompt }>(() => ({}));
export function dialog(title: string, message: string, confirm = false) {
  return new Promise<boolean>((finish) => {
    prompts.getState().current?.finish(false);
    prompts.setState({ current: { title, message, confirm, finish } });
  });
}
export function DialogHost() {
  const c = usePalette(),
    q = prompts((s) => s.current);
  if (!q) return null;
  const end = (ok: boolean) => {
    prompts.setState({ current: undefined });
    q.finish(ok);
  };
  return (
    <Modal transparent animationType="fade" onRequestClose={() => end(false)}>
      <ScrollView
        style={{ backgroundColor: c.overlay }}
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          padding: 24,
        }}
      >
        <Card>
          <T bold size={20}>
            {q.title}
          </T>
          <T>{q.message}</T>
          <B
            label={q.confirm ? "Confirm" : "OK"}
            primary
            on={() => end(true)}
          />
          {q.confirm && <B label="Cancel" on={() => end(false)} />}
        </Card>
      </ScrollView>
    </Modal>
  );
}
export function Section({
  icon,
  title,
  description,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
}) {
  const c = usePalette();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginBottom: 4,
      }}
    >
      <View
        style={{
          backgroundColor: c.green + "18",
          padding: 10,
          borderRadius: 13,
        }}
      >
        <Ionicons name={icon} color={c.green} size={22} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <T bold size={17}>
          {title}
        </T>
        <T color={c.muted} size={13}>
          {description}
        </T>
      </View>
    </View>
  );
}
export function Toggle({
  label,
  value,
  on,
}: {
  label: string;
  value: boolean;
  on: () => unknown;
}) {
  const c = usePalette(),
    [busy, set] = useState(false);
  return (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        minHeight: 46,
        borderTopWidth: 1,
        borderColor: c.line,
      }}
    >
      <T>{label}</T>
      <Switch
        accessibilityLabel={label}
        disabled={busy}
        value={value}
        trackColor={{ true: c.green, false: c.outline }}
        thumbColor={value ? c.ink : c.card}
        onValueChange={async () => {
          set(true);
          try {
            await on();
          } catch (e: any) {
            void dialog("Could not save", e.message);
          } finally {
            set(false);
          }
        }}
      />
    </View>
  );
}
