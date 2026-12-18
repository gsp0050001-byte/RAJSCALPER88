import { useEffect, useRef } from "react";
import { AppState, BackHandler, ToastAndroid } from "react-native";
const layers = new Set<() => void>();
export function useLayer(open: boolean, close: () => void) {
  const current = useRef(close);
  current.current = close;
  useEffect(() => {
    if (!open) return;
    const handler = () => current.current();
    layers.add(handler);
    return () => {
      layers.delete(handler);
    };
  }, [open]);
}
export function useScreenBack(
  main: boolean,
  key: string,
  previous: () => void,
  systemBack = false,
) {
  const last = useRef<number | null>(null);
  const callback = useRef(previous);
  callback.current = previous;
  function back() {
    const layer = Array.from(layers).pop();
    if (layer) {
      last.current = null;
      layer();
    } else if (!main) {
      last.current = null;
      callback.current();
    } else {
      const now = performance.now();
      if (last.current !== null && now - last.current < 2000) {
        last.current = null;
        BackHandler.exitApp();
      } else {
        last.current = now;
        ToastAndroid.show("Press back again to exit.", ToastAndroid.SHORT);
      }
    }
    return true;
  }
  useEffect(() => {
    last.current = null;
    if (systemBack) return;
    const handler = BackHandler.addEventListener("hardwareBackPress", back);
    const state = AppState.addEventListener("change", () => {
      last.current = null;
    });
    return () => {
      handler.remove();
      state.remove();
    };
  }, [main, key, systemBack]);
  return back;
}
