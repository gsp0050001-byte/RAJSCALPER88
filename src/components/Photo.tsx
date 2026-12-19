import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { B, T, usePalette } from "./ui";
import { db, result, type Draft } from "../services/db";
import { initial, fit, Point, transform } from "../services/media";

type Props = { bucket: string; path: string | Draft; compact?: boolean };
export function Photo(props: Props) {
  return (
    <Attachment
      key={
        props.bucket +
        "/" +
        (typeof props.path === "string" ? props.path : props.path.path)
      }
      {...props}
    />
  );
}

// Sign again for full screen, retries and long-lived feeds. Never persist signed URLs.
function Attachment({ bucket, path, compact }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Remote
        bucket={bucket}
        path={path}
        compact={compact}
        open={() => setOpen(true)}
      />
      {open && (
        <Modal
          visible
          presentationStyle="fullScreen"
          onRequestClose={() => setOpen(false)}
        >
          <Remote bucket={bucket} path={path} close={() => setOpen(false)} />
        </Modal>
      )}
    </>
  );
}
function Remote({
  bucket,
  path,
  compact,
  open,
  close,
}: Props & { open?: () => void; close?: () => void }) {
  const c = usePalette();
  const [attempt, retry] = useState(0),
    [error, fail] = useState(false),
    [uri, setUri] = useState(""),
    [ratio, measure] = useState(0);
  useEffect(() => {
    if (typeof path !== "string") {
      setUri(path.uri);
      return;
    }
    let active = true;
    result(db.storage.from(bucket).createSignedUrl(path, 60))
      .then((data) => {
        if (!data?.signedUrl) throw Error();
        if (active) setUri(data.signedUrl);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [path, bucket, attempt]);
  const again = () => {
    fail(false);
    setUri("");
    measure(0);
    retry((n) => n + 1);
  };
  const pending = (
    <ActivityIndicator accessibilityLabel="Loading image" color={c.green} />
  );
  const problem = (
    <View style={{ alignItems: "center", gap: 8, paddingVertical: 8 }}>
      {!compact && (
        <T color={c.muted}>
          Image unavailable. Check your connection or access.
        </T>
      )}
      <B on={again} label="Retry" />
    </View>
  );
  if (close)
    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: 16,
              paddingVertical: 8,
              justifyContent: "space-between",
            }}
          >
            <T bold>Image viewer</T>
            <B label="Close" on={close} />
          </View>
          {error ? (
            problem
          ) : uri ? (
            <Viewer key={attempt} uri={uri} onError={() => fail(true)} />
          ) : (
            pending
          )}
        </SafeAreaView>
      </GestureHandlerRootView>
    );
  if (error) return problem;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        compact ? "Open profile photo" : "Open full-screen image"
      }
      onPress={open}
      disabled={!ratio}
      style={{
        width: compact ? 74 : "100%",
        alignSelf: "center",
        backgroundColor: c.bg,
        borderRadius: 10,
        overflow: "hidden",
        aspectRatio: compact ? 1 : ratio || 2,
      }}
    >
      {!!uri && (
        <Image
          key={attempt}
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          resizeMode="contain"
          resizeMethod="resize"
          fadeDuration={100}
          onError={() => fail(true)}
          onLoad={({
            nativeEvent: {
              source: { width, height },
            },
          }) =>
            width > 0 && height > 0 ? measure(width / height) : fail(true)
          }
        />
      )}
      {!ratio ? (
        <View style={[StyleSheet.absoluteFill, styles.center]}>{pending}</View>
      ) : (
        !compact && (
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              right: 6,
              bottom: 6,
              padding: 5,
              backgroundColor: c.card,
              borderRadius: 8,
              opacity: 0.8,
            }}
          >
            <Ionicons size={16} color={c.text} name="expand-outline" />
          </View>
        )
      )}
    </Pressable>
  );
}
export function Viewer({ uri, onError }: { uri: string; onError: () => void }) {
  const c = usePalette(),
    [ratio, measure] = useState(0),
    [box, layout] = useState({ width: 0, height: 0 });
  const frame = { ...box, ratio: ratio || 1 },
    size = fit(frame);
  const current = useRef(initial),
    anim = useRef({
      x: new Animated.Value(0),
      y: new Animated.Value(0),
      scale: new Animated.Value(1),
    }).current;
  const anchor = useRef({ start: initial, point: { x: 0, y: 0 } }),
    drag = useRef(initial),
    pinching = useRef(false);
  function apply(next: typeof initial) {
    current.current = next;
    anim.x.setValue(next.x);
    anim.y.setValue(next.y);
    anim.scale.setValue(next.scale);
  }
  const local = (x: number, y: number) => ({
    x: x - box.width / 2,
    y: y - box.height / 2,
  });
  const pinch = Gesture.Pinch()
    .runOnJS(true)
    .onStart((e) => {
      pinching.current = true;
      anchor.current = {
        start: current.current,
        point: local(e.focalX, e.focalY),
      };
    })
    .onUpdate((e) => {
      const a = anchor.current;
      if (Number.isFinite(e.scale) && e.scale > 0)
        apply(
          transform(
            frame,
            a.start,
            a.point,
            local(e.focalX, e.focalY),
            e.scale,
          ),
        );
    })
    .onFinalize(() => {
      pinching.current = false;
    });
  const pan = Gesture.Pan()
    .maxPointers(1)
    .runOnJS(true)
    .onStart(() => {
      drag.current = current.current;
    })
    .onUpdate((e) => {
      if (!pinching.current && e.numberOfPointers === 1)
        apply(
          transform(
            frame,
            drag.current,
            { x: 0, y: 0 },
            { x: e.translationX, y: e.translationY },
            1,
          ),
        );
    });
  const twice = Gesture.Tap()
    .numberOfTaps(2)
    .maxDelay(340)
    .runOnJS(true)
    .onEnd((e, ok) => {
      if (!ok) return;
      const at = local(e.x, e.y);
      apply(
        current.current.scale > 1
          ? initial
          : transform(frame, initial, at, at, 3),
      );
    });
  const gestures = Gesture.Race(twice, Gesture.Simultaneous(pinch, pan));
  function zoom(factor: number) {
    const center: Point = { x: 0, y: 0 };
    apply(transform(frame, current.current, center, center, factor));
  }
  return (
    <>
      <GestureDetector gesture={gestures}>
        <View
          style={[{ flex: 1, overflow: "hidden" }, styles.center]}
          collapsable={false}
          onLayout={({
            nativeEvent: {
              layout: { width, height },
            },
          }) => {
            layout({ width, height });
            apply(initial);
          }}
        >
          {box.width > 0 && (
            <Animated.View
              pointerEvents="none"
              style={{
                ...size,
                transform: [
                  { translateX: anim.x },
                  { translateY: anim.y },
                  { scale: anim.scale },
                ],
              }}
            >
              <Image
                source={{ uri }}
                resizeMethod="scale"
                resizeMode="contain"
                style={StyleSheet.absoluteFill}
                onError={onError}
                onLoad={({
                  nativeEvent: {
                    source: { width, height },
                  },
                }) => (width && height ? measure(width / height) : onError())}
              />
            </Animated.View>
          )}
          {!ratio && (
            <View
              pointerEvents="none"
              style={[StyleSheet.absoluteFill, styles.center]}
            >
              <ActivityIndicator color={c.green} />
            </View>
          )}
        </View>
      </GestureDetector>
      <View style={{ alignItems: "center", padding: 12, gap: 10 }}>
        <T color={c.muted} size={13}>
          Pinch or double-tap to zoom. Drag to pan.
        </T>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <B label="Zoom out" on={() => zoom(0.5)} />
          <B label="Fit" on={() => apply(initial)} />
          <B label="Zoom in" on={() => zoom(2)} />
        </View>
      </View>
    </>
  );
}
const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
});
