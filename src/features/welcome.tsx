import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Image,
  View,
  Pressable,
  Text,
  AccessibilityInfo,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { B, T, Card, Row, usePalette, usePrefs } from "../components/ui";
import { requestAlerts } from "../services/push";
import * as Notifications from "expo-notifications";
const steps = [
  [
    "Welcome to RajScalper88",
    "Follow trading setups, read chart analysis and stay connected with your groups.",
  ],
  [
    "Your trading workspace",
    "Start with the community feed, then open a signal to review entry levels, targets and risk.",
  ],
  [
    "Choose your theme",
    "Preview your workspace now. You can change it anytime in Profile.",
  ],
  [
    "Stay in the loop",
    "Get alerts for new setups, target updates and messages from your groups.",
  ],
  [
    "You’re ready",
    "Sign in or create an account to explore your feed and memberships.",
  ],
];
export function Artwork({ index }: { index: number }) {
  const image =
    index < 3
      ? require("../../assets/trading.png")
      : require("../../assets/alerts.png");
  const panels = index < 3 ? 3 : 2,
    pos = index < 3 ? index : index - 3;
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let active = true;
    progress.setValue(0);
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (active)
          Animated.timing(progress, {
            toValue: 1,
            duration: reduced ? 0 : 340,
            useNativeDriver: true,
          }).start();
      })
      .catch(() => progress.setValue(1));
    return () => {
      active = false;
      progress.stopAnimation();
    };
  }, [index, progress]);
  return (
    <Animated.View
      style={{
        width: "100%",
        aspectRatio: 2.04,
        overflow: "hidden",
        borderRadius: 22,
        opacity: progress,
        transform: [
          {
            translateY: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [9, 0],
            }),
          },
        ],
      }}
    >
      <Image
        accessible={false}
        source={image}
        resizeMode="stretch"
        style={{
          position: "absolute",
          width: "100%",
          height: `${panels * 102}%`,
          top: `${-pos * 102 - 1}%`,
        }}
      />
    </Animated.View>
  );
}
export function ThemeOptions() {
  const c = usePalette(),
    prefs = usePrefs();
  return (
    <View style={{ gap: 8 }}>
      {(["Light", "Dark", "System"] as const).map((x, i) => {
        const selected = prefs.mode === x;
        return (
          <Pressable
            key={x}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => prefs.set(x)}
            style={{
              flexDirection: "row",
              gap: 12,
              alignItems: "center",
              paddingHorizontal: 16,
              minHeight: 52,
              borderRadius: 14,
              backgroundColor: c.card,
              borderWidth: selected ? 2 : 1,
              borderColor: selected ? c.green : c.line,
            }}
          >
            <Ionicons
              name={
                i === 0
                  ? "sunny-outline"
                  : i === 1
                    ? "moon-outline"
                    : "phone-portrait-outline"
              }
              size={22}
              color={selected ? c.green : c.muted}
            />
            <View style={{ flex: 1 }}>
              <T bold>{x === "System" ? "Use phone settings" : x + " mode"}</T>
            </View>
            <Ionicons
              name={selected ? "radio-button-on" : "radio-button-off"}
              size={21}
              color={selected ? c.green : c.muted}
            />
          </Pressable>
        );
      })}
    </View>
  );
}
export function Wizard({
  step,
  jump,
  finish,
}: {
  step: number;
  jump: (v: number) => void;
  finish: () => void;
}) {
  const c = usePalette(),
    prefs = usePrefs(),
    [allowed, allow] = useState(false);
  useEffect(() => {
    Notifications.getPermissionsAsync()
      .then((x) => allow(x.granted))
      .catch(() => {});
  }, [step]);
  return (
    <>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <T bold size={13} color={c.green}>
          SETUP {step + 1} / 5
        </T>
        {step < 4 && (
          <Pressable
            accessibilityRole="button"
            onPress={finish}
            style={{ padding: 10 }}
          >
            <T bold color={c.muted}>
              Skip
            </T>
          </Pressable>
        )}
      </View>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {steps.map(([title], i) => (
          <View
            key={title}
            style={{
              flex: 1,
              height: 4,
              borderRadius: 4,
              backgroundColor: i <= step ? c.green : c.line,
            }}
          />
        ))}
      </View>
      <Artwork index={step} />
      <Text
        style={{
          fontSize: 29,
          fontWeight: "800",
          letterSpacing: -1,
          color: c.text,
        }}
      >
        {steps[step][0]}
      </Text>
      <T color={c.muted} size={16}>
        {steps[step][1]}
      </T>
      {step === 2 ? (
        <ThemeOptions />
      ) : (
        <Card>
          {(step === 0
            ? ["Chart analysis", "Trade alerts", "Member communities"]
            : step === 1
              ? [
                  "Feed   ·   Posts and charts",
                  "Signals   ·   Trade updates",
                  "Groups   ·   Your channels",
                ]
              : step === 3
                ? [
                    "Trading signals",
                    "Group broadcasts",
                    "Subscription reminders",
                  ]
                : [
                    "App introduction",
                    prefs.mode + " theme",
                    allowed
                      ? "Notifications allowed"
                      : "Notifications deferred",
                  ]
          ).map((s, i) => (
            <Row key={s}>
              <Ionicons
                name={
                  step === 4
                    ? "checkmark-circle"
                    : i === 0
                      ? "analytics-outline"
                      : i === 1
                        ? "notifications-outline"
                        : "people-outline"
                }
                color={c.green}
                size={22}
              />
              <T bold>{s}</T>
            </Row>
          ))}
        </Card>
      )}
      <View style={{ flexGrow: 1 }} />
      {step === 3 && !allowed && (
        <B
          primary
          label="Enable notifications"
          on={async () => {
            allow(await requestAlerts());
            jump(4);
          }}
        />
      )}
      <B
        primary={step !== 3 || allowed}
        label={
          step === 4
            ? "Get Started"
            : step === 3 && !allowed
              ? "Not now"
              : "Next   →"
        }
        on={() => (step === 4 ? finish() : jump(step + 1))}
      />
      {step > 0 && <B label="Back" on={() => jump(step - 1)} />}
    </>
  );
}
