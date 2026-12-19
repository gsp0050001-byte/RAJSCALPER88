import { Pressable, View, ScrollView, Image, Modal, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { T, B, usePalette } from "./ui";
type Icon = keyof typeof Ionicons.glyphMap;
export function Brand() {
  const c = usePalette();
  return (
    <View style={{ flexDirection: "row", gap: 5, alignItems: "center" }}>
      <Ionicons name="pulse" size={28} color={c.green} />
      <Text
        style={{
          fontWeight: "800",
          fontSize: 20,
          letterSpacing: -0.85,
          color: c.text,
        }}
      >
        rajscalper<Text style={{ color: c.green }}>88</Text>
      </Text>
    </View>
  );
}
export function Badge({
  label,
  tone = "green",
}: {
  label: string;
  tone?: "green" | "gold" | "red" | "muted";
}) {
  const c = usePalette();
  return (
    <View
      style={{
        alignSelf: "center",
        backgroundColor: c[tone] + "17",
        borderRadius: 8,
        paddingVertical: 4,
        paddingHorizontal: 8,
      }}
    >
      <T size={11} bold color={c[tone]}>
        {label}
      </T>
    </View>
  );
}
export function Chips({
  items,
  value,
  on,
}: {
  items: (string | { id: string; label: string })[];
  value: string;
  on: (s: string) => void;
}) {
  const c = usePalette();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 7, paddingVertical: 3 }}
    >
      {items.map((item) => {
        const x = typeof item === "string" ? item : item.id;
        return (
          <Pressable
            key={x}
            accessibilityRole="button"
            accessibilityState={{ selected: x === value }}
            onPress={() => on(x)}
            style={{
              paddingHorizontal: 13,
              justifyContent: "center",
              minHeight: 44,
              borderRadius: 19,
              backgroundColor: x === value ? c.green : c.card,
              borderWidth: 1,
              borderColor: x === value ? c.green : c.line,
            }}
          >
            <T
              size={13}
              bold={x === value}
              color={x === value ? c.ink : c.text}
            >
              {typeof item === "string" ? item : item.label}
            </T>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
export function Candle({ small = false }: { small?: boolean }) {
  const c = usePalette(),
    [full, set] = useState(false),
    src = c.dark
      ? require("../../assets/market-dark.png")
      : require("../../assets/market-light.png");
  return (
    <>
      <Pressable
        accessibilityLabel="Expand sample chart"
        onPress={() => set(true)}
        style={{
          borderColor: c.line,
          borderWidth: 1,
          borderRadius: 10,
          overflow: "hidden",
        }}
      >
        <Image
          source={src}
          resizeMode="contain"
          style={{ width: "100%", aspectRatio: 2 }}
        />
        {!small && (
          <View
            style={{
              position: "absolute",
              left: 7,
              top: 6,
              backgroundColor: c.card,
              borderRadius: 6,
              padding: 5,
            }}
          >
            <Ionicons name="expand-outline" size={15} color={c.muted} />
          </View>
        )}
      </Pressable>
      <Modal
        visible={full}
        transparent
        animationType="fade"
        onRequestClose={() => set(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: c.bg,
            justifyContent: "center",
            padding: 15,
            gap: 18,
          }}
        >
          <T bold>Sample chart · Swipe to inspect</T>
          <View style={{ height: 370 }}>
            <ScrollView horizontal>
              <Image source={src} style={{ width: 730, height: 365 }} />
            </ScrollView>
          </View>
          <B label="Close chart" on={() => set(false)} />
        </View>
      </Modal>
    </>
  );
}
export function Navigation({
  admin,
  page,
  on,
}: {
  admin: boolean;
  page: string;
  on: (s: string) => void;
}) {
  const c = usePalette();
  const items: [string, Icon][] = admin
    ? [
        ["Dashboard", "stats-chart"],
        ["Broadcast", "megaphone"],
        ["Users", "people"],
        ["Plans Setup", "card"],
        ["Settings", "settings"],
      ]
    : [
        ["Feed", "newspaper"],
        ["Groups", "people"],
        ["Plans", "wallet"],
        ["Signals", "pulse"],
        ["Profile", "person"],
      ];
  return (
    <View
      style={{
        backgroundColor: c.card,
        borderTopColor: c.line,
        borderTopWidth: 1,
        flexDirection: "row",
        flexShrink: 0,
      }}
    >
      {items.map(([s, icon]) => (
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: page === s }}
          key={s}
          onPress={() => on(s)}
          style={{
            flex: 1,
            alignItems: "center",
            paddingTop: 10,
            paddingBottom: 11,
            gap: 4,
            borderTopWidth: 2,
            borderColor: page === s ? c.green : "transparent",
          }}
        >
          <Ionicons
            name={icon}
            size={21}
            color={page === s ? c.green : c.muted}
          />
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={{
              fontSize: 11,
              fontWeight: page === s ? "700" : "500",
              color: page === s ? c.green : c.muted,
            }}
          >
            {s}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
export function Metrics({ items }: { items: [string, string][] }) {
  const c = usePalette();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
      {items.map(([k, v], i) => {
        const tone = [c.green, c.gold, c.red, c.green][i % 4];
        const icons: Icon[] = [
          "people-outline",
          "ribbon-outline",
          "time-outline",
          "trending-up-outline",
        ];
        return (
          <View
            key={k}
            style={{
              flexGrow: 1,
              flexBasis: "46%",
              minWidth: 126,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: tone + "40",
              backgroundColor: tone + "0e",
              padding: 13,
              gap: 5,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <T size={12} color={c.muted}>
                {k}
              </T>
              <Ionicons name={icons[i % 4]} size={17} color={tone} />
            </View>
            <T size={20} bold>
              {v}
            </T>
          </View>
        );
      })}
    </View>
  );
}
export function Levels({ values }: { values: string[] }) {
  const c = usePalette();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
      {values.map((v, i) => (
        <View
          key={i}
          style={{
            flexGrow: 1,
            flexBasis: "46%",
            borderRadius: 9,
            backgroundColor: (i === 1 ? c.red : c.green) + "0f",
            padding: 10,
          }}
        >
          <T size={11} color={c.muted}>
            {["Entry zone", "Stop loss", "Target 1", "Target 2"][i]}
          </T>
          <T bold color={i === 1 ? c.red : c.text}>
            {v}
          </T>
        </View>
      ))}
    </View>
  );
}
